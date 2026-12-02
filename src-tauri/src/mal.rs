use crate::{credential, error};
use reqwest::{Client, Url};
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::TcpListener,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::State;
use tauri_plugin_opener::OpenerExt;

const REDIRECT: &str = "http://localhost:42873/callback";
const API: &str = "https://api.myanimelist.net/v2";
const OAUTH: &str = "https://myanimelist.net/v1/oauth2";

fn nonce() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(error)?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn receive_callback(listener: TcpListener, expected: String) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(error)?;
    let until = Instant::now() + Duration::from_secs(90);
    while Instant::now() < until {
        let (mut socket, _) = match listener.accept() {
            Ok(pair) => pair,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(e) => return Err(error(e)),
        };
        socket
            .set_read_timeout(Some(Duration::from_secs(1)))
            .map_err(error)?;
        let mut buffer = [0u8; 8192];
        let Ok(size) = socket.read(&mut buffer) else {
            continue;
        };
        let request = String::from_utf8_lossy(&buffer[..size]);
        let mut line = request
            .lines()
            .next()
            .unwrap_or_default()
            .split_whitespace();
        if line.next() != Some("GET") {
            continue;
        }
        let target = line.next().unwrap_or_default();
        let Ok(url) = Url::parse(&format!("http://localhost{target}")) else {
            continue;
        };
        if url.path() != "/callback" {
            continue;
        }
        let params: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
        if params.get("state") != Some(&expected) {
            continue;
        }
        let code = params.get("code").cloned();
        let body = if code.is_some() {
            "Authorization received. Return to AniRecall."
        } else {
            "Authorization cancelled. Return to AniRecall."
        };
        let _ = write!(socket, "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{}", body.len(), body);
        return code.ok_or_else(|| "MyAnimeList authorization was cancelled.".into());
    }
    Err("MyAnimeList authorization timed out. Start again from Accounts.".into())
}

async fn oauth(client: &Client, form: &[(&str, &str)]) -> Result<Value, String> {
    let response = client
        .post(format!("{OAUTH}/token"))
        .form(form)
        .send()
        .await
        .map_err(error)?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("MyAnimeList authorization failed ({status}). Check your client registration or sign in again."));
    }
    response.json().await.map_err(error)
}

fn store(key: &str, client_id: &str, mut value: Value) -> Result<(), String> {
    let expires = now()
        + value
            .get("expires_in")
            .and_then(Value::as_u64)
            .unwrap_or(3600);
    value["expires_at"] = json!(expires);
    value["client_id"] = json!(client_id);
    credential(Some(key))?
        .set_password(&value.to_string())
        .map_err(error)
}

async fn token(client: &Client, key: &str) -> Result<String, String> {
    if !key.starts_with("mal:") {
        return Err("Invalid MyAnimeList account.".into());
    }
    let raw = credential(Some(key))?.get_password().map_err(error)?;
    let saved: Value = serde_json::from_str(&raw).map_err(error)?;
    if now() + 60 < saved["expires_at"].as_u64().unwrap_or_default() {
        return saved["access_token"]
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| "Connect to MyAnimeList again.".into());
    }
    let client_id = saved["client_id"]
        .as_str()
        .ok_or_else(|| "Connect to MyAnimeList again.".to_string())?;
    let refresh = saved["refresh_token"]
        .as_str()
        .ok_or_else(|| "Connect to MyAnimeList again.".to_string())?;
    let mut value = oauth(
        client,
        &[
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh),
            ("client_id", client_id),
        ],
    )
    .await?;
    let access = value["access_token"]
        .as_str()
        .ok_or_else(|| "MyAnimeList returned no access token.".to_string())?
        .to_owned();
    if value["refresh_token"].is_null() {
        value["refresh_token"] = json!(refresh);
    }
    store(key, client_id, value)?;
    Ok(access)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpStream;

    #[test]
    fn callback_accepts_only_the_matching_pkce_attempt() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let addr = listener.local_addr().unwrap();
        let worker = std::thread::spawn(move || receive_callback(listener, "test-state".into()));
        {
            let mut stream = TcpStream::connect(addr).unwrap();
            stream
                .write_all(b"GET /callback?state=wrong&code=untrusted HTTP/1.1\r\n\r\n")
                .unwrap();
        }
        let mut stream = TcpStream::connect(addr).unwrap();
        stream
            .write_all(b"GET /callback?state=test-state&code=trusted HTTP/1.1\r\n\r\n")
            .unwrap();
        assert_eq!(worker.join().unwrap().unwrap(), "trusted");
    }
}

#[tauri::command]
pub(crate) async fn mal_login(
    app: tauri::AppHandle,
    client: State<'_, Client>,
    client_id: String,
) -> Result<Value, String> {
    if client_id.is_empty()
        || client_id.len() > 128
        || !client_id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
    {
        return Err("Enter the MyAnimeList API client ID.".into());
    }
    let verifier = nonce()?;
    let state = nonce()?;
    let listener = TcpListener::bind(("127.0.0.1", 42873))
        .map_err(|_| "The local authorization port is busy.".to_string())?;
    let mut url = Url::parse(&format!("{OAUTH}/authorize")).map_err(error)?;
    url.query_pairs_mut().extend_pairs([
        ("response_type", "code"),
        ("client_id", &client_id),
        ("redirect_uri", REDIRECT),
        ("code_challenge", &verifier),
        ("code_challenge_method", "plain"),
        ("state", &state),
    ]);
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(error)?;
    let code = tauri::async_runtime::spawn_blocking(move || receive_callback(listener, state))
        .await
        .map_err(error)??;
    let credentials = oauth(
        &client,
        &[
            ("grant_type", "authorization_code"),
            ("client_id", &client_id),
            ("code", &code),
            ("redirect_uri", REDIRECT),
            ("code_verifier", &verifier),
        ],
    )
    .await?;
    let access = credentials["access_token"]
        .as_str()
        .ok_or_else(|| "MyAnimeList returned no access token.".to_string())?;
    let response = client
        .get(format!("{API}/users/@me"))
        .query(&[("fields", "id,name")])
        .bearer_auth(access)
        .send()
        .await
        .map_err(error)?;
    if !response.status().is_success() {
        return Err("Could not verify the MyAnimeList account.".into());
    }
    let account: Value = response.json().await.map_err(error)?;
    let id = account["id"]
        .as_u64()
        .ok_or_else(|| "MyAnimeList returned no account ID.".to_string())?;
    let key = format!("mal:{id}");
    store(&key, &client_id, credentials)?;
    Ok(json!({"provider":"mal","id":id,"name":account["name"],"credential":key}))
}

#[tauri::command]
pub(crate) async fn mal_request(
    client: State<'_, Client>,
    key: String,
    operation: String,
    id: Option<u32>,
    offset: Option<u32>,
    status: Option<String>,
    progress: Option<u32>,
    search: Option<String>,
) -> Result<Value, String> {
    let target = id.unwrap_or_default();
    let details="num_episodes,media_type,status,start_date,start_season,genres,nsfw,alternative_titles,synopsis";
    let manga_details="num_chapters,num_volumes,media_type,status,start_date,genres,nsfw,alternative_titles,synopsis";
    let request=match operation.as_str() {
        "manga_search"=>client.get(format!("{API}/manga")).query(&[("q",search.unwrap_or_default()),("limit","20".into()),("offset",offset.unwrap_or_default().to_string()),("fields",manga_details.into())]),
        "manga_detail" if target>0=>client.get(format!("{API}/manga/{target}")).query(&[("fields",manga_details)]),
        "search"=>client.get(format!("{API}/anime")).query(&[("q",search.unwrap_or_default()),("limit","20".into()),("offset",offset.unwrap_or_default().to_string()),("fields",details.into())]),
        "detail" if target>0=>client.get(format!("{API}/anime/{target}")).query(&[("fields",details)]),
        "viewer"=>client.get(format!("{API}/users/@me")).query(&[("fields","id,name")]),
        "list"=>client.get(format!("{API}/users/@me/animelist")).query(&[
            ("limit","1000".to_owned()),("offset",offset.unwrap_or_default().to_string()),("nsfw","true".to_owned()),
            ("fields","list_status,num_episodes,media_type,status,start_date,genres,nsfw,alternative_titles".to_owned()),
        ]),
        "manga_list"=>client.get(format!("{API}/users/@me/mangalist")).query(&[
            ("limit","1000".to_owned()),("offset",offset.unwrap_or_default().to_string()),("nsfw","true".to_owned()),
            ("fields","list_status,num_chapters,num_volumes,media_type,status,start_date,genres,nsfw,alternative_titles".to_owned()),
        ]),
        "manga_entry" if target>0=>client.get(format!("{API}/manga/{target}")).query(&[("fields","my_list_status")]),
        "entry" if target>0=>client.get(format!("{API}/anime/{target}")).query(&[("fields","my_list_status")]),
        "add" if target>0=>{
            let status=status.as_deref().filter(|s| ["watching","completed","on_hold","dropped","plan_to_watch"].contains(s)).ok_or_else(|| "Invalid MyAnimeList status.".to_string())?;
            let mut form=vec![("status",status.to_owned())];
            if let Some(progress)=progress {form.push(("num_watched_episodes",progress.to_string()));}
            client.patch(format!("{API}/anime/{target}/my_list_status")).form(&form)
        },
        "rate" | "manga_rate" if target>0=>{
            let score=progress.filter(|value| (1..=10).contains(value)).ok_or_else(|| "Invalid rating.".to_string())?;
            let kind = if operation == "manga_rate" { "manga" } else { "anime" };
            client.patch(format!("{API}/{kind}/{target}/my_list_status")).form(&[("score", score)])
        },
        "unrate" | "manga_unrate" if target>0=>{
            let kind = if operation == "manga_unrate" { "manga" } else { "anime" };
            client.patch(format!("{API}/{kind}/{target}/my_list_status")).form(&[("score", 0)])
        },
        "manga_add" if target>0=>{
            let selected=status.as_deref().filter(|s| ["reading","completed","on_hold","dropped","plan_to_read"].contains(s)).ok_or_else(|| "Invalid MyAnimeList status.".to_string())?;
            let mut form=vec![("status",selected.to_owned())];
            if let Some(progress)=progress {form.push(("num_chapters_read",progress.to_string()));}
            client.patch(format!("{API}/manga/{target}/my_list_status")).form(&form)
        },
        "manga_remove" if target>0=>client.delete(format!("{API}/manga/{target}/my_list_status")),
        "remove" if target>0=>client.delete(format!("{API}/anime/{target}/my_list_status")),
        _=>return Err("Unsupported MyAnimeList operation.".into()),
    };
    let response = request
        .bearer_auth(token(&client, &key).await?)
        .send()
        .await
        .map_err(error)?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("MyAnimeList request failed ({status})."));
    }
    if operation == "remove" || operation == "manga_remove" {
        return Ok(json!({"deleted":true}));
    }
    response.json().await.map_err(error)
}

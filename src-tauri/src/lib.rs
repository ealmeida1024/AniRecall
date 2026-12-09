mod mal;
use rusqlite::{Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{sync::Mutex, time::Duration};
use tauri::{Manager, State};
struct Local(Mutex<Connection>);
fn error(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
fn load_local(db: State<Local>) -> Result<Option<Value>, String> {
    let db = db.0.lock().map_err(error)?;
    load_state(&db)
}

fn load_state(db: &Connection) -> Result<Option<Value>, String> {
    let value: Option<String> = db
        .query_row("SELECT data FROM local_state WHERE id=1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(error)?;
    let Some(value) = value else { return Ok(None) };
    let mut data: Value = serde_json::from_str(&value).map_err(error)?;
    let mut patches = db
        .prepare("SELECT media_id, data FROM review_patches")
        .map_err(error)?;
    let mut rows = patches.query([]).map_err(error)?;
    while let Some(row) = rows.next().map_err(error)? {
        let id: i64 = row.get(0).map_err(error)?;
        let patch: String = row.get(1).map_err(error)?;
        data["reviews"][id.to_string()] = serde_json::from_str(&patch).map_err(error)?;
    }
    let history: Option<String> = db
        .query_row("SELECT data FROM review_metadata WHERE id=1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(error)?;
    if let Some(history) = history {
        let history: Value = serde_json::from_str(&history).map_err(error)?;
        data["reviewTrail"] = history["reviewTrail"].clone();
        data["sessions"] = history["sessions"].clone();
    }
    let snapshot: Option<String> = db
        .query_row("SELECT data FROM active_snapshot WHERE id=1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(error)?;
    if let Some(snapshot) = snapshot {
        data["snapshot"] = serde_json::from_str(&snapshot).map_err(error)?;
    }
    Ok(Some(data))
}

fn initialize_storage(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("PRAGMA journal_mode=WAL;
        BEGIN;
        CREATE TABLE IF NOT EXISTS local_state(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS review_patches(media_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS review_metadata(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS workspaces(key TEXT PRIMARY KEY,data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS active_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
        INSERT OR IGNORE INTO active_snapshot SELECT id,json_extract(data,'$.snapshot')
            FROM local_state WHERE json_type(data,'$.snapshot')='object';
        UPDATE local_state SET data=json_remove(data,'$.snapshot') WHERE json_type(data,'$.snapshot') IS NOT NULL;
        COMMIT;")
}

fn save_state(db: &mut Connection, mut data: Value, keep_snapshot: bool) -> Result<(), String> {
    let fields = data
        .as_object_mut()
        .ok_or_else(|| "Invalid local state.".to_string())?;
    let snapshot = fields.remove("snapshot").filter(Value::is_object);
    let tx = db.transaction().map_err(error)?;
    if !keep_snapshot {
        if let Some(snapshot) = snapshot {
            tx.execute("INSERT INTO active_snapshot VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET data=excluded.data",[snapshot.to_string()]).map_err(error)?;
        } else {
            tx.execute("DELETE FROM active_snapshot WHERE id=1", [])
                .map_err(error)?;
        }
    }
    tx.execute(
        "INSERT INTO local_state VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
        [data.to_string()],
    )
    .map_err(error)?;
    tx.execute_batch("DELETE FROM review_patches; DELETE FROM review_metadata;")
        .map_err(error)?;
    tx.commit().map_err(error)
}

fn save_review_patch(
    db: &mut Connection,
    reviews: Vec<Value>,
    metadata: Value,
) -> Result<(), String> {
    let tx = db.transaction().map_err(error)?;
    for review in reviews {
        let id = review["media"]["id"]
            .as_i64()
            .filter(|id| *id > 0)
            .ok_or("Invalid review media ID.")?;
        tx.execute("INSERT INTO review_patches VALUES(?1,?2) ON CONFLICT(media_id) DO UPDATE SET data=excluded.data", (id, review.to_string())).map_err(error)?;
    }
    tx.execute(
        "INSERT INTO review_metadata VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
        [metadata.to_string()],
    )
    .map_err(error)?;
    tx.commit().map_err(error)
}

#[tauri::command]
async fn save_reviews(
    app: tauri::AppHandle,
    reviews: Vec<Value>,
    metadata: Value,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Local>();
        let mut db = state.0.lock().map_err(error)?;
        save_review_patch(&mut db, reviews, metadata)
    })
    .await
    .map_err(error)?
}

#[tauri::command]
fn save_local(db: State<Local>, data: Value, keep_snapshot: Option<bool>) -> Result<(), String> {
    let mut db = db.0.lock().map_err(error)?;
    save_state(&mut db, data, keep_snapshot.unwrap_or(false))
}

#[tauri::command]
fn switch_workspace(
    db: State<Local>,
    current_key: Option<String>,
    next_key: String,
    current: Value,
) -> Result<Option<Value>, String> {
    let mut db = db.0.lock().map_err(error)?;
    let tx = db.transaction().map_err(error)?;
    if current_key.as_ref() == Some(&next_key) {
        return Ok(Some(current));
    }
    if let Some(key) = current_key {
        tx.execute("INSERT INTO workspaces VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET data=excluded.data", [key,current.to_string()]).map_err(error)?;
    }
    let data: Option<String> = tx
        .query_row(
            "SELECT data FROM workspaces WHERE key=?1",
            [next_key],
            |row| row.get(0),
        )
        .optional()
        .map_err(error)?;
    tx.commit().map_err(error)?;
    data.map(|data| serde_json::from_str(&data).map_err(error))
        .transpose()
}

pub(crate) fn credential(key: Option<&str>) -> Result<keyring::Entry, String> {
    if cfg!(mobile) {
        return Err("Account credentials are only supported on desktop.".into());
    }
    keyring::Entry::new("AniRecall", key.ok_or("No account credential selected.")?).map_err(error)
}

/// GET/POST JSON for the import-only providers (Kitsu, Simkl). Hosts are allow-listed;
/// an optional keyring credential is sent as a bearer token and never returned to the page.
#[tauri::command]
async fn provider_json(
    client: State<'_, reqwest::Client>,
    url: String,
    headers: Option<std::collections::HashMap<String, String>>,
    credential: Option<String>,
    form: Option<std::collections::HashMap<String, String>>,
    body: Option<Value>,
) -> Result<Value, String> {
    let parsed = reqwest::Url::parse(&url).map_err(error)?;
    let host = parsed.host_str().unwrap_or_default();
    if parsed.scheme() != "https" || !["kitsu.io", "kitsu.app", "api.simkl.com"].contains(&host) {
        return Err("Blocked provider address.".into());
    }
    // A form body makes it a POST (Simkl device sign-in); otherwise a plain GET.
    let mut request = match (&form, &body) {
        (Some(fields), _) => client.post(parsed).form(fields),
        (None, Some(json)) => client.post(parsed).json(json),
        (None, None) => client.get(parsed),
    };
    for (k, v) in headers.unwrap_or_default() {
        request = request.header(k, v);
    }
    if let Some(key) = credential {
        request = request.bearer_auth(crate::credential(Some(&key))?.get_password().map_err(error)?);
    }
    let response = request.send().await.map_err(error)?;
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    Ok(json!({"status":status,"body":body}))
}

/// "Describe it" with the user's own AI key. The key never leaves the credential store except
/// in the request to the provider the user picked; only these three hosts are reachable.
#[tauri::command]
async fn ai_request(
    client: State<'_, reqwest::Client>,
    provider: String,
    model: String,
    body: Value,
) -> Result<Value, String> {
    if model.is_empty() || !model.chars().all(|c| c.is_ascii_alphanumeric() || "-._:".contains(c)) {
        return Err("Invalid model name.".into());
    }
    let key = crate::credential(Some(&format!("ai:{provider}")))?
        .get_password()
        .map_err(|_| "Add your AI key first.".to_string())?;
    let request = match provider.as_str() {
        "anthropic" => client
            .post("https://api.anthropic.com/v1/messages")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .header("anthropic-beta", "server-side-fallback-2026-07-01"),
        "openai" => client.post("https://api.openai.com/v1/chat/completions").bearer_auth(key),
        "gemini" => client
            .post(format!("https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"))
            .header("x-goog-api-key", key),
        _ => return Err("Unknown AI provider.".into()),
    };
    let response = request.json(&body).send().await.map_err(error)?;
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    Ok(json!({"status":status,"body":body}))
}

/// The models the saved key can use, as {id, name}, newest first where the provider says so.
#[tauri::command]
async fn ai_models(client: State<'_, reqwest::Client>, provider: String) -> Result<Value, String> {
    let key = crate::credential(Some(&format!("ai:{provider}")))?
        .get_password()
        .map_err(|_| "Add your AI key first.".to_string())?;
    let request = match provider.as_str() {
        "anthropic" => client
            .get("https://api.anthropic.com/v1/models?limit=100")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01"),
        "openai" => client.get("https://api.openai.com/v1/models").bearer_auth(key),
        "gemini" => client
            .get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000")
            .header("x-goog-api-key", key),
        _ => return Err("Unknown AI provider.".into()),
    };
    let response = request.send().await.map_err(error)?;
    let status = response.status().as_u16();
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    Ok(json!({"status":status,"body":body}))
}

#[tauri::command]
fn store_token(token: Option<String>, key: Option<String>) -> Result<(), String> {
    let entry = credential(key.as_deref())?;
    match token {
        Some(token) => entry.set_password(&token).map_err(error),
        None => match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(error(e)),
        },
    }
}

#[tauri::command]
fn has_token(key: Option<String>) -> Result<bool, String> {
    match credential(key.as_deref())?.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(error(e)),
    }
}

#[tauri::command]
async fn graphql(
    client: State<'_, reqwest::Client>,
    query: String,
    variables: Value,
    auth: bool,
    credential: Option<String>,
) -> Result<Value, String> {
    let mut request = client
        .post("https://graphql.anilist.co")
        .json(&json!({ "query": query, "variables": variables }));
    if auth {
        request = request.bearer_auth(
            crate::credential(credential.as_deref())?
                .get_password()
                .map_err(error)?,
        );
    }
    let response = request.send().await.map_err(error)?;
    let status = response.status().as_u16();
    let retry = response
        .headers()
        .get("retry-after")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.parse::<u64>().ok());
    let body = response.json::<Value>().await.unwrap_or(Value::Null);
    Ok(json!({"status":status,"retry":retry,"body":body}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn review_patches_survive_reload_and_full_saves_clear_them() {
        let mut db = Connection::open_in_memory().unwrap();
        initialize_storage(&db).unwrap();
        save_state(
            &mut db,
            json!({
                "snapshot":{"id":42},
                "reviews":{"7":{"media":{"id":7},"decision":"watched"}}
            }),
            false,
        )
        .unwrap();

        let review = json!({"media":{"id":8},"decision":"dropped","progress":0});
        let metadata = json!({"reviewTrail":[{"changes":[{"id":8}]}],"sessions":[]});
        save_review_patch(&mut db, vec![review.clone()], metadata.clone()).unwrap();
        let merged = load_state(&db).unwrap().unwrap();
        assert_eq!(merged["reviews"]["8"], review);
        assert_eq!(merged["reviews"]["7"]["decision"], "watched");
        assert_eq!(merged["reviewTrail"], metadata["reviewTrail"]);
        assert_eq!(merged["snapshot"]["id"], 42);

        let mut undo = merged;
        undo["reviews"].as_object_mut().unwrap().remove("8");
        undo["reviewTrail"] = json!([]);
        save_state(&mut db, undo.clone(), true).unwrap();
        assert_eq!(load_state(&db).unwrap(), Some(undo));
    }

    #[test]
    fn migrates_existing_library_and_keeps_snapshot_during_review_writes() {
        let mut db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE local_state(id INTEGER PRIMARY KEY,data TEXT NOT NULL);")
            .unwrap();
        db.execute(
            "INSERT INTO local_state VALUES(1,?1)",
            [r#"{"snapshot":{"id":42,"entries":{"7":{"progress":8}}},"reviews":{"7":"read"}}"#],
        )
        .unwrap();
        initialize_storage(&db).unwrap();
        let snapshot: String = db
            .query_row("SELECT data FROM active_snapshot WHERE id=1", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&snapshot).unwrap()["entries"]["7"]["progress"],
            8
        );
        save_state(&mut db, json!({"reviews":{"7":"reviewed"}}), true).unwrap();
        let retained: String = db
            .query_row("SELECT data FROM active_snapshot WHERE id=1", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(snapshot, retained);
        let state: String = db
            .query_row("SELECT data FROM local_state WHERE id=1", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&state).unwrap()["reviews"]["7"],
            "reviewed"
        );
    }
}

#[cfg(target_os = "windows")]
fn hide_native_border(app: &tauri::App) {
    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: isize,
            attribute: u32,
            value: *const std::ffi::c_void,
            size: u32,
        ) -> i32;
    }
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(hwnd) = window.hwnd() {
            const BORDER_COLOR: u32 = 34;
            const COLOR_NONE: u32 = 0xffff_fffe;
            // Windows 11 accepts this setting. Older versions leave the frame unchanged.
            unsafe {
                DwmSetWindowAttribute(
                    hwnd.0 as isize,
                    BORDER_COLOR,
                    (&COLOR_NONE as *const u32).cast(),
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    builder
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            hide_native_border(app);
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = Connection::open(dir.join("anirecall.sqlite3"))?;
            initialize_storage(&db)?;
            app.manage(Local(Mutex::new(db)));
            app.manage(
                reqwest::Client::builder()
                    .timeout(Duration::from_secs(25))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()?,
            );
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_local,
            save_local,
            save_reviews,
            store_token,
            ai_request,
            ai_models,
            has_token,
            graphql,
            provider_json,
            switch_workspace,
            mal::mal_login,
            mal::mal_request
        ])
        .run(tauri::generate_context!())
        .expect("AniRecall could not start");
}

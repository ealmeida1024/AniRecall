// Builds latest.json for the Tauri updater from a folder of signed release files.
// Usage: node tools/latest-json.cjs <release-dir> <tag> [repo]
// Expects the updater artifacts next to their .sig files (the .sig text is copied into latest.json,
// so the .sig files themselves are not published):
//   Windows: AniRecall_Windows_<ver>.exe   macOS: *.app.tar.gz   Linux: AniRecall_Linux_<ver>.AppImage
const fs = require("node:fs");
const path = require("node:path");

const [dir, tag, repo = "ealmeida1024/AniRecall"] = process.argv.slice(2);
if (!dir || !tag) throw new Error("usage: latest-json.cjs <release-dir> <tag> [repo]");
const version = tag.replace(/^v/, "");
const files = fs.readdirSync(dir);
const url = (name) => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`;
const signed = (test) => {
  const name = files.find((f) => test(f) && files.includes(f + ".sig"));
  return name && { signature: fs.readFileSync(path.join(dir, name + ".sig"), "utf8").trim(), url: url(name) };
};

const platforms = {};
const win = signed((f) => /(_x64-setup|_Windows_[\d.]+)\.exe$/.test(f));
if (win) platforms["windows-x86_64"] = win;
const mac = signed((f) => f.endsWith(".app.tar.gz"));
if (mac) platforms["darwin-aarch64"] = platforms["darwin-x86_64"] = mac;
const linux = signed((f) => f.endsWith(".AppImage"));
if (linux) platforms["linux-x86_64"] = linux;
if (!Object.keys(platforms).length) throw new Error("no signed updater artifacts found in " + dir);

const notes = process.env.RELEASE_NOTES || `AniRecall ${version}. See the release page for details.`;
const out = { version, notes, pub_date: new Date().toISOString(), platforms };
fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify(out, null, 2));
console.log("latest.json:", Object.keys(platforms).join(", "));

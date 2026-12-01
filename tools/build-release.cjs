// Local signed Windows build: node tools/build-release.cjs
// Reads the updater key from %USERPROFILE%/.tauri/anirecall-updater.key (never stored in the repo),
// builds the NSIS installer, and writes AniRecall_Windows_<version>.exe + latest.json into releases/v<version>/
// (upload those two; the .sig stays local because latest.json already contains it).
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execSync } = require("node:child_process");

const key = path.join(os.homedir(), ".tauri", "anirecall-updater.key");
if (!fs.existsSync(key)) throw new Error("Missing updater key at " + key);
const version = require("../package.json").version;
const env = { ...process.env, TAURI_SIGNING_PRIVATE_KEY: fs.readFileSync(key, "utf8"), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "" };
execSync("npm run tauri -- build", { stdio: "inherit", env });

const nsis = path.join("src-tauri", "target", "release", "bundle", "nsis");
const out = path.join("releases", "v" + version);
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(nsis).filter((f) => f.includes(version)))
  fs.copyFileSync(path.join(nsis, f), path.join(out, f.replace(/AniRecall_.*_x64-setup\.exe/, `AniRecall_Windows_${version}.exe`)));
execSync(`node tools/latest-json.cjs "${out}" v${version}`, { stdio: "inherit" });
console.log("Release files in", out, ":", fs.readdirSync(out).join(", "));

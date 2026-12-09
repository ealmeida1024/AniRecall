# AniRecall

<img src="public/brand/mark.svg" width="72" align="right" alt="AniRecall logo">

**Find the anime and manga you forgot to add to your list.**

AniRecall is a free, open-source desktop app for [AniList](https://anilist.co), [MyAnimeList](https://myanimelist.net), [Kitsu](https://kitsu.app) and [Simkl](https://simkl.com) users. If your list is missing half the shows you watched years ago, AniRecall shows you likely candidates one at a time, and you sort them in a couple of seconds each: watched, never watched, watching, plan to watch, dropped, or skip. Nothing is sent to your account until you preview the changes and confirm.

It's unofficial and has no server: your library, reviews and ratings stay on your computer.

## What's new in 0.9.0

- **Describe It**: describe a show or manga you half remember ("elf mage on a long journey after the hero's party won") and AniRecall finds the closest matches. It's in the top menu.
- **Searches about 14,000 anime and 20,000 manga on your device**, then looks further on AniList using matching tags (never your words).
- **Your own AI (optional)**: add a Claude, Gemini or OpenAI key for vague or long descriptions, then pick a model from the list. The key stays in your system's credential store.
- **What's new** screen after each update.
- Fixed: on phones, the top bar sat under the system status bar.

### 0.8.0

- **Match my lists fixes disagreements** in status, progress and score, not just missing titles.
- **Scores convert to each account's scale**, including your AniList score setting (100, 10.0, 10, 5 stars, 3 smileys).
- **Sync log** with a Retry button for anything that failed.
- **List backups** as JSON or MyAnimeList XML, restored through Match my lists.
- **Airing this week** calendar on Home, and auto-updates on Mac.

### 0.7.0

- **Linked accounts**: connect AniList, MyAnimeList, Kitsu and Simkl at the same time. Synced changes go to every account that can be written to, and Discovery skips anything on any of your lists.
- **Match my lists**: see what each account is missing compared to the others, and copy it over with one click.
- **Your choice per account**: a "Send synced changes here" switch on each linked account.
- Kitsu stays import-only, with a warning in Accounts.

### 0.6.0

- **Year in Review**: episodes, hours watched, your top shows, genres and a month-by-month chart.
- **Import your Netflix or Crunchyroll watch history** and mark what's missing from your list.
- **New seasons** of shows you watched, right on the home screen.
- **Keyboard shortcuts** (press `?`), **undo for synced ratings**, select-all in Grid Discovery, and full translations.
- Rating Review now only shows titles you are watching or have finished.

[Full changelog](CHANGELOG.md)

![Reviewing a title in Smart Discovery](.github/screenshots/review.jpg)

<details>
<summary>More screenshots</summary>

![Grid Discovery](.github/screenshots/grid.jpg)
![Light theme](.github/screenshots/review-light.jpg)
![Choosing a library](.github/screenshots/picker.jpg)
![Home](.github/screenshots/home.jpg)

</details>

## What it does

- **Describe It** finds a title from a description of what you remember, on your device, with an optional AI of your own.
- **Smart Discovery** suggests titles you probably saw, based on your list, and explains why each one appeared.
- **Based on Your Taste** ranks suggestions by your scores, genres, tags and the seasons you watched most.
- **Franchise Recovery** finds sequels, films, OVAs and spin-offs of series already on your list, without assuming you saw the whole franchise.
- **Grid Discovery** shows a page of covers at once, filterable by genre, format, studio and year.
- **Season / Release Explorer**, **Catalogue Search**, **Memory Challenge**, **Speed Run** and **Deep Recovery** offer other ways to jog your memory.
- **Rating Review** walks through every unrated entry on your list (completed, paused, dropped and so on) so you can score them 1 to 10.
- **Pending Sync** previews every change before it's written to AniList or MyAnimeList, and the sync log lets you undo.
- **Anime and manga** have separate reviews, ratings, filters and history.
- **Keyboard-first**: number keys pick an answer, → skips, ↓ blacklists, ← or Backspace goes back. Undo works several steps deep.
- **Works with AniList, MyAnimeList, Kitsu and Simkl, all at once.** Link several accounts and AniRecall keeps them in step: AniList, MyAnimeList and Simkl get your synced changes; Kitsu is import-only.
- **Your language**: English, Spanish, Portuguese, Russian or Japanese, and English or romaji titles.
- **Five themes plus Match system** (dark and light manga-page styles), window size presets including a phone layout, and reduced-motion support.
- **Backups**: export your reviews and ratings to a file and import them on another computer.
- **Watch history import**: upload your Netflix or Crunchyroll viewing history to find anime missing from your list.
- **Year in Review**: a yearly recap of what you watched, with hours, top shows and genres.
- **New seasons**: sequels of shows you watched that are airing or announced.
- **Automatic updates**: the desktop app checks for a new version on start and installs it with one click.

## Download

Open the [latest release](../../releases/latest) and pick the file for your device:

| Your device | File | Good to know |
|---|---|---|
| Windows | `AniRecall_Windows_<version>.exe` | Full app. Updates install from inside the app. |
| Mac | `AniRecall_Mac_<version>.dmg` | Full app. Download new versions by hand for now. |
| Linux | `AniRecall_Linux_<version>.AppImage` | Full app. Updates install from inside the app. |
| Linux (Ubuntu/Debian) | `AniRecall_Linux_<version>.deb` | Full app. Download new versions by hand. |
| Android | `AniRecall_Android_<version>.apk` | Import a public AniList or Kitsu list and review it on your phone. Signing in and syncing changes back need the desktop app. |

`latest.json` on the release page is for the auto-updater; you don't need it.

### "Unknown publisher" warnings

AniRecall isn't code-signed with a paid certificate yet, so your system may warn you the first time:

- **Windows:** "Windows protected your PC" → click **More info** → **Run anyway**.
- **Mac:** right-click the app → **Open** → **Open**. Or allow it under System Settings → Privacy & Security.
- **Android:** allow installing from your browser or file manager when asked.

The source code is all here, and every release is built by GitHub Actions from this repository.

## Get started

A new installation opens with an empty workspace. In **Accounts**, type your own public AniList username to import a library. You can also connect your account on desktop to see its private titles and synchronize changes. AniRecall keeps separate workspaces for each verified account.

Discovery and **Rating Review** share the same menus for anime and manga. Choose a library when opening a mode, or switch with **Library type** on the mode's toolbar. The app keeps each library's reviews, ratings, and synchronization queue separate. Under **Discovery filters → Genre priority**, select genres in your preferred order to move matching titles up while keeping other genres available.

**Rating Review** is in **More**. It shows unrated titles you are watching, have completed or are rewatching (or the reading equivalents for manga). Plan-to-watch, paused and dropped titles are left out. Give a score from 1 to 10, skip a title, or go back using **Previous title**. Scores and skips survive restart. A dedicated rating sync preview lists your draft scores. Confirming it checks the active account and updates only scores on still-unrated entries. Changing a score on a provider is a separate operation from adding a title.

### Desktop account setup

- **AniList**. In [AniList developer settings](https://anilist.co/settings/developer), register a client with `https://anilist.co/api/v2/oauth/pin` as its redirect URL. In AniRecall, open **Accounts → Sign in to AniList**, enter the client ID, authorize in your browser and paste the returned token.
- **MyAnimeList**. Register a public client under [MyAnimeList API configuration](https://myanimelist.net/apiconfig) with `http://localhost:42873/callback` as its redirect URL. In AniRecall, enter its client ID and connect in your browser. MyAnimeList’s OAuth flow requires compatible client registration.
- **Kitsu**. In **Accounts**, type your Kitsu username and choose **Import Kitsu list**. Your library must be public.
- **Simkl** (desktop). Create a free app in [Simkl developer settings](https://simkl.com/settings/developer/) and choose the **TV, devices & command line** type (code sign-in, no secret). Paste its client ID in **Accounts → Simkl**, and enter the short code Simkl shows you at simkl.com/pin.
- **Android**. Public AniList import and local review workspaces are available in the Android source target. Account authentication and provider writes are desktop features in this release. The workflow produces a debug-signed APK for sideloading and testing.

AniRecall stores desktop credentials in the platform credential store. On Linux, a running Secret Service such as GNOME Keyring or KWallet with Secret Service support is required for account sign-in. The app ships with no client secrets or personal library. Older builds without a saved account record may require reconnecting your original provider before refreshing.

## Build

Install Node.js 22+, Rust stable and your platform's [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). On Linux also install the D-Bus development package (`libdbus-1-dev` on Debian/Ubuntu).

```sh
npm ci
npm test
npm run tauri -- build
```

For macOS universal builds, install both Darwin Rust targets and add `--target universal-apple-darwin`. Desktop packages can be unsigned unless the publisher configures signing. For Android, install the SDK, NDK and JDK, then run:

```sh
rustup target add aarch64-linux-android
npm run tauri -- android init --ci --skip-targets-install
npm run tauri -- icon app-icon.png
npm run tauri -- android build --apk --debug --target aarch64
```

**Releases and updates.** Release builds are signed for the in-app updater. Locally, `node tools/build-release.cjs` reads the signing key from `~/.tauri/anirecall-updater.key` and writes the installer, its `.sig` and `latest.json` to `releases/v<version>/`; upload all three to the GitHub release. GitHub Actions can build all four platforms. A `vX.Y.Z` tag publishes the installers after the platform builds pass. An optional read-only AniList test accepts a public profile through `VITE_ANIRECALL_TEST_PROFILE`. Mock tests exercise writes without changing a live account.

## License and artwork

Source code is [MIT licensed](LICENSE). The bundled character is FALLiNG_AiR’s [Visual Novel Character Sprite](https://opengameart.org/content/visual-novel-character-sprite), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The background is Utagawa Hiroshige’s public-domain [A Snowy Evening at Kanbara Station](https://www.metmuseum.org/art/collection/search/36937). Catalogue artwork comes from the providers at runtime.

Found a bug or have an idea? [Open an issue](../../issues/new/choose). Translations live in [`src/i18n.ts`](src/i18n.ts); pull requests with fixes are welcome.

See the [privacy notice](PRIVACY.md), [AniList API terms](https://docs.anilist.co/guide/terms-of-use) and [MyAnimeList API agreement](https://myanimelist.net/static/apiagreement.html). AniRecall is a companion to users’ existing lists and has no hosted backend or shared catalogue mirror.

The library chooser displays banners for *Frieren: Beyond Journey’s End* and *DAN DA DAN* from the AniList CDN. The Manga panel uses a manga collage supplied by the project owner. Source Sans 3, Bitter and Barlow Condensed are distributed under the SIL Open Font License. Copies of the font licenses are in [public/brand](public/brand).

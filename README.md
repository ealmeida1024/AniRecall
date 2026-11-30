# AniRecall

AniRecall is an unofficial, open-source companion for anime and manga libraries. Rediscover titles, review unrated entries, and preview changes before syncing to AniList or MyAnimeList.

**Downloads.** The [latest release](../../releases/latest) provides a Windows x64 installer, a universal macOS DMG, Linux x64 DEB and AppImage packages, and an Android arm64 preview APK.

## Get started

A new installation opens with an empty workspace. In **Accounts**, type your own public AniList username to import a library. You can also connect your account on desktop to see its private titles and synchronize changes. AniRecall keeps separate workspaces for each verified account.

Discovery and **Rating Review** share the same menus for anime and manga. Choose a library when opening a mode, or switch with **Library type** on the mode's toolbar. The app keeps each library's reviews, ratings, and synchronization queue separate. Under **Discovery filters → Genre priority**, select genres in your preferred order to move matching titles up while keeping other genres available.

**Rating Review** is in **More**. It shows unrated entries from every imported status, including completed, current, planning, paused, dropped and repeating. Give a score from 1 to 10, skip a title, or go back using **Previous title**. Scores and skips survive restart. A dedicated rating sync preview lists your draft scores. Confirming it checks the active account and updates only scores on still-unrated entries. Changing a score on a provider is a separate operation from adding a title.

### Desktop account setup

- **AniList**. In [AniList developer settings](https://anilist.co/settings/developer), register a client with `https://anilist.co/api/v2/oauth/pin` as its redirect URL. In AniRecall, open **Accounts → Sign in to AniList**, enter the client ID, authorize in your browser and paste the returned token.
- **MyAnimeList**. Register a public client under [MyAnimeList API configuration](https://myanimelist.net/apiconfig) with `http://localhost:42873/callback` as its redirect URL. In AniRecall, enter its client ID and connect in your browser. MyAnimeList’s OAuth flow requires compatible client registration.
- **Android preview**. Public AniList import and local review workspaces are available in the Android source target. Account authentication and provider writes are desktop features in this release. The workflow produces a debug-signed APK for sideloading and testing.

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

GitHub Actions can build all four platforms. A `vX.Y.Z` tag publishes the installers after the platform builds pass. An optional read-only AniList test accepts a public profile through `VITE_ANIRECALL_TEST_PROFILE`. Mock tests exercise writes without changing a live account.

## License and artwork

Source code is [MIT licensed](LICENSE). The bundled character is FALLiNG_AiR’s [Visual Novel Character Sprite](https://opengameart.org/content/visual-novel-character-sprite), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The background is Utagawa Hiroshige’s public-domain [A Snowy Evening at Kanbara Station](https://www.metmuseum.org/art/collection/search/36937). Catalogue artwork comes from the providers at runtime.

See the [privacy notice](PRIVACY.md), [AniList API terms](https://docs.anilist.co/guide/terms-of-use) and [MyAnimeList API agreement](https://myanimelist.net/static/apiagreement.html). AniRecall is a companion to users’ existing lists and has no hosted backend or shared catalogue mirror.

The library chooser uses public-domain frames from Kōuchi Jun’ichi’s [Namakura Gatana](https://commons.wikimedia.org/wiki/File:Kouichi_Jun%27ichi_-_Namakura_Gatana_(1917)_-_4-minute_restored_version.webm) and Manzō Miyashita’s [Urashima Tarō](https://commons.wikimedia.org/wiki/File:Urashima_Tar%C5%8D_(1931).webm), alongside Rakuten Kitazawa’s [Tagosaku to Mokube no Tokyo Kenbutsu](https://commons.wikimedia.org/wiki/File:Tagosaku_to_Mokube_no_Tokyo_Kenbutsu.jpg). Source Sans 3, Bitter and Barlow Condensed are distributed under the SIL Open Font License. Copies of the font licenses are in [public/brand](public/brand).

# Changelog

## 0.6.1 (2026-12-02)

- **Simkl sign-in works with new Simkl apps.** AniRecall now uses Simkl's device sign-in. When you create the Simkl app, choose **TV, devices & command line**; no redirect URL is needed.
- Clear message when Simkl doesn't recognise a client ID.
- Links inside sentences (like "Simkl developer settings") look like links instead of buttons.

## 0.6.0 (2026-12-02)

**New**
- **Year in Review** (More → Year in Review): titles finished, episodes, hours watched, your most-watched and highest-rated shows, favourite genres and studio, and a month-by-month chart. Copy a summary to share.
- **Import Netflix or Crunchyroll watch history** (Accounts): AniRecall finds the anime in your viewing history that are missing from your list; you pick which to mark as watched.
- **New seasons** on Home: sequels of shows you watched that are airing now or announced, with one-click Watching / Plan to watch.
- **Keyboard shortcuts**: press `?` anywhere to see them. Rating Review now works from the keyboard too (1–9 and 0 for scores, arrows to skip or go back).
- **Undo synced ratings**: Rating Review lists the scores you synced; Undo puts a title back to no score, only if the score on the site is still the one AniRecall set.
- **Grid Discovery**: "Select all on this page" and an action bar that stays on screen.
- **Translations** now cover the whole app, including messages, errors and help text.

**Changes**
- Rating Review only shows titles you are watching, have completed or are rewatching.

**Fixes and housekeeping**
- Removed unused code and styles (no visible change). Every push now runs the tests and a UI check on GitHub.

## 0.5.1 (2026-12-01)

- **Please reinstall once by hand** if you have 0.4.5 or 0.5.0: the update-signing key was replaced, so those versions can't install this update themselves. From 0.5.1 on, updates install from inside the app again.
- The "update available" notice is now a small box in the corner instead of a large banner.
- Signed Android APK; macOS and Linux builds are back.

## 0.5.0 (2026-12-01)

**New**
- Kitsu import (public username, anime or manga) and Simkl import (anime, sign in with a short code). Both are import-only; your reviews stay in AniRecall.
- Interface in English, Spanish, Portuguese, Russian and Japanese (Settings → Language, follows your system by default).
- Title language setting: shortest title, English titles, or Japanese titles in romaji.
- "Match system" theme that follows Windows/OS light or dark mode.
- Step-by-step setup guide on the home screen.
- Session counter under the review buttons: how many you reviewed and how many are waiting.
- Import a backup (Settings → Local data). Exports now include your ratings.
- "Copy error details" and "Report it on GitHub" on every error.
- Android: signed APK builds.

**Fixes**
- Synopsis previews no longer show large blank gaps.

## 0.4.5 (2026-12-01)
- Manga-page redesign across every screen, five contrast-checked themes, new logo and icon.
- In-app updates: AniRecall checks for a new version on start and installs it with one click.

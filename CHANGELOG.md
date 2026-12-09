# Changelog

## 0.9.0 (2026-12-09)

- **Describe It.** Describe a show or manga you half remember ("elf mage on a long journey after the hero's party won") and AniRecall finds the closest matches. It's in the top menu.
- **Searches about 14,000 anime and 20,000 manga on your device.** The titles come with the app, so results show up in moments. AniRecall then looks further on AniList using matching tags (never your words).
- **Your own AI (optional).** Add a Claude, Gemini or OpenAI key in Describe It for vague or long descriptions; it usually gives more accurate results. After you save the key, pick a model from the list. The key stays in your system's credential store.
- **What's new.** After an update, AniRecall shows what changed, like this.
- Fixed: on phones, the top bar (with the theme selector) sat under the system status bar.

## 0.8.0 (2026-12-03)

- **Match my lists fixes disagreements.** Titles on two accounts with a different status, progress or score are listed under "Different on...", showing what changes. You pick which way each one goes.
- **Copy scores (optional).** Scores are converted to each account's own scale: for AniList, the one picked in your AniList settings (100 points, 10.0, 10, 5 stars or 3 smileys); 1-10 for MyAnimeList and Simkl. 8/10 and 80/100 count as the same score.
- **Sync log with retry.** Every change sent to an account is recorded with whether it worked. Failed changes can be retried from Accounts or Pending Sync.
- **List backups.** Save every connected list as JSON, or export as MyAnimeList XML. Restoring loads the file into Match my lists, so you choose what to put back.
- **Airing this week.** Home shows the next 7 days of episodes for anime you're watching or planning, in your local time.
- **Mac auto-updates.** Mac builds now include the update package, so the next release installs itself on Mac too.

## 0.7.1 (2026-12-03)

- **Choose which linked accounts get your synced changes.** Each linked account has a "Send synced changes here" switch (on by default). Turn it off and that account is only read: it still counts for Discovery and Match my lists, but Sync sends it nothing.
- Fixed: a linked Simkl account was labelled "Import only" even though AniRecall can write to it.

## 0.7.0 (2026-12-03)

**Linked accounts**
- Connecting a second service no longer replaces your account. It's **linked** alongside your main one (Accounts → Your accounts), and you can make any linked account the main one or remove it.
- **Synced changes go to every linked account** that can be written to: AniList and MyAnimeList (signed in) and Simkl.
- **Kitsu stays import-only.** AniRecall reads it but never writes to it, and Accounts shows a warning saying so.
- **Discovery uses all your lists combined**: anything on any linked account counts as already on your list.
- **Match my lists**: compares your accounts and shows, for each one, the titles your other lists have that it doesn't. Pick what to copy; titles are added with the same status. Scores are not copied.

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

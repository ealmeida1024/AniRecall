# QA scripts

Headless Edge via `playwright-core`, mocked AniList (writes are refused). Build first: `npx vite build`.

- `library-redesign-qa.cjs`: current regression check (picker, toolbar heights, rating history, filters).
  Run `ANIRECALL_QA_WIDTH=1180 node tools/qa/library-redesign-qa.cjs` and again with `430`.


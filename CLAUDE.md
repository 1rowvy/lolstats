# CLAUDE.md

lolstats is a Tauri 2 + React 19 + TypeScript + Vite desktop app that helps a beginner learn League of Legends.
The core feature is **champion guides**: how to play each champion and what to build, always with the reason why.
Around it: a reference (champions/items), general beginner guides, quizzes, a champ-select advisor,
a live in-game coach and match stats.
The roadmap with checkboxes is in `PLAN.md`. Keep it updated when you finish or change a step.

## Context

- The user speaks Russian, so all UI text and explanations are in Russian. Code, identifiers, comments and commits are in English.
- The user **plays on Windows** and **develops on Fedora Linux**. LoL does not run on Linux (Vanguard).
  Anything that needs the game (LCU, Live Client API) must have a **demo/mock mode** so it can be built and tested on Linux.
- The user is a LoL beginner. Advice shown in the app must explain *why*, not just *what*.

## Commands

```bash
npm install
npm run tauri dev        # run the app (Vite on :1420 + Rust)
npm run build            # tsc + vite build (frontend type check)
cd src-tauri && cargo check && cargo clippy
npm run tauri build      # local bundle for the current OS
npm run check:guides     # validate hand-written guides against the current patch (once scripts/check-guides.ts exists)
```

Releases are signed for the in-app updater: GitHub secret `TAURI_SIGNING_PRIVATE_KEY` holds the contents of
`~/.tauri/lolstats.key` (never commit it). The key has no password, so `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` is unset. The updater reads
`latest.json` from the latest *published* release.
Releases: bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then push a `v*` tag.
`.github/workflows/release.yml` builds Windows and Linux installers into a draft GitHub release.
`.github/workflows/ci.yml` type-checks the frontend and runs `cargo check` on pushes and PRs.

## Architecture

- `src-tauri/src/`: Rust commands. Every network call goes through Rust (`reqwest`, rustls), not the webview.
  - Data Dragon JSON is cached on disk under `app_cache_dir/ddragon/<version>/<lang>/` and is returned to the
    frontend as a raw `String`, which the frontend `JSON.parse`s.
  - Live Client API (`https://127.0.0.1:2999`) and LCU (`https://127.0.0.1:<port>` + basic auth `riot:<password>`
    from the `lockfile`) use self-signed certs. Use a separate client with `danger_accept_invalid_certs`,
    used **only** for 127.0.0.1.
  - LCU and Riot API commands must keep their **allowlist of GET paths**. Never expose a generic proxy,
    and never send POST/PUT/PATCH/DELETE to the LCU.
- `src/lib/`: invoke wrappers, Data Dragon helpers (image URLs, HTML cleanup), `archetype.ts`, the build/rune engine
  (`builds.ts`), guide assembly (`guides.ts`), quiz generators (`quiz.ts`), localStorage state (`storage.ts`),
  the live coach and demo simulator, stats aggregation.
- `src/data/champions/<ChampionId>.ts`: hand-written guides typed as `ChampionGuide`, registered in `index.ts`.
  `<ChampionId>` is the Data Dragon id (`MissFortune`, `MasterYi`), not the display name.
- `src/pages/`: one component per sidebar tab. Navigation is simple state in `App.tsx` (no router).
- Images load directly from the Data Dragon CDN (`csp` is null in `tauri.conf.json`).

## Champion guides

- Every champion has a guide. Hand-written guides exist for the beginner pool listed in `PLAN.md`; every other
  champion gets an auto-guide built from Data Dragon (`allytips`, `enemytips`, spells, `info`, tags) plus its
  archetype texts in `src/data/archetypes.ts`. `guides.ts` merges them field by field: hand-written wins, the
  auto-guide fills the gaps. The UI marks auto-guides as automatic.
- Guide text is in Russian, written for a beginner: short sentences, no unexplained slang (or link to the glossary).
  Every build item, rune, summoner spell, skill-order choice and combo needs a `reason`.
- Reference items, runes and summoner spells **by ID**, never by name. Names and icons come from Data Dragon.
- Each hand-written guide stores the `patch` it was written for. When editing one, update `patch`.
- Write guides yourself. Do not copy text from u.gg, op.gg, mobafire, the wiki, etc.
- Run `npm run check:guides` after adding or editing a guide.

## Rules

- Comply with Riot's third-party policy: read-only, no automation of gameplay, no info the player could not see.
  In-game features (live coach, overlay) highlight and explain, they never dictate decisions ("go to base", "go to dragon");
  no power-spike/level alerts, no enemy cooldown or ultimate timers. The overlay is a separate click-through window
  (never inject into the game) and shows only static guide data plus the player's own state.
  Never read or show player names in champion select.
  Do not scrape u.gg/op.gg/etc. Builds come from our own heuristic engine (`src/lib/builds.ts`).
- Item lists in the build engine are referenced by item ID with fallbacks. Always filter against the current
  patch's `item.json` (Summoner's Rift = map `11`, purchasable), because items change every season.
- The Riot API key is user-supplied and stored locally. Never commit keys and never log them.
- Persist small user state (quiz records, learning plan, settings, local game history) in `localStorage`.

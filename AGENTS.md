# AGENTS.md

Constraints for anyone changing this repository, coding agents included. Setup, commands, CI and the release flow are in [CONTRIBUTING.md](.github/CONTRIBUTING.md). This page lists what the code does not tell you on its own.

Keep the repository root to what a visitor or a tool needs there: source in `src/`, tests in `tests/`, scripts and tool configuration in `tools/`, documents in `docs/`.

## A change is done when

- `npm run lint`, `npm test`, `node tools/docs-sync.mjs --check` and `npm run build` all exit 0 with no warnings. These are the CI steps, on Node 20 and 22.
- `git diff --exit-code -- styles.css manifest.json` is clean after the build. CI fails otherwise.
- A new test file is added to `testNames` in `tests/run-tests.mjs`. The runner does not discover tests by itself.

## Generated files

- `styles.css` is built by `src/styles/build.mjs` (`npm run styles`; `npm run build` runs it first) from `src/styles/apple-kit.css`, `src/styles/ap-helpers.css`, `src/styles/plugin.css` and `src/styles/ap-signature.css`. Put this plugin's rules in `src/styles/plugin.css` and commit the rebuilt `styles.css` with it.
- `src/styles/ap-signature.css` is the same file in several plugins. Do not edit it here.
- `main.js` is build output and ignored by Git.
- README text between `<!-- DOCS-SYNC:START key -->` and `<!-- DOCS-SYNC:END -->` comes from `manifest.json`. Run `node tools/docs-sync.mjs` instead of editing it.

## Mobile

- `isDesktopOnly` is `false`: the plugin runs on phones. Use only the Obsidian API. No Node or Electron modules (`fs`, `path`, `child_process`, `electron`), no `require`.

## User data

- Offline and inside the vault. No network requests, no clipboard, no other programs, nothing read or written outside the vault. Open an issue before any change that would alter that.
- Records live in the plugin's `data.json`. A file that is there but cannot be read is not the same as no file: it is copied to `data-unreadable-<date>.json` before it is written over, or left alone when it cannot be copied (`src/dataFile.ts`). The only notes written are the report and the `.ics` file, and only when the user exports. `writeVaultFile` in `src/main.ts` replaces a file only when it is the plugin's own export; otherwise it saves beside it as *name (2)*. Any new write follows the same rule.
- Write `data.json` only through `save()` in `src/main.ts`. It reads the file again and joins it with the data in use (`src/merge.ts`), so another synced device's records and deletions survive. Replace a changed record instead of editing the object.
- Never add a field meant for a full prepaid code. Users store a short label at most.
- The sample pass is kept apart from real activations. A change must not file a real activation under the sample or count the sample in totals.
- A new kind of read or write also goes into the *Where your data goes and what the plugin touches* section of every README.

## Startup and responsiveness

- `onload` stays under 50 ms on a vault with a year of data (CONTRIBUTING.md). Reading many files, rendering and reminder checks wait for `workspace.onLayoutReady` or for first use.
- The once-a-minute refresh is registered with `registerInterval`. Register every timer and event the same way, so unloading cleans them up.
- An input that submits on Enter checks `event.isComposing` first (see the setup form in `src/main.ts`), so Chinese and Japanese input methods can confirm a candidate.

## Interface

- Colours, radii and spacing come from Obsidian's CSS variables. The one exception is the plugin's own ink colour, `--pc-ink`, set for light and dark in `src/styles/plugin.css`; it marks titles, the break-even hole and the timeline, never buttons or selected states, which follow the theme's accent.
- Keep animations off under `prefers-reduced-motion: reduce`.
- Nothing opens a modal or a new tab on startup or after an update. A one-time notice after importing old data, and one when `data.json` cannot be read, are the only startup messages.

## Language

- Every user-facing string goes through `tr(en, zh)` from `src/i18n.ts`: English first, then Chinese. Dates use `dateLocale()`, so a date reads in the same language as the sentence around it.
- The README exists in English, Chinese and Japanese (`README.md`, `README.zh.md`, `README.ja.md`). Change all three together.

## Releases and privacy

- The maintainer releases. Do not change the version in `package.json`, `package-lock.json`, `manifest.json` or `versions.json`, add a version section to `CHANGELOG.md`, create a tag or push. Pushing a tag publishes a release.
- No absolute home paths, real names, credentials or real prepaid codes in code, tests or screenshots.

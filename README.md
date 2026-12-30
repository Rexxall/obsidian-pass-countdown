<p align="right"><a href="README.zh.md">中文</a> · <a href="README.ja.md">日本語</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.png">
  <img src="assets/readme/hero-light.png" width="100%" alt="Pass Countdown: use every day of a multi-use pass. A ticket for a pass with 45 of 52 uses left, with the panel printed on it: no active pass, a Getting tight warning, and the punched ticket card with used, break-even and would-expire holes.">
</picture>

<p align="center">For bundles where each use runs for a fixed number of days and all of them must be started by a set date: prepaid data passes, rail passes, trial periods.</p>

<p align="center"><a href="https://community.obsidian.md/plugins/pass-countdown"><b>Install from Obsidian</b></a> · <a href="https://rexxall.github.io/#pass-countdown">See how it works</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/demo-dark.svg">
  <img src="assets/readme/demo-light.svg" width="100%" alt="Three steps in Pass Countdown: 45 of 52 uses left; the record dialog shows when the pass will end and that 44 will be left; after saving, 44 left and a new 7-day ring.">
</picture>

## Start in three steps

1. Install **Pass Countdown** from *Settings → Community plugins → Browse* and enable it, then click the ticket icon in the left ribbon.
2. The panel asks for the pass: name, uses, days each and the last day to activate, picked on a calendar. Add what you paid to see the cost of each use and when it pays for itself.
3. Right after you activate a pass, click **Record activation** and confirm the start time before saving.

No pass yet? Click **Load a sample** in the panel.

**Needs** Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END --> or later, desktop or mobile. **Costs** nothing: no account, no key, no network.

## Everything else

<details>
<summary><b>Use it from your AI agent</b></summary>

[`skills/pass-countdown/`](skills/pass-countdown/) contains the commands and file formats your agent can use.
Copy the folder into `~/.claude/skills/` for Claude Code or `~/.codex/skills/` for Codex.
Enable **Settings → General → Command line interface** in Obsidian Desktop.

</details>

<details>
<summary><b>Something not working?</b></summary>

Something not working? [Copy a fix-it prompt](docs/troubleshooting.md) for your AI assistant, or use **Report a problem** at the end of the plugin's settings.

</details>

<details>
<summary><b>First run, step by step</b></summary>

1. Install and enable **Pass Countdown** and click the ticket icon in the left ribbon.
2. To look around first, click **Load a sample**. Before you have set up a pass it loads a made-up 20-use pass with a price, so the countdown, ring, pace and ticket card all show; once your pass is set up it adds one sample activation to it. It is never exported or reminded about, and **Remove sample** deletes it.
3. Fill in the pass in the panel (or later in **Settings → Pass Countdown**): name, uses, days each, the last moment to activate on a date-and-time picker and, optionally, the price.
4. Right after you activate a pass, click **Record activation** and confirm the start time before saving.

</details>

<details>
<summary><b>Every feature</b></summary>

<img src="docs/screenshots/record.jpg" width="900" alt="Record dialog: start time, when this pass will end, how many will be left, and an overlap warning">

*Before you save, the dialog shows when the pass will end, how many will be left, and whether it would overlap the running one.*

- **Price and break-even** (optional): enter what the set cost and, if you like, what one use costs without it (currency symbol in settings, ¥ by default). A ticket card punches one hole per use, rings the use where the set pays for itself, strikes through the uses that can no longer start before the deadline, and shows the cost of each use and each day.
- **Activation records.** Some prepaid bundles give a number of uses, each lasting a fixed time, with a last date to activate them, and do not tell you how many you have used. Record each activation and the panel calculates the remaining uses.
- **Overlap warning:** shows when a new pass would run alongside the current one, and the pace you need to use them all before the deadline.
- **Reminds you** inside Obsidian and through calendar alerts (.ics) before a pass ends.
- **Panel:** uses left, time left on the current pass, days to the deadline, and **pace:** the latest moment to start the next pass if you want to use every one back to back. When some will go unused, a warning comes first: how many are left over at your current pace, and what would still use them up or how many can still fit.
- **Status bar:** `47/52 · 3 d 4 h left`.
- **Calendar reminders.** Export an `.ics` file with one event per pass and alerts before it ends (12 h, 1 h and at the end by default) for Apple Calendar, Google Calendar or Outlook.
- **Reminders inside Obsidian,** once when the running pass is about to end and once when the latest start that still fits every pass is near.
- **Countdown view for Bases.** In any base, switch the view to *Countdown*: one card per note with the days left until a date property (a deadline, an exam, a visa renewal), soonest first by default, with the ones that have passed below. Your own base sort is preserved. Pick a start property to see how far along each one is; with no date property picked, it uses the first one that holds dates. With Bases turned off nothing changes.
- **Look** (Settings → Look): countdown numbers in serif, on by default, and a *Journal* look with paper and a serif title.
- **Markdown report** of every activation, **import** from notes with `activated_at` / `expires_at` frontmatter, and **edit** a record if you typed the wrong start time. A date without a time means the start of that day, in local time; notes without an end time can be imported once your pass is set up.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/bases-dark.png">
  <img src="assets/readme/bases-light.png" width="100%" alt="The Countdown view in a base: one card per note with the days left, a progress bar for a rail pass, and a library return that has passed.">
</picture>

<img src="docs/screenshots/note-card.jpg" width="900" alt="A pass card inside a weekly note">

*A `pass-countdown` code block shows the same count inside any note, with the cost per use once a price is set. It updates every minute.*

The plugin started with a Japanese mobile data bundle (52 uses of 7-day unlimited data, to be activated by 24 August 2027), and works for any pass of the same shape: gym visits that expire, ticket books, trial periods.

</details>

<details>
<summary><b>Where your data goes and what the plugin touches</b></summary>

| | |
|---|---|
| Obsidian | 1.10 or later, desktop and mobile (1.8.7–1.9.x use 1.4.1) |
| The plugin | Free, MIT licence |
| Network | None. The plugin makes no network requests and needs no account or key. |

Nowhere. Records live in this plugin's `data.json` in your vault; the report and the `.ics` file are written where you choose. Store a short label if you need one, never the full prepaid code.

- **Reads** its own `data.json`; once, on a first start with no data, the `data.json` of the older tracker it grew out of (`povo-7day-tracker`), if that exists; the frontmatter of notes in the folder you name when you run an import; date and display properties of notes in the current base when you use its Countdown view; and, when you export, the file already at the export path, to see whether it is an earlier export.
- **Writes** its own `data.json`, and, only when you export, the report note and the `.ics` file at the paths in settings (`Pass Countdown/report.md` and `Pass Countdown/reminders.ics` by default). If `data.json` is damaged and stays so, a copy named `data-unreadable-<date>.json` is saved beside it before the next save. Both export paths are inside the vault; a folder in the path that does not exist yet is created first. The **Insert pass card into the current note** command inserts a code block at the cursor or replaces the selection.
- **When a file already exists**, the plugin replaces the entire file without asking if its frontmatter contains the exact line `type: pass-countdown-report`, or if it starts with `BEGIN:VCALENDAR` and has a line starting with `PRODID:-//Pass Countdown//`. Keep personal notes out of files with these markers. Otherwise, the plugin tries *name (2)*, *name (3)* and so on until it finds a free name or a file with a matching marker.
- **Never** makes network requests, uses the clipboard, runs other programs, or reads or writes outside the vault.

</details>

<details>
<summary><b>Install by hand, and an example setup</b></summary>

**From Obsidian:** Settings → Community plugins → Browse, install and enable **Pass Countdown** from the directory. [PKMer automatically syncs the official directory](https://pkmer.cn/Pkmer-Docs/00-%E5%85%B3%E4%BA%8E/pkmer%E7%A4%BE%E5%8C%BAfaq/).

**Manually:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/Rexxall/obsidian-pass-countdown/releases/latest) into `<vault>/.obsidian/plugins/pass-countdown/`, reload Obsidian and enable the plugin.

**Checking a download:** from 1.4.1 on, GitHub Actions builds the release files and signs where they came from. Check one with `gh attestation verify main.js --repo Rexxall/obsidian-pass-countdown`.

**Example: povo2.0 7-day data (52 uses).** In the setup card: 52 uses, 7 days each, activate by 24 August 2027, 23:59 Japan time. Check your own purchase for the exact terms.

</details>

<details>
<summary><b>How it works</b></summary>

- Times are stored in UTC and shown in your local time, so travelling or a different system time zone does not shift a pass.
- **Deadline** means, by default, the last moment a pass can be *activated*. A pass started just before the deadline still runs its full length. If your passes must also *end* by the deadline, switch *The deadline is* in settings: every date then moves one pass length earlier.
- *Latest next start* = deadline − (uses left − 1) × days per pass, or earlier when a pass recorded for later takes some of that time. The warning on top shows when passes would go unused at your pace so far (from the first start, once three are recorded) or cannot all be started in time.

</details>

<details>
<summary><b>Limits</b></summary>

- One pass type per vault.
- Reminders reach your phone through the calendar you import the `.ics` into; re-export after recording new passes.
- In-app reminders only appear while Obsidian is open.
- With a synced vault, records from several devices are joined: the later change to a record wins, and a deleted record stays deleted. Update the plugin on every device; one still on 1.7.2 or earlier drops the deletion marks when it saves. Changes made offline can still be lost if the sync service replaces `data.json` while Obsidian is closed.

</details>

<details>
<summary><b>Development and changelog</b></summary>

```bash
npm install
npm run build
npm test   # end times, pace, overlap, .ics, report escaping, import, editing, reminders, migration
```

`styles.css` is generated: edit `src/styles/plugin.css` and run `npm run styles`. For CI, releases and reporting issues, see [CONTRIBUTING.md](.github/CONTRIBUTING.md).

**1.8.1:** the warning about unused passes comes first, and a data file that cannot be read is never overwritten. Update the plugin on every device.

**1.8.0:** records from synced devices are joined instead of overwriting each other, and notes with a date but no time are read in your local time. Update the plugin on every device.

**1.7.2:** activations imported from notes named `sample-…` are kept, and importing the same old note again adds nothing.

**1.7.1:** the sample pass stays apart from real activations and never becomes your pass; exports never replace a note of yours with the same name.

**1.7.0:** set up a pass in the panel, an optional ticket card for price and break-even, the deadline picker right in the panel, and dates in the language of the text around them.

**1.6.2:** panels, cards and buttons are styled again; 1.6.1 had lost most of its interface styles.

**1.6.1:** *Report a problem* and *Suggest a feature* at the end of settings; they fill in only the plugin, Obsidian and system versions.

**1.6.0:** serif countdown numbers and a *Journal* look.

**1.5.0:** a *Countdown* view for Bases: days left until a date property, one card per note. Needs Obsidian <!-- DOCS-SYNC:START min -->1.10<!-- DOCS-SYNC:END -->. Full history in [CHANGELOG.md](CHANGELOG.md).

</details>

MIT License

---
name: pass-countdown
description: Track a multi-use pass in Obsidian. Use when the user wants to log an activation, check remaining uses, embed a pass card, import activation notes or export reminders.
---

# Pass Countdown

The tracker uses the pass duration, deadline and activation history to calculate uses left and the latest time to start the next pass.

## Before you start

Keep Obsidian Desktop 1.12.7+ running with the target vault open. Use the 1.12.7+ desktop installer for the CLI. Enable **Settings → General → Command line interface** and install and enable **Pass Countdown** in that vault. From the vault directory, run:

```sh
obsidian commands filter=pass-countdown
```

Check the output for the command ID before invoking it. The CLI can report an error with exit status 0. If the app cannot be reached or the ID is missing, resolve that first.

## Commands

| Run                                                | Note or selection      | What happens                                                                                |
| -------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------- |
| `obsidian command id=pass-countdown:open`          | Any                    | Opens or reveals the tracker view.                                                          |
| `obsidian command id=pass-countdown:record`        | Any                    | Opens the activation form. Review the start time, expiry and overlap warning before saving. |
| `obsidian command id=pass-countdown:export-ics`    | Any                    | Writes the calendar file immediately and shows its path in a notice.                        |
| `obsidian command id=pass-countdown:export-report` | Any                    | Writes the Markdown report immediately and opens it in a new leaf.                          |
| `obsidian command id=pass-countdown:import-notes`  | Any                    | Opens a dialog. Enter a vault-relative folder and choose Import to scan it recursively.     |
| `obsidian command id=pass-countdown:insert-card`   | Active Markdown editor | Inserts a code fence at the cursor or replaces the selection immediately.                   |

## Files and formats

**Activation input.** With the user's approval, create a Markdown file such as `Activations/Museum visit.md` and run the folder import after Obsidian has indexed it.

```yaml
---
activated_at: "2030-05-02T09:00:00+09:00"
expires_at: "2030-05-09T09:00:00+09:00"
activation_id: "museum-001"
---
```

Only `activated_at` is required. A date without a time means the start of that day in local time. A missing or invalid expiry uses the configured pass duration; before the pass is set up, such notes are left out and a notice says how many, so set up the pass and import again. A missing ID uses the filename without its extension. Give each activation a stable, unique ID across subfolders. An existing ID is skipped even if the note was edited. The importer ignores the note body.

**Embed.** Open the intended note first, for example `obsidian open path="Dashboard/Pass.md"`, and place the cursor in the editor. You can also write this fence directly into the note:

````markdown
```pass-countdown

```
````

**Bases.** To count down dates on individual notes, enable the core Bases plugin. For notes with a date property such as `deadline: 2030-05-09`, a minimal `.base` view is:

```yaml
views:
  - type: pass-countdown-countdown
    name: Museum dates
    end: note.deadline
```

The optional `start` property supplies a start date for progress. `showPast` controls visibility of past dates.

**Exports.** The default calendar is `Pass Countdown/reminders.ics`. Each real activation produces a `VEVENT` with UTC start and end times and one `VALARM` per configured reminder offset. For the example, look for `UID:pass-countdown-museum-001` and `DTSTART:20300502T000000Z`. Adding the file to a calendar is a separate action. The default report is `Pass Countdown/report.md`. Its frontmatter has `type: pass-countdown-report`, `pass`, `total_uses`, `used`, `remaining`, `deadline` and `updated`, followed by the activation table. Both exports exclude sample records and need the pass to be set up first.

## Safety

Confirm the target before writing notes, importing a folder or recording a use. Each export replaces its own earlier export at the configured path without a prompt. If a note the user wrote already has that name, the export is saved next to it as `name (2)` (or the next free number) instead; read the saved path from the notice or the opened tab. Keep personal notes outside generated reports, leave plugin `data.json` and credentials alone, and never delete a user's note to correct an import.

## Check it worked

After import, check the added count in the notice and the activation time in the tracker. A repeat import of the same ID should add zero. For a report, use the vault-relative path from the tab that opens after export. Read that file with `obsidian read path="<saved path>"` and compare `used`, `remaining` and the matching table row against the tracker, allowing for sample records. For an embed, open the note in Reading view and check the rendered pass card.

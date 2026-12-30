# Changelog

## 1.8.1

- When passes will go unused at your pace, that warning now comes first in the panel.
- A data file that cannot be read is never overwritten: it is copied first, and your data comes back when the file is whole again.
- Joining synced data keeps notes edited on another device, leaves samples out of the count, and reminds again for an activation that was deleted and imported again. Update the plugin on every device.
- *Latest next start* makes room for a pass recorded for later.
- An export leaves a note alone that took its place while it was being saved, and event ids with special characters no longer break the calendar file.
- The panel, note cards and report now say *Activate by* instead of *Last activation*, as the form does.

## 1.8.0

- Imported notes with a date and no time now start at midnight in your local time instead of UTC.
- Calendar alert minutes can be separated with Chinese or Japanese commas.
- The number of passes that still fit before the deadline now accounts for overlapping passes and ones already recorded for later.
- Changing when a pass started lets its "about to end" reminder show again.
- Before your pass is set up, imported activations stay out of the sample, and the calendar export waits for your own pass.
- Notes without an end time are imported only after your pass is set up, so they get the right length.
- An export no longer replaces a note that has an empty property block and mentions the export marker in its text.
- Records from synced devices are now joined instead of overwriting each other: the later change to a record wins, and a deleted record stays deleted. Update the plugin on every device.

## 1.7.2

- **Your own activations are kept apart from the sample.** An activation imported from a note named `sample-…` is no longer treated as the sample and removed, and an old sample you edited no longer counts as a real activation.
- Importing the same old note again adds nothing.
- The pass name has a wider field in settings.
- The READMEs say when an export replaces a whole file: only when that file carries the export's own marker.

## 1.7.1

- Exporting the report or the calendar file never replaces a note of yours with the same name (it is recognised only by the report's own `type` property or the calendar's own PRODID line): the export is saved beside it as *name (2)*.
- Recording an activation while the sample shows removes the sample first, also when your own pass is already set up, so counts and money only include real activations. An activation imported from a note named `sample-…` stays a real one.
- Activations imported from notes before the pass was set up no longer leave the panel stuck: it shows the setup card, and they count once your pass is set. Importing removes the sample first. Removing the sample puts back only the pass it filled in; your look, reminder and export choices stay. Changing any part of the pass in settings while the sample shows removes the sample and starts your own pass from the defaults; changing the currency alone does not count.
- A pass that cannot break even only because too few uses fit before its deadline says that, instead of *Even using all of them costs more*.
- **The sample stays a sample.** Recording an activation before your own pass is set up (with the sample loaded, or from the command palette) now removes the sample and asks for your pass first, so a real activation is never filed under the sample or the default pass. Reminders and the Markdown report wait for your own pass, and changing only how numbers look no longer counts as setting it up.
- Editing a deadline or an activation time that falls in the hour the clock goes back keeps it in the same one of the two hours, also in places where the clock moves by half an hour.
- The price per day no longer changes for passes already started when you change how many days a pass lasts.
- A setup card being filled in is no longer cleared by the panel's once-a-minute refresh.
- A pass of half a day (0.5) stays half a day after Obsidian restarts.
- Prices keep their cents: `$19.99` and `$0.04` instead of `$20` and `$0.0`.
- When the uses that still fit before the deadline cannot reach break-even, the card says it is out of reach instead of counting the uses left to it.
- Countdown view for Bases: a hidden property holding a plain number (an ISBN, a page count) is no longer taken for a date. 1.7.0's note on this was not exact: visible columns are tried first, and when none of them holds a date for at least half the notes, the notes' other properties are tried.
- A pass with many uses is drawn as one strip without first building a list of every use.
- 1.7.0's note on dates was not exact for a Chinese Obsidian: the Markdown report keeps its English labels, with Chinese dates, as before.

## 1.7.0

- **Set up in the panel.** A new install no longer shows the example povo setup as your own pass (with a warning about 38 of 52). The panel asks for the name, uses, days each and the last day to activate, on a date picker in your local time; the price is optional. Data from any earlier version counts as set up, so there is nothing to fill in again; what does look different is listed in the other entries (dates outside a Chinese Obsidian, the *Active* label in History).
- **Price and break-even** (optional, Settings → Price): a ticket card with one hole per use. Used holes are filled, the use where the set pays for itself against a single fare is ringed, and uses that can no longer start before the deadline are struck through, with what they would cost. The note card and the report show the same line: uses to break even, cost per use and per day.
- **Add the deadline from the panel.** A pass started without one used to say *Set a deadline in settings*; the panel now has the date field right there, and the forecast appears as soon as you pick a date.
- **Dates are written in the language of the text around them:** Chinese dates in a Chinese Obsidian, English dates in every other language. This holds in the panel, the note card, Bases cards and the exported Markdown report. In a Japanese or other non-Chinese Obsidian, dates that used to follow that language (*Ends 12月11日*) or the system's format (Bases cards) now read like *Dec 11*. In a Chinese Obsidian the panel and the report are unchanged; Bases cards now use Chinese dates there instead of the system's format.
- *Ends 1 day after activation* for a one-day pass.
- The deadline in settings is a date-and-time picker instead of typing an ISO time with an offset.
- History dates break only at the arrow in a narrow panel, and the *Active* label sits under the dates instead of beside them; the last row clears the status bar.
- Countdown view for Bases: visible columns are still tried first; when none of them holds a date, the view looks for one among the notes' other properties. A base that used to show no dates can now pick one up.

## 1.6.2

- **The plugin looks right again.** 1.6.1 lost most of its interface styles when the feedback links were added, so panels, cards and buttons showed up unstyled. They are back.

## 1.6.1

- Settings end with two links, *Report a problem* and *Suggest a feature*. They open the GitHub issue form with the plugin version, Obsidian version and system filled in; nothing from your vault or settings is sent.
- Modals set their own text colour so dark themes keep them readable.

## 1.6.0

- **Numbers in serif** (Settings → Look, on by default): the big countdown number on the panel, in note cards and in the Countdown view for Bases is set in Didot italic, Georgia italic where Didot is not installed. Everything else keeps its look; turn it off for the previous numbers.
- **Look** (Settings → Look): *Standard* or *Journal*. Journal sets the panel on paper with a serif title, small-caps section labels with two short red strokes and a figure number; buttons and bars keep your theme's accent colour.
- Settings groups: the rows' rounded ends are marked at most once per frame, and the watcher stops when the settings tab closes.

## 1.5.0

- **Countdown view for Bases.** A base can show its notes as countdown cards: days left until a date property, soonest first, passed ones below, and progress when a start property is chosen. Without a date property chosen, the first one that holds dates is used. The view is registered only where Bases exists and is on; when Bases is turned on later, it appears within a few seconds.
- Needs Obsidian 1.10 (was 1.8.7), the first version with Bases views. Older versions keep 1.4.1.
- `CONTRIBUTING.md`: check startup time before a release.

## 1.4.1

- Releases are built by GitHub Actions from the tag, with a build provenance attestation for `main.js`, `manifest.json` and `styles.css` (`gh attestation verify`). The release stops if the tag, `manifest.json`, `package.json`, the lockfile and `versions.json` disagree.
- CI runs lint, tests and the build on Node 20 and 22 for every push and pull request.

## 1.4.0

- **Passes the community directory's review with no findings.** Dates are formatted with Obsidian's `getLanguage()` instead of `moment.locale()`, and the TypeScript library is set to ES2021, so nothing depends on typings the scanner does not install.
- Styles use no `!important`, `all` or `:has()`: buttons and search fields reset Obsidian's look property by property, reduced motion zeroes the kit's timing variables, and on Obsidian before 1.13 the plugin marks the last row of each settings group itself. Nothing looks different.
- `npm run lint` runs the directory's rules twice, once with full types and once without the dev typings, plus stylelint for those three CSS rules; any warning fails it. A lockfile is added so `npm ci` works.

## 1.3.0

- **A sample pass** for a new panel: one made-up pass shows the countdown, ring and pace; it is never exported or reminded about, and is removed in one click.
- The interface language is read with Obsidian's `getLanguage()`; requires Obsidian 1.8.7.
- README in English and Chinese, with a result picture first, a start-here list and what the plugin needs (no network, no account).
- Settings rows, group titles, list chevrons and separators share one left and one right edge; the History title and the sample banner line up with the text inside the cards.
- Toggles are sized through Obsidian's own toggle variables, so the knob sits 2px from every edge when off and on. Pressed, it stretches inside the track (off to the right, on to the left) instead of growing past it; with reduced motion it neither stretches nor slides.

## 1.2.0

- New look in the style of current Apple apps: solid cards and grouped lists for content, a glass header bar and glass dialogs, rounded numbers, a ring for the running pass. It follows your theme, accent colour and light or dark mode, and turns the glass solid when the system asks for reduced transparency. The paper style option is gone.
- README: the deadline is the last moment to *activate* a pass, as the code has always counted it.
- A second deadline mode for passes that must also end by the deadline.
- Data from the single-purpose povo tracker this plugin grew out of (`povo-7day-tracker`) is imported on first start; its Apple Reminders settings are dropped.
- Pass card for notes: a `pass-countdown` code block, plus a command to insert it.
- Edit a recorded activation (start time, label, note).
- One-time reminders inside Obsidian before the running pass ends and before the latest start that still fits every pass.
- Settings in groups (Reminders, Exports, Appearance). On Obsidian 1.13 and later they show up in settings search.
- Import checks that the folder exists; reports and calendar files are written atomically.
- Chinese interface when Obsidian is set to Chinese; English otherwise.
- Edit and delete in the history appear when you point at a row (always shown on touch screens).
- The pass card in notes matches the panel: the big count with a bar, then the running pass and the next start date.

## 1.1.0

- New panel layout: the number left comes first, with one dot per use; the running pass shows how long it has left; one line says when the next one has to start.
- The record dialog shows when the pass will end and how many will be left before you save.
- Optional **Paper & ink style** in settings (paper background, ink lines, serif numbers). Off by default, so the panel follows your theme.
- Styles rewritten from scratch on a small shared style kit.

## 1.0.0

- First public release. Replaces two private single-purpose trackers: any number of uses and days, local-time input, overlap warning, pace, `.ics` reminders, report, and import from notes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	DEFAULT_SETTINGS,
	MS_DAY,
	PassData,
	buildIcs,
	buildMarkdownReport,
	computeStats,
	unusedAtPace,
	createRecord,
	dueReminders,
	editRecord,
	minutesToIcsDuration,
	normalizeData,
	overlappingRecords,
	parseReminderOffsets,
	recordFromFrontmatter,
	computeValue,
	holeStates,
	formatMoney,
	toLocalIso,
	definesPass,
	fromLocalInput,
	isOwnExport,
	isSample,
	withoutSamples,
	numberedPath
} from '../src/core';

const settings = { ...DEFAULT_SETTINGS, totalUses: 4, passDays: 7, deadline: '2026-12-31T23:59:00+09:00' };

function data(records: PassData['records'] = []): PassData {
	return { settings, records, notified: [] };
}

test('pass ends exactly passDays later, independent of the local time zone', () => {
	const start = new Date('2026-05-06T13:58:32Z');
	const record = createRecord(settings, start, ' ab ', '', start, 'id1');
	assert.equal(record.expiresAt, '2026-05-13T13:58:32.000Z');
	assert.equal(record.label, 'ab');
});

test('stats: remaining, active pass and the latest start that still fits every pass', () => {
	const start = new Date('2026-12-01T00:00:00Z');
	const d = data([createRecord(settings, start, '', '', start, 'a')]);
	const stats = computeStats(d, new Date('2026-12-03T00:00:00Z'));
	assert.equal(stats.used, 1);
	assert.equal(stats.remaining, 3);
	assert.equal(stats.active?.id, 'a');
	// Three passes of 7 days must fit before the deadline: the next must start 14 days before it.
	assert.equal(stats.latestNextActivation?.toISOString(), new Date(new Date(settings.deadline).getTime() - 14 * MS_DAY).toISOString());
	assert.equal(stats.fitBeforeDeadline, 3);
});

test('stats: says how many passes still fit once the latest start has passed', () => {
	const big = { ...settings, totalUses: 52, deadline: '2027-08-24T23:59:00+09:00' };
	const stats = computeStats({ settings: big, records: [] }, new Date('2026-10-25T00:00:00+09:00'));
	// 303.99 days left: passes can start on day 0, 7, ..., 301, so 44 of 52 fit.
	assert.equal(stats.fitBeforeDeadline, 44);
	assert.equal(stats.cadenceTone, 'warn');
	assert.ok(stats.latestNextActivation!.getTime() < new Date('2026-10-25T00:00:00+09:00').getTime());
});

test('pace turns to a warning when fewer days are left than one pass per remaining use needs', () => {
	const stats = computeStats(data(), new Date('2026-12-20T00:00:00+09:00'));
	assert.equal(stats.remaining, 4);
	assert.ok(stats.daysPerUse !== null && stats.daysPerUse < 7);
	assert.equal(stats.cadenceTone, 'warn');
	const late = computeStats(data(), new Date('2027-01-05T00:00:00Z'));
	assert.equal(late.cadenceTone, 'danger');
});

test('overlap detection ignores passes that ended before the new one starts', () => {
	const a = createRecord(settings, new Date('2026-10-01T00:00:00Z'), '', '', new Date(), 'a');
	const b = createRecord(settings, new Date('2026-10-10T00:00:00Z'), '', '', new Date(), 'b');
	const start = new Date('2026-10-12T00:00:00Z');
	const hits = overlappingRecords([a, b], start, new Date(start.getTime() + 7 * MS_DAY));
	assert.deepEqual(hits.map(r => r.id), ['b']);
});

test('reminder offsets are cleaned and sorted, with a safe default', () => {
	assert.deepEqual(parseReminderOffsets('60, x, 720,0,60'), [720, 60, 0]);
	assert.deepEqual(parseReminderOffsets(''), [720, 60, 0]);
	assert.equal(minutesToIcsDuration(0), 'PT0S');
	assert.equal(minutesToIcsDuration(720), '-PT12H');
	assert.equal(minutesToIcsDuration(1500), '-P1DT1H');
});

test('ics has one event per pass, alarms before the end, and escapes text', () => {
	const start = new Date('2026-10-01T00:00:00Z');
	const ics = buildIcs({ settings: { ...settings, passName: 'Data, 7 days', reminderOffsets: '60,0' }, records: [createRecord(settings, start, 'x;y', '', start, 'r1')] }, start);
	assert.match(ics, /BEGIN:VEVENT[\s\S]*END:VEVENT/);
	assert.match(ics, /SUMMARY:Data\\, 7 days \(1\/4\)/);
	assert.match(ics, /Label: x\\;y/);
	assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
	assert.match(ics, /TRIGGER;RELATED=END:-PT1H/);
	assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('report escapes table cells', () => {
	const start = new Date('2026-10-01T00:00:00Z');
	const md = buildMarkdownReport(data([createRecord(settings, start, 'a|b', 'line1\nline2', start, 'r')]), start, d => d.toISOString());
	assert.match(md, /a\\\|b/);
	assert.match(md, /line1<br>line2/);
});

test('reads data saved by the older single-purpose tracker', () => {
	const legacy = {
		settings: { totalUses: 52, codeInputDeadline: '2027-08-24T23:59:00+09:00' },
		records: [{ id: 'old', activatedAt: '2026-04-29T10:31:00.000Z', expiresAt: '2026-05-06T10:31:00.000Z', codeFragment: 'll', context: 'trip', note: '' }, { bad: true }]
	};
	const d = normalizeData(legacy);
	assert.equal(d.settings.deadline, '2027-08-24T23:59:00+09:00');
	assert.equal(d.records.length, 1);
	assert.equal(d.records[0].label, 'll');
	assert.equal(d.records[0].note, 'trip');
});

test('imports a record from note frontmatter', () => {
	const r = recordFromFrontmatter({ activation_id: '202605062258', activated_at: '2026-05-06T22:58:32+09:00', expires_at: '2026-05-13T22:58:32+09:00' }, 'fallback', settings);
	assert.equal(r?.id, '202605062258');
	assert.equal(r?.activatedAt, '2026-05-06T13:58:32.000Z');
	assert.equal(recordFromFrontmatter({ title: 'not a pass' }, 'x', settings), null);
	const noEnd = recordFromFrontmatter({ activated_at: '2026-05-06T00:00:00Z' }, 'n', settings);
	assert.equal(noEnd?.expiresAt, '2026-05-13T00:00:00.000Z');
});

test('editing a record moves its start and keeps its own length', () => {
	const start = new Date('2026-10-01T00:00:00Z');
	// Recorded when passes were 3 days long; the setting is 7 days now.
	const old = createRecord({ ...settings, passDays: 3 }, start, 'a', '', start, 'e');
	const moved = editRecord(old, new Date('2026-10-02T06:00:00Z'), ' b ', 'n');
	assert.equal(moved.expiresAt, '2026-10-05T06:00:00.000Z');
	assert.equal(moved.label, 'b');
	assert.equal(moved.id, 'e');
	assert.equal(moved.createdAt, old.createdAt);
});

test('in-app reminders: once each, only within the lead time', () => {
	const s = { ...settings, totalUses: 2, deadline: '2026-12-31T23:59:00Z', reminderLeadHours: 12, inAppReminders: true };
	const start = new Date('2026-10-01T00:00:00Z');
	const d: PassData = { settings: s, records: [createRecord(s, start, '', '', start, 'p')], notified: [] };
	// 7 days later minus 13 h: not yet.
	assert.equal(dueReminders(d, new Date('2026-10-07T11:00:00Z')).length, 0);
	const due = dueReminders(d, new Date('2026-10-07T13:00:00Z'));
	assert.deepEqual(due.map(r => r.kind), ['ending']);
	d.notified.push(due[0].key);
	assert.equal(dueReminders(d, new Date('2026-10-07T20:00:00Z')).length, 0);
	// One pass left: the latest start is the deadline itself.
	const near = dueReminders(d, new Date('2026-12-31T12:00:00Z'));
	assert.deepEqual(near.map(r => r.kind), ['start-by']);
	assert.equal(dueReminders({ ...d, settings: { ...s, inAppReminders: false } }, new Date('2026-12-31T12:00:00Z')).length, 0);
});

test('new settings get defaults and the reminder log is kept', () => {
	const d = normalizeData({ settings: { passName: 'x' }, records: [], notified: ['ending:a', 3] });
	assert.equal(d.settings.inAppReminders, true);
	assert.equal(d.settings.reminderLeadHours, 12);
	assert.deepEqual(d.notified, ['ending:a']);
});

test('the deadline is the last moment to activate: a last pass may start right at it and run past it', () => {
	const s = { ...settings, totalUses: 1, deadline: '2026-12-31T23:59:00Z' };
	const stats = computeStats({ settings: s, records: [], notified: [] }, new Date('2026-12-31T00:00:00Z'));
	assert.equal(stats.latestNextActivation?.toISOString(), '2026-12-31T23:59:00.000Z');
	assert.equal(stats.fitBeforeDeadline, 1);
	assert.equal(stats.cadenceTone, 'good');
	// Two left and less than one pass length before the deadline: only one can still start.
	const two = computeStats({ settings: { ...s, totalUses: 2 }, records: [], notified: [] }, new Date('2026-12-31T00:00:00Z'));
	assert.equal(two.fitBeforeDeadline, 1);
	assert.equal(two.cadenceTone, 'warn');
});

test('"finish" mode: every pass must also end by the deadline, so the last start is one pass earlier', () => {
	const s = { ...settings, totalUses: 1, deadline: '2026-12-31T23:59:00Z', deadlineMode: 'finish' as const };
	const stats = computeStats({ settings: s, records: [], notified: [] }, new Date('2026-12-20T00:00:00Z'));
	assert.equal(stats.latestNextActivation?.toISOString(), '2026-12-24T23:59:00.000Z');
	assert.equal(stats.deadline?.toISOString(), '2026-12-24T23:59:00.000Z');
	// Past that point nothing can be started and still finish in time.
	const late = computeStats({ settings: s, records: [], notified: [] }, new Date('2026-12-26T00:00:00Z'));
	assert.equal(late.fitBeforeDeadline, 0);
	assert.equal(late.cadenceTone, 'danger');
});

test('full data of the older tracker (shape of a real file, values made up) migrates without loss', () => {
	const records = Array.from({ length: 12 }, (_, i) => {
		const start = new Date(Date.UTC(2026, 3, 29 + i * 7, 10, 31));
		return { id: `mov${i}`, activatedAt: start.toISOString(), expiresAt: new Date(start.getTime() + 7 * MS_DAY).toISOString(), codeFragment: i % 2 ? 'xy' : '', context: '', note: i === 3 ? 'exam week' : '', createdAt: start.toISOString(), updatedAt: start.toISOString() };
	});
	const legacy = {
		settings: { totalUses: 52, codeInputDeadline: '2027-08-24T23:59:00+09:00', reportPath: 'Notes/povo report.md', icsPath: 'Notes/povo.ics', reminderOffsets: '720,60', autoSyncAppleReminders: true, appleReminderListName: 'List', appleReminderLeadMinutes: 0 },
		records
	};
	const d = normalizeData(legacy);
	assert.equal(d.records.length, 12);
	assert.deepEqual(d.records.map(r => r.activatedAt), records.map(r => r.activatedAt));
	assert.equal(d.records[3].note, 'exam week');
	assert.equal(d.settings.reportPath, 'Notes/povo report.md');
	assert.equal(d.settings.reminderOffsets, '720,60');
	assert.equal(d.settings.deadlineMode, 'activate');
	assert.ok(!('autoSyncAppleReminders' in d.settings), 'fields of the old tracker are dropped');
	assert.equal(computeStats(d, new Date('2026-07-20T00:00:00Z')).remaining, 40);
});

test('value: per use, per day, break-even use and what would expire', () => {
	const s = { ...DEFAULT_SETTINGS, totalUses: 20, passDays: 7, deadline: '2027-04-30T23:59:00+09:00', pricePaid: 9800, singlePrice: 1200 };
	const start = new Date('2026-11-01T00:00:00Z');
	const records = Array.from({ length: 7 }, (_, i) => createRecord(s, new Date(start.getTime() + i * 7 * MS_DAY), '', '', start, `r${i}`));
	const stats = computeStats({ settings: s, records, notified: [] }, new Date('2026-12-07T00:00:00Z'));
	const value = computeValue(s, stats);
	assert.ok(value);
	assert.equal(value.perUse, 490);
	assert.equal(value.perDay, 70);
	assert.equal(value.leftValue, 13 * 490);
	assert.equal(value.breakEvenAt, 9);
	assert.equal(value.toBreakEven, 2);
	assert.equal(value.neverBreaksEven, false);
	assert.equal(value.saved, 7 * 1200 - 9800);
	assert.equal(value.expiring, 0);
});

test('value: exact break-even, never breaking even, and nothing without a price', () => {
	const base = { ...DEFAULT_SETTINGS, totalUses: 11, passDays: 1, deadline: '' };
	const stats = computeStats({ settings: base, records: [], notified: [] }, new Date('2026-12-07T00:00:00Z'));
	assert.equal(computeValue(base, stats), null);
	// A book of 11 rides for 1000 against a 100 fare pays off at the 10th ride (the Bunkyo bus example).
	assert.equal(computeValue({ ...base, pricePaid: 1000, singlePrice: 100 }, stats)?.breakEvenAt, 10);
	const never = computeValue({ ...base, pricePaid: 5000, singlePrice: 100 }, stats);
	assert.equal(never?.neverBreaksEven, true);
	assert.equal(computeValue({ ...base, pricePaid: 1000 }, stats)?.breakEvenAt, null);
});

test('value: uses that cannot start before the deadline are counted as expiring, last holes first', () => {
	const s = { ...DEFAULT_SETTINGS, totalUses: 6, passDays: 7, deadline: '2026-12-20T00:00:00Z', pricePaid: 600 };
	const stats = computeStats({ settings: s, records: [], notified: [] }, new Date('2026-12-01T00:00:00Z'));
	// 19 days left: starts on day 0, 7 and 14 fit, so 3 of 6 would expire.
	assert.equal(stats.fitBeforeDeadline, 3);
	const value = computeValue(s, stats);
	assert.equal(value?.expiring, 3);
	assert.equal(value?.expiringValue, 300);
	assert.deepEqual(holeStates(stats, value), ['left', 'left', 'left', 'expiring', 'expiring', 'expiring']);
});

test('money and local ISO formatting', () => {
	assert.equal(formatMoney(9800, '¥', 'en'), '¥9,800');
	assert.equal(formatMoney(2.5, '$', 'en'), '$2.50');
	assert.equal(formatMoney(-1400, '¥', 'en'), '−¥1,400');
	const local = new Date(2027, 3, 30, 23, 59);
	const iso = toLocalIso(local);
	assert.match(iso, /^2027-04-30T23:59:00[+-]\d{2}:\d{2}$/);
	assert.equal(new Date(iso).getTime(), local.getTime());
});

test('a fresh install starts unconfigured; saved data from older versions counts as set up', () => {
	assert.equal(normalizeData(null).settings.configured, false);
	assert.equal(normalizeData({ settings: { totalUses: 20 }, records: [] }).settings.configured, true);
	assert.equal(normalizeData({ records: [] }).settings.configured, true);
	const old = normalizeData({ settings: { ...DEFAULT_SETTINGS, look: 'journal' } });
	assert.equal(old.settings.pricePaid, 0);
	assert.equal(old.settings.currency, '¥');
	assert.equal(old.settings.look, 'journal');
});

test('report lists the price lines only when a price is entered', () => {
	const s = { ...DEFAULT_SETTINGS, totalUses: 10, passDays: 1, deadline: '', pricePaid: 1000, singlePrice: 100 };
	const report = buildMarkdownReport({ settings: s, records: [], notified: [] }, new Date('2026-12-07T00:00:00Z'), d => d.toISOString());
	assert.match(report, /- Paid ¥1,000: ¥100 a use, ¥100 a day, ¥1,000 still to use\./);
	assert.match(report, /- Breaks even at use 10 \(10 more\)\./);
	const plain = buildMarkdownReport({ settings: { ...s, pricePaid: 0 }, records: [], notified: [] }, new Date('2026-12-07T00:00:00Z'), d => d.toISOString());
	assert.doesNotMatch(plain, /Paid/);
});

test('a pass without a deadline asks for it in the panel, not in settings', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.doesNotMatch(main, /Set a deadline in settings/);
	const callout = main.slice(main.indexOf('private paceCallout'), main.indexOf('private paceCallout') + 1600);
	assert.match(callout, /type: 'datetime-local'/);
	assert.match(callout, /applySetting\(this\.plugin\.data\.settings, 'deadline', toLocalIso\(parsed\)\)/);
});

test('every date follows the language of the text around it, in the panel and in Bases', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	const bases = readFileSync('src/basesView.ts', 'utf8');
	assert.doesNotMatch(main, /toLocale(Date)?String\(getLanguage\(\)/);
	assert.doesNotMatch(bases, /toLocaleString\(undefined/);
	assert.match(readFileSync('src/i18n.ts', 'utf8'), /return isZh\(\) \? getLanguage\(\) : 'en';/);
});

test('the pace so far tells how many passes go unused', () => {
	const at = (day: number) => new Date(Date.parse('2026-10-01T00:00:00Z') + day * MS_DAY);
	const base = { ...DEFAULT_SETTINGS, totalUses: 10, passDays: 1, deadline: at(60).toISOString() };
	const unused = (days: number[], now: number, settings = base) => {
		const data = normalizeData({ settings, records: days.map(day => createRecord(settings, at(day), '', '', at(day), `r${day}`)) });
		return unusedAtPace(data.records, computeStats(data, at(now)), at(now));
	};
	// Three in 30 days is one every 10: four more starts fit in the 30 days left, so 3 of 7 stay.
	assert.equal(unused([0, 10, 20], 30), 3);
	assert.equal(unused([0, 5, 10], 15), 0);
	// The time since the last pass counts: the same three, noticed later, leave more over.
	assert.equal(unused([0, 5, 10], 45), 5);
	// Back to back so far: never more than fit, and a running pass counts to its end.
	const week = { ...base, passDays: 7, deadline: at(35).toISOString() };
	assert.equal(unused([0, 7, 14], 16, week), 4);
	// Too little to go by, or nothing ahead to go to.
	assert.equal(unused([0, 10], 30), null);
	assert.equal(unused([0, 10, 20], 61), null);
	assert.equal(unused([0, 10, 20], 30, { ...base, deadline: '' }), null);
	assert.equal(unused([0, 10, 20], 30, { ...base, totalUses: 3 }), null);
});

test('one day is "1 day"', () => {
	assert.match(readFileSync('src/main.ts', 'utf8'), /settings\.passDays === 1 \? 'day' : 'days'/);
});

// 2026-12-11 review
test('nothing real is recorded against the sample pass; reminders and the report wait for your own pass', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /id: 'record', name: tr\('Record an activation', '记录一次激活'\), callback: \(\) => this\.openRecord\(\)/, 'the command goes through openRecord');
	assert.doesNotMatch(main, /recordBtn\.onclick = \(\) => new RecordModal\(this\.app, this\.plugin\)\.open\(\);/);
	assert.match(main, /openRecord\(\)/);
	const check = main.slice(main.indexOf('async checkReminders'), main.indexOf('async checkReminders') + 300);
	assert.match(check, /if \(!this\.hasOwnPass\(\)\) return;/);
	const report = main.slice(main.indexOf('async exportReport'), main.indexOf('async exportReport') + 400);
	assert.match(report, /if \(!this\.hasOwnPass\(\)\)/);
});

test('only settings that describe the pass count as setting it up, not the look of the numbers', () => {
	assert.equal(definesPass('passName'), true);
	assert.equal(definesPass('totalUses'), true);
	assert.equal(definesPass('serifNumbers'), false);
	assert.equal(definesPass('look'), false);
	const main = readFileSync('src/main.ts', 'utf8');
	assert.doesNotMatch(main, /applySetting\(s, key, value\); s\.configured = true;/);
	assert.doesNotMatch(main, /\n\t\tthis\.plugin\.data\.settings\.configured = true;\n/);
});

test('editing a deadline in a repeated hour keeps it in the same hour it was in', () => {
	const tz = process.env.TZ;
	process.env.TZ = 'America/New_York';
	try {
		const previous = new Date('2026-11-01T01:30:00-05:00'); // the second 01:30 that night (EST)
		const edited = fromLocalInput('2026-11-01T01:31', previous);
		assert.equal(edited?.toISOString(), new Date('2026-11-01T01:31:00-05:00').toISOString());
		// An ordinary edit reads the wall time as it is.
		assert.equal(fromLocalInput('2026-12-01T09:00', previous)?.toISOString(), new Date('2026-12-01T09:00:00-05:00').toISOString());
		assert.equal(fromLocalInput('', previous), null);
	} finally {
		if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
	}
});

test('the minute refresh leaves a setup card being filled in alone', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /if \(this\.plugin\.needsSetup\(\) && this\.setupInProgress\(\)\) return;/);
});

test('a half-day pass stays half a day after a restart', () => {
	const loaded = normalizeData({ settings: { ...DEFAULT_SETTINGS, passDays: 0.5 }, records: [] });
	assert.equal(loaded.settings.passDays, 0.5);
	assert.equal(normalizeData({ settings: { ...DEFAULT_SETTINGS, passDays: 0 }, records: [] }).settings.passDays, DEFAULT_SETTINGS.passDays);
	assert.equal(normalizeData({ settings: { ...DEFAULT_SETTINGS, passDays: -2 }, records: [] }).settings.passDays, DEFAULT_SETTINGS.passDays);
});

test('money keeps its cents: $19.99 is not $20, $0.04 is not $0.0', () => {
	assert.equal(formatMoney(19.99, '$', 'en'), '$19.99');
	assert.equal(formatMoney(0.04, '$', 'en'), '$0.04');
	assert.equal(formatMoney(9800, '¥', 'en'), '¥9,800');
	assert.equal(formatMoney(2.5, '$', 'en'), '$2.50');
});

test('a pass with many uses is drawn as a strip without listing every hole', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /if \(stats\.total <= 64\) \{\n\t\tconst states = holeStates\(stats, value\);/);
});

test('break-even that cannot be reached before the deadline is said to be out of reach', () => {
	const s = { ...DEFAULT_SETTINGS, totalUses: 10, passDays: 7, pricePaid: 900, singlePrice: 100 };
	const v = computeValue(s, { total: 10, used: 0, remaining: 10, fitBeforeDeadline: 1 } as never);
	assert.equal(v?.neverBreaksEven, true);
	const ok = computeValue(s, { total: 10, used: 0, remaining: 10, fitBeforeDeadline: 10 } as never);
	assert.equal(ok?.neverBreaksEven, false);
	assert.equal(ok?.toBreakEven, 9);
});

test('activations imported before setup wait for your pass; the sample never mixes with them or becomes your pass', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /hasOwnPass\(\): boolean \{\n\t\treturn this\.data\.settings\.configured;/);
	assert.match(main, /return !this\.data\.settings\.configured && !this\.data\.records\.some\(isSample\);/, 'imported records alone still show the setup card');
	const imp = main.slice(main.indexOf('async importFromFolder'), main.indexOf('async importFromFolder') + 500);
	assert.match(imp, /if \(this\.data\.records\.some\(isSample\)\) await this\.removeSamples\(false\);/);
	assert.match(main, /if \(definesPass\(key\)\) this\.plugin\.startOwnPass\(\);\n\t\tapplySetting/);
	const own = main.slice(main.indexOf('startOwnPass(): boolean'), main.indexOf('startOwnPass(): boolean') + 700);
	assert.match(own, /records\.filter\(record => !isSample\(record\)\)/);
	assert.match(own, /DEFAULT_SETTINGS/);
	assert.doesNotMatch(main, /Object\.assign\(this\.data\.settings, \{ \.\.\.DEFAULT_SETTINGS, configured: false \}\)/);
	assert.equal(definesPass('currency'), false);
	assert.equal(definesPass('pricePaid'), true);
	assert.equal(definesPass('deadlineMode'), true);
});

test('changing the pass length later does not reprice passes already started', () => {
	const s = { ...DEFAULT_SETTINGS, totalUses: 2, passDays: 1, pricePaid: 80 };
	const start = new Date('2026-12-01T00:00:00Z');
	const started = [{ id: 'a', activatedAt: start.toISOString(), expiresAt: new Date(start.getTime() + 7 * MS_DAY).toISOString(), label: '', note: '', createdAt: start.toISOString() }];
	const v = computeValue(s, { total: 2, used: 1, remaining: 1, fitBeforeDeadline: 1 } as never, started);
	assert.equal(v?.perDay, 10); // 80 over 7 + 1 days, not 80 over 2
	assert.equal(computeValue(s, { total: 2, used: 0, remaining: 2, fitBeforeDeadline: 2 } as never)?.perDay, 40);
});

test('editing a deadline in the repeated hour stays in that hour by more than half an hour, and with half-hour shifts', () => {
	const tz = process.env.TZ;
	try {
		process.env.TZ = 'America/New_York';
		assert.equal(fromLocalInput('2026-11-01T01:50', new Date('2026-11-01T01:10:00-05:00'))?.toISOString(), new Date('2026-11-01T01:50:00-05:00').toISOString());
		assert.equal(fromLocalInput('2026-11-01T01:10', new Date('2026-11-01T01:50:00-04:00'))?.toISOString(), new Date('2026-11-01T01:10:00-04:00').toISOString());
		process.env.TZ = 'Australia/Lord_Howe';
		assert.equal(fromLocalInput('2026-04-05T01:41', new Date('2026-04-05T01:40:00+10:30'))?.toISOString(), new Date('2026-04-05T01:41:00+10:30').toISOString());
		assert.equal(fromLocalInput('2026-04-05T01:41', new Date('2026-04-05T01:40:00+11:00'))?.toISOString(), new Date('2026-04-05T01:41:00+11:00').toISOString());
	} finally {
		if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
	}
	assert.match(readFileSync('src/main.ts', 'utf8'), /const parsed = fromLocalInput\(value, when\);/, 'the record dialog reads its time the same way');
});

test('a pass that cannot break even before its deadline says so, not that it never could', () => {
	const settings = { ...DEFAULT_SETTINGS, totalUses: 20, pricePaid: 10000, singlePrice: 1000 };
	const v = computeValue(settings, { total: 20, used: 2, remaining: 18, fitBeforeDeadline: 3 } as never);
	assert.equal(v.neverBreaksEven, true);
	assert.equal(v.shortOfDeadline, true);
	const w = computeValue({ ...settings, pricePaid: 30000 }, { total: 20, used: 2, remaining: 18, fitBeforeDeadline: null } as never);
	assert.equal(w.shortOfDeadline, false);
});

test('an export never replaces a note of yours with the same name', () => {
	const report = buildMarkdownReport(data(), new Date('2026-12-11T00:00:00Z'), d => d.toISOString());
	assert.equal(isOwnExport(report), true);
	assert.equal(isOwnExport(buildIcs(data(), new Date('2026-12-11T00:00:00Z'))), true);
	assert.equal(isOwnExport('# My pass notes\nkeep this'), false);
	assert.equal(numberedPath('Pass/Report.md', 2), 'Pass/Report (2).md');
	assert.equal(numberedPath('pass.ics', 3), 'pass (3).ics');
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /if \(!isOwnExport\(await this\.app\.vault\.read\(file\)\)\) continue;/);
});

test('legacy sample- imports survive reload and sample removal', () => {
	const start = new Date('2026-12-01T00:00:00Z');
	// Older folder imports kept the basename or activation_id verbatim.
	const imported = createRecord(settings, start, '', '', start, 'sample-01');
	const timestampId = { ...imported, id: `sample-${start.getTime()}` };
	const ambiguous = { ...timestampId, label: 'Sample', note: 'Sample record, remove it any time' };
	// Editing an import changes the start, never createdAt.
	const edited = editRecord(ambiguous, new Date('2026-12-03T00:00:00Z'), 'Sample', 'My trip');
	const unrelatedId = { ...timestampId, id: `sample-${start.getTime() - 2 * MS_DAY}` };
	const sameInstant = { ...unrelatedId, activatedAt: '2026-12-01T09:00:00+09:00' };
	for (const record of [imported, timestampId, ambiguous, edited, unrelatedId, sameInstant]) {
		const loaded = normalizeData(data([record]));
		assert.equal(loaded.records.some(isSample), false, record.id);
		assert.deepEqual(withoutSamples(loaded).records, [record]);
	}
});

test('legacy samples allow a 3 ms delay but less than one minute', () => {
	const start = new Date('2026-12-01T00:00:00Z');
	for (const days of [2, 9, 16, 23, 30, 37, 44]) {
		const note = days === 2 ? '示例记录，随时可删' : '';
		for (const [lag, expected] of [[3, true], [59_999, true], [60_000, false], [-1, false]] as const) {
			const created = new Date(start.getTime() + days * MS_DAY + lag);
			const record = createRecord(settings, start, '示例', note, created, `sample-${start.getTime()}`);
			assert.equal(isSample(record), expected, `${days} days, lag ${lag} ms`);
			const moved = editRecord(record, new Date(+start + MS_DAY), 'Edited', 'My trip');
			const loaded = normalizeData(data([moved]));
			assert.deepEqual(loaded.records[0], expected ? { ...moved, sample: true } : moved);
		}
	}
});

test('sample cleanup keeps real records beside generated samples after reload', () => {
	const start = new Date('2026-12-01T00:00:00Z');
	const real = createRecord(settings, start, '', '', start, 'sample-01');
	const demo = createRecord(settings, start, '示例', '示例记录，随时可删', new Date('2026-12-03T00:00:00Z'), `sample-${start.getTime()}`);
	const earlier = new Date(start.getTime() - 7 * MS_DAY);
	const history = createRecord(settings, earlier, 'Sample', '', new Date(demo.createdAt), `sample-${earlier.getTime()}`);
	const marked = { ...demo, sample: true as const, id: 'sample-123', label: 'Edited' };
	const loaded = normalizeData(data([real, demo, history, marked]));
	assert.deepEqual(loaded.records[3], marked);
	assert.deepEqual(loaded.records.filter(record => !isSample(record)), [real]);
});

test('final review: the sample goes before a real activation; exports are recognised by their own markers only; a note named sample- stays real', () => {
	const main = readFileSync('src/main.ts', 'utf8');
	assert.match(main, /if \(this\.data\.records\.some\(isSample\)\) await this\.removeSamples\(false\);\n\t\t\t\tnew RecordModal/);
	assert.equal(isOwnExport('---\ntitle: My notes\n---\n\ntype: pass-countdown-report\n'), false, 'the type in the text, not the properties');
	assert.equal(isOwnExport('# notes\nPRODID:-//Pass Countdown//Obsidian//EN\n'), false, 'a note quoting a calendar line');
	const r = recordFromFrontmatter({ activated_at: '2026-12-01T10:00:00+09:00' }, 'sample-01', settings);
	assert.equal(r?.id, 'note-sample-01');
});

test('a date alone in a note is that day in local time', () => {
	const tz = process.env.TZ;
	try {
		for (const zone of ['Asia/Tokyo', 'America/New_York', 'UTC']) {
			process.env.TZ = zone;
			const r = recordFromFrontmatter({ activated_at: '2026-12-01', expires_at: ' 2026-12-04 ' }, 'n', settings);
			assert.equal(r?.activatedAt, new Date(2026, 11, 1).toISOString(), zone);
			assert.equal(r?.expiresAt, new Date(2026, 11, 4).toISOString(), zone);
			assert.equal(recordFromFrontmatter({ activated_at: '2026-12-01T10:00:00+09:00' }, 'n', settings)?.activatedAt, '2026-12-01T01:00:00.000Z');
			assert.equal(recordFromFrontmatter({ activated_at: '2026-02-31' }, 'n', settings), null);
		}
	} finally {
		if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
	}
});

test('reminder minutes accept Chinese and Japanese commas', () => {
	for (const text of ['720，60，0', '720、60、0', '720, 60，0']) assert.deepEqual(parseReminderOffsets(text), [720, 60, 0]);
});

test('with overlapping passes the next one starts after the last of them ends', () => {
	const s = { ...settings, deadline: '2026-12-20T00:00:00Z' };
	const now = new Date('2026-12-10T00:00:00Z');
	const at = (iso: string, id: string) => createRecord(s, new Date(iso), '', '', now, id);
	const records = [at('2026-12-04T00:00:00Z', 'a'), at('2026-12-09T12:00:00Z', 'b')];
	const stats = computeStats({ settings: s, records, notified: [] }, now);
	assert.equal(stats.active?.id, 'a');
	assert.equal(stats.fitBeforeDeadline, 1);
	// A pass already recorded to follow straight on counts as well; one after a gap leaves only the whole passes that fit in the gap.
	assert.equal(computeStats({ settings: s, records: [records[0], at('2026-12-11T00:00:00Z', 'b')], notified: [] }, now).fitBeforeDeadline, 1);
	assert.equal(computeStats({ settings: s, records: [records[0], at('2026-12-19T00:00:00Z', 'b')], notified: [] }, now).fitBeforeDeadline, 1);
	assert.equal(computeStats({ settings: { ...s, passDays: 1 }, records: [records[0], at('2026-12-14T00:00:00Z', 'b')], notified: [] }, now).fitBeforeDeadline, 2);
	assert.equal(computeStats({ settings: { ...s, totalUses: 20, passDays: 1 }, records: [records[0], at('2026-12-13T00:00:00Z', 'b')], notified: [] }, now).fitBeforeDeadline, 3);
});

test('no start-by reminder while an overlapping pass runs past that moment', () => {
	const s = { ...settings, totalUses: 3, deadline: '2026-12-10T10:00:00Z' };
	const now = new Date('2026-12-10T00:00:00Z');
	const records = [createRecord(s, new Date('2026-12-03T05:00:00Z'), '', '', now, 'a'), createRecord(s, new Date('2026-12-03T09:59:00Z'), '', '', now, 'b')];
	const due = dueReminders({ settings: s, records, notified: [] }, now);
	assert.deepEqual(due.map(d => d.kind), ['ending', 'start-by']);
	records[1] = createRecord({ ...s, passDays: 8 }, new Date('2026-12-03T09:59:00Z'), '', '', now, 'b');
	assert.deepEqual(dueReminders({ settings: s, records, notified: [] }, now).map(d => d.kind), ['ending']);
});

test('an empty property block does not make the text below it an export marker', () => {
	assert.equal(isOwnExport('---\n---\nMy text\ntype: pass-countdown-report\n---\nPrivate'), false);
	assert.equal(isOwnExport('---\r\n---\r\ntype: pass-countdown-report\r\n---\r\n'), false);
	assert.equal(isOwnExport('---\ntitle: x\n--- \ntype: pass-countdown-report\n---\n'), false);
	assert.equal(isOwnExport('---\n...\ntype: pass-countdown-report\n---\nPrivate'), false, 'YAML may also end with three dots');
	assert.equal(isOwnExport('---\r\ntype: pass-countdown-report\r\n---\r\nReport'), true);
});

test('the latest next start makes room for a pass recorded for later', () => {
	const now = new Date('2026-12-01T00:00:00Z');
	const s = { ...settings, totalUses: 3, deadline: '2026-12-31T00:00:00Z' };
	const at = (day: string, id: string) => createRecord(s, new Date(`2026-12-${day}T00:00:00Z`), '', '', now, id);
	const latest = (records: PassData['records'], uses: number) => {
		const stats = computeStats({ ...data(records), settings: { ...s, totalUses: uses } }, now);
		assert.equal(stats.fitBeforeDeadline, stats.remaining);
		return stats.latestNextActivation!.toISOString().slice(8, 10);
	};
	assert.equal(latest([], 2), '24');
	// One at the deadline, one that must have ended when the recorded pass starts on the 21st.
	assert.equal(latest([at('21', 'a')], 3), '14');
	// Recorded passes end to end, and one that covers the deadline itself.
	assert.equal(latest([at('14', 'a'), at('21', 'b')], 4), '07');
	assert.equal(latest([at('28', 'a')], 2), '21');
	// Already used ones do not matter.
	assert.equal(latest([{ ...at('01', 'a'), activatedAt: '2026-11-01T00:00:00.000Z', expiresAt: '2026-11-08T00:00:00.000Z' }], 3), '24');
});

test('a calendar event id with special characters stays one valid line', () => {
	const now = new Date('2026-12-01T00:00:00Z');
	const ics = buildIcs(data([createRecord(settings, now, '', '', now, 'Kyoto, day 1;a\nX-BAD:1')]), now);
	assert.match(ics, /\r\nUID:pass-countdown-Kyoto\\, day 1\\;a\\nX-BAD:1\r\n/);
	assert.match(buildIcs(data([createRecord(settings, now, '', '', now, 'abc-1')]), now), /\r\nUID:pass-countdown-abc-1\r\n/);
});

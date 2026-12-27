export const MS_MINUTE = 60 * 1000;
export const MS_DAY = 24 * 60 * MS_MINUTE;

export interface PassSettings {
	passName: string;
	totalUses: number;
	passDays: number;
	deadline: string; // ISO 8601 with offset, e.g. 2027-08-24T23:59:00+09:00
	/** "activate": the deadline is the last moment to start a pass. "finish": every pass must also end by it. */
	deadlineMode: DeadlineMode;
	reminderOffsets: string; // minutes before expiry, comma separated
	icsPath: string;
	reportPath: string;
	inAppReminders: boolean;
	reminderLeadHours: number;
	/** The big countdown numbers in Didot italic, Georgia italic where Didot is missing. */
	serifNumbers: boolean;
	/** Look of the panels: the standard one, or the journal look (paper, serif title, figure number). */
	look: Look;
	/** What the whole set cost; 0 when not entered. Shown as per-use and per-day cost, value left and value that would expire. */
	pricePaid: number;
	/** What one use would cost without the pass (a single fare, a drop-in visit); 0 when not entered. Gives the break-even use. */
	singlePrice: number;
	/** Symbol shown before amounts, such as ¥ or $. */
	currency: string;
	/** False only on a fresh install until the pass is set up, so the author's example setup is never shown as the user's own. */
	configured: boolean;
}

export type Look = 'standard' | 'journal';

export type DeadlineMode = 'activate' | 'finish';

/** Older folder imports could also carry this prefix. */
export const SAMPLE_PREFIX = 'sample-';

export function isSample(record: PassRecord): boolean {
	if (!record.id.startsWith(SAMPLE_PREFIX)) return false;
	if (record.sample === true) return true;

	// Edits kept the original start in the id and left createdAt alone. Imports used the start as createdAt.
	const stamp = record.id.slice(SAMPLE_PREFIX.length);
	if (!/^[1-9]\d{12}$/.test(stamp)) return false;
	const created = Date.parse(record.createdAt);
	const start = Date.parse(record.activatedAt);
	if (created === start) return false;
	// The old generator read the clock again for createdAt after computing the start.
	const elapsed = created - Number(stamp);
	const age = Math.floor(elapsed / MS_DAY);
	const lag = elapsed - age * MS_DAY;
	if (lag < 0 || lag >= MS_MINUTE) return false;
	if (age === 2) return true;
	// The six earlier uses started at weekly intervals and lasted seven days.
	return [9, 16, 23, 30, 37, 44].includes(age) && Date.parse(record.expiresAt) - start === 7 * MS_DAY;
}

/** The data without sample records, for exports and reminders. */
export function withoutSamples(data: PassData): PassData {
	return { ...data, records: data.records.filter(record => !isSample(record)) };
}

export interface PassRecord {
	id: string;
	sample?: true;
	activatedAt: string; // ISO
	expiresAt: string; // ISO
	label: string; // short tag, e.g. last characters of a code; never the full code
	note: string;
	createdAt: string;
	/** Last change, so that two synced devices keep the later one; missing in records saved by 1.7.2 and earlier. */
	updatedAt?: string;
}

export interface PassData {
	settings: PassSettings;
	records: PassRecord[];
	/** Keys of in-app reminders already shown, so each one appears once. */
	notified: string[];
	/** Record id to the time it was deleted, so a synced device that still has the record does not bring it back. */
	deleted: Record<string, string>;
}

export const DEFAULT_SETTINGS: PassSettings = {
	passName: 'povo2.0 7-day unlimited data',
	totalUses: 52,
	passDays: 7,
	deadline: '2027-08-24T23:59:00+09:00',
	deadlineMode: 'activate',
	reminderOffsets: '720,60,0',
	icsPath: 'Pass Countdown/reminders.ics',
	reportPath: 'Pass Countdown/report.md',
	inAppReminders: true,
	reminderLeadHours: 12,
	serifNumbers: true,
	look: 'standard',
	pricePaid: 0,
	singlePrice: 0,
	currency: '¥',
	configured: true
};

export type Tone = 'normal' | 'good' | 'warn' | 'danger';

export interface PassStats {
	total: number;
	used: number;
	remaining: number;
	active: PassRecord | null;
	activeEndsAt: Date | null;
	/** Last moment a pass can start: the deadline itself, or one pass length before it in "finish" mode. */
	deadline: Date | null;
	daysToDeadline: number | null;
	daysPerUse: number | null;
	latestNextActivation: Date | null;
	/** How many of the remaining passes can still start before the deadline, back to back. */
	fitBeforeDeadline: number | null;
	cadenceTone: Tone;
}

export function parseDate(value: string | undefined | null): Date | null {
	if (!value) return null;
	const date = new Date(value);
	return Number.isFinite(date.getTime()) ? date : null;
}

/** A date alone ("2026-12-01") is that day in local time; read by new Date() it would start at midnight UTC. */
export function parseLocalDay(value: string): Date | null {
	const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
	if (!day) return null;
	const date = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
	return date.getMonth() === Number(day[2]) - 1 && date.getDate() === Number(day[3]) ? date : null;
}

export function addDays(date: Date, days: number): Date {
	return new Date(date.getTime() + days * MS_DAY);
}

export function sortRecords(records: PassRecord[], direction: 'asc' | 'desc' = 'asc'): PassRecord[] {
	const sorted = [...records].sort((a, b) => (parseDate(a.activatedAt)?.getTime() ?? 0) - (parseDate(b.activatedAt)?.getTime() ?? 0));
	return direction === 'desc' ? sorted.reverse() : sorted;
}

/** Records whose window covers `at`. */
export function activeRecords(records: PassRecord[], at: Date): PassRecord[] {
	return records.filter(record => {
		const start = parseDate(record.activatedAt);
		const end = parseDate(record.expiresAt);
		return !!start && !!end && start <= at && end > at;
	});
}

/** When the passes running at `now`, and any that follow without a gap, have all ended; `now` when none is running. */
function coveredUntil(records: PassRecord[], now: Date): number {
	let until = now.getTime();
	for (const record of sortRecords(records)) {
		const start = parseDate(record.activatedAt)?.getTime();
		const end = parseDate(record.expiresAt)?.getTime();
		if (start !== undefined && end !== undefined && start <= until && end > until) until = end;
	}
	return until;
}

/** How many whole passes of `length` can start by the deadline without overlapping a recorded one. */
function passesThatFit(records: PassRecord[], now: Date, deadline: Date, length: number): number {
	let free = now.getTime();
	let count = 0;
	const startsBy = (limit: number) => limit < free ? 0 : Math.floor((limit - free) / length) + 1;
	for (const record of sortRecords(records)) {
		const start = parseDate(record.activatedAt)?.getTime();
		const end = parseDate(record.expiresAt)?.getTime();
		if (start === undefined || end === undefined || end <= free) continue;
		// Before a pass recorded for later, a new one must also have ended by its start.
		if (start > free) count += startsBy(Math.min(start - length, deadline.getTime()));
		free = end;
	}
	return count + startsBy(deadline.getTime());
}

/** The latest start for the next of `count` passes that all begin by the deadline, one after another, around those recorded for later. */
function latestStart(records: PassRecord[], now: Date, deadline: Date, length: number, count: number): Date {
	const windows = records
		.map(record => ({ start: parseDate(record.activatedAt)?.getTime() ?? NaN, end: parseDate(record.expiresAt)?.getTime() ?? NaN }))
		.filter(({ start, end }) => end > start && end > now.getTime());
	// Counting back from the deadline, passes lie end to end until one would touch a recorded pass; then they go before it.
	let last = deadline.getTime();
	let left = count - 1;
	for (;;) {
		let clear = left + 1;
		let before = last;
		for (const { start, end } of windows) {
			const n = last < end ? 0 : Math.floor((last - end) / length) + 1;
			if (last - n * length + length > start && (n < clear || (n === clear && start - length < before))) {
				clear = n;
				before = start - length;
			}
		}
		if (clear > left) return new Date(last - left * length);
		left -= clear;
		last = before;
	}
}

/** Records whose window overlaps [start, end). */
export function overlappingRecords(records: PassRecord[], start: Date, end: Date, ignoreId?: string): PassRecord[] {
	return records.filter(record => {
		if (record.id === ignoreId) return false;
		const s = parseDate(record.activatedAt);
		const e = parseDate(record.expiresAt);
		return !!s && !!e && s < end && e > start;
	});
}

/**
 * How many of the remaining passes go unused if new ones keep starting as often as so far; null without a deadline
 * ahead or with too few passes recorded to know a pace. Never better than one straight after another.
 */
export function unusedAtPace(records: PassRecord[], stats: PassStats, now: Date): number | null {
	const { deadline, remaining, fitBeforeDeadline } = stats;
	if (!deadline || deadline <= now || remaining === 0 || fitBeforeDeadline === null || records.length < 3) return null;
	const starts = records.map(record => parseDate(record.activatedAt)?.getTime()).filter(time => time !== undefined);
	const ends = records.map(record => parseDate(record.expiresAt)?.getTime()).filter(time => time !== undefined);
	// A running pass has used its time up to its end; the time since the last one ended counts as not used.
	const from = Math.max(now.getTime(), ...ends);
	const interval = (from - Math.min(...starts)) / records.length;
	if (!(interval > 0)) return null;
	const more = from > deadline.getTime() ? 0 : Math.floor((deadline.getTime() - from) / interval) + 1;
	return remaining - Math.min(more, fitBeforeDeadline);
}

export function computeStats(data: PassData, now: Date): PassStats {
	const { settings } = data;
	const total = Math.max(0, Math.floor(settings.totalUses));
	const used = data.records.length;
	const remaining = Math.max(total - used, 0);
	const setDeadline = parseDate(settings.deadline);
	const deadline = setDeadline && settings.deadlineMode === 'finish' ? addDays(setDeadline, -settings.passDays) : setDeadline;
	const daysToDeadline = deadline ? (deadline.getTime() - now.getTime()) / MS_DAY : null;

	const current = activeRecords(data.records, now)
		.sort((a, b) => (parseDate(a.expiresAt)?.getTime() ?? 0) - (parseDate(b.expiresAt)?.getTime() ?? 0));
	const active = current[0] ?? null;
	const activeEndsAt = active ? parseDate(active.expiresAt) : null;

	// To fit every remaining pass back to back before the deadline, the next one must start no later than
	// deadline - (remaining - 1) * passDays, or earlier when a pass already recorded for later is in the way.
	const latestNextActivation = deadline && remaining > 0
		? latestStart(data.records, now, deadline, settings.passDays * MS_DAY, remaining)
		: null;
	const daysPerUse = remaining > 0 && daysToDeadline !== null && daysToDeadline > 0
		? daysToDeadline / remaining
		: null;

	// New passes go one after another into the time no recorded pass covers.
	const fitBeforeDeadline = deadline && remaining > 0
		? Math.min(remaining, passesThatFit(data.records, now, deadline, settings.passDays * MS_DAY))
		: null;

	let cadenceTone: Tone = 'normal';
	if (remaining > 0 && daysToDeadline !== null) {
		if (daysToDeadline <= 0) cadenceTone = 'danger';
		else if (fitBeforeDeadline !== null && fitBeforeDeadline < remaining) cadenceTone = 'warn';
		else cadenceTone = 'good';
	}

	return { total, used, remaining, active, activeEndsAt, deadline, daysToDeadline, daysPerUse, latestNextActivation, fitBeforeDeadline, cadenceTone };
}

export function parseReminderOffsets(value: string): number[] {
	const offsets = String(value || '')
		.split(/[,，、]/)
		.map(item => Number.parseInt(item.trim(), 10))
		.filter(item => Number.isFinite(item) && item >= 0);
	return offsets.length > 0 ? Array.from(new Set(offsets)).sort((a, b) => b - a) : [720, 60, 0];
}

export function createRecord(settings: PassSettings, activatedAt: Date, label: string, note: string, now: Date, id: string): PassRecord {
	return {
		id,
		activatedAt: activatedAt.toISOString(),
		expiresAt: addDays(activatedAt, settings.passDays).toISOString(),
		label: label.trim(),
		note: note.trim(),
		createdAt: now.toISOString()
	};
}

export function icsEscape(value: string): string {
	return String(value || '')
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r?\n/g, '\\n');
}

export function toIcsUtc(date: Date): string {
	return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function minutesToIcsDuration(minutes: number): string {
	if (minutes === 0) return 'PT0S';
	let left = Math.abs(minutes);
	const days = Math.floor(left / (24 * 60));
	left -= days * 24 * 60;
	const hours = Math.floor(left / 60);
	left -= hours * 60;
	const datePart = days > 0 ? `${days}D` : '';
	const timePart = `${hours > 0 ? `${hours}H` : ''}${left > 0 ? `${left}M` : ''}`;
	return `-P${datePart}${timePart ? `T${timePart}` : ''}`;
}

function describeOffset(minutes: number): string {
	if (minutes === 0) return 'expires now';
	if (minutes % 60 === 0) return `expires in ${minutes / 60} h`;
	return `expires in ${minutes} min`;
}

/** iCalendar file with one event per pass and alarms before it ends. */
export function buildIcs(data: PassData, now: Date): string {
	const { settings } = data;
	const offsets = parseReminderOffsets(settings.reminderOffsets);
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Pass Countdown//Obsidian//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH'
	];
	sortRecords(data.records).forEach((record, index) => {
		const start = parseDate(record.activatedAt);
		const end = parseDate(record.expiresAt);
		if (!start || !end) return;
		const summary = `${settings.passName} (${index + 1}/${settings.totalUses})`;
		const details = [`Started ${start.toISOString()}`, `Ends ${end.toISOString()}`];
		if (record.label) details.push(`Label: ${record.label}`);
		if (record.note) details.push(record.note);
		lines.push(
			'BEGIN:VEVENT',
			`UID:pass-countdown-${icsEscape(record.id)}`,
			`DTSTAMP:${toIcsUtc(now)}`,
			`DTSTART:${toIcsUtc(start)}`,
			`DTEND:${toIcsUtc(end)}`,
			`SUMMARY:${icsEscape(summary)}`,
			`DESCRIPTION:${icsEscape(details.join('\n'))}`
		);
		for (const minutes of offsets) {
			lines.push(
				'BEGIN:VALARM',
				'ACTION:DISPLAY',
				`DESCRIPTION:${icsEscape(`${settings.passName} ${describeOffset(minutes)}`)}`,
				`TRIGGER;RELATED=END:${minutesToIcsDuration(minutes)}`,
				'END:VALARM'
			);
		}
		lines.push('END:VEVENT');
	});
	lines.push('END:VCALENDAR');
	return `${lines.join('\r\n')}\r\n`;
}

function escapeCell(value: string): string {
	return String(value || '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

export function buildMarkdownReport(data: PassData, now: Date, formatDate: (date: Date) => string): string {
	const stats = computeStats(data, now);
	const rows = sortRecords(data.records).map((record, index) => {
		const start = parseDate(record.activatedAt);
		const end = parseDate(record.expiresAt);
		return `| ${index + 1} | ${start ? formatDate(start) : '—'} | ${end ? formatDate(end) : '—'} | ${escapeCell(record.label)} | ${escapeCell(record.note)} |`;
	});
	return [
		'---',
		'type: pass-countdown-report',
		`pass: ${JSON.stringify(data.settings.passName)}`,
		`total_uses: ${stats.total}`,
		`used: ${stats.used}`,
		`remaining: ${stats.remaining}`,
		`deadline: ${JSON.stringify(data.settings.deadline)}`,
		`updated: ${JSON.stringify(now.toISOString())}`,
		'---',
		'',
		`# ${data.settings.passName}`,
		'',
		`- Used ${stats.used} of ${stats.total}, ${stats.remaining} left.`,
		stats.deadline ? `- Last activation by ${formatDate(stats.deadline)}.` : '- No deadline set.',
		...valueReportLines(data.settings, stats, data.records),
		'',
		'| # | Started | Ends | Label | Note |',
		'| ---: | --- | --- | --- | --- |',
		...rows,
		''
	].join('\n');
}

interface LegacyRecord {
	id?: string;
	sample?: boolean;
	activatedAt?: string;
	expiresAt?: string;
	label?: string;
	codeFragment?: string;
	context?: string;
	note?: string;
	createdAt?: string;
	updatedAt?: string;
}

export function normalizeData(raw: unknown): PassData {
	const input = (raw && typeof raw === 'object' ? raw : {}) as { settings?: Partial<PassSettings> & { codeInputDeadline?: string; totalUses?: number }; records?: LegacyRecord[]; notified?: unknown; deleted?: unknown };
	const legacySettings = input.settings || {};
	// Saved data from any earlier version counts as set up; only a fresh install starts unconfigured.
	const fresh = !input.settings && !Array.isArray(input.records);
	// Only known settings are kept; fields of the older single-purpose tracker (Apple Reminders sync) are dropped.
	const settings: PassSettings = { ...DEFAULT_SETTINGS };
	for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof PassSettings)[]) {
		const value = legacySettings[key];
		if (value !== undefined && typeof value === typeof DEFAULT_SETTINGS[key]) Object.assign(settings, { [key]: value });
	}
	// Older single-purpose tracker stored the deadline under another name.
	if (!legacySettings.deadline && legacySettings.codeInputDeadline) settings.deadline = legacySettings.codeInputDeadline;
	if (settings.deadlineMode !== 'finish') settings.deadlineMode = 'activate';
	if (settings.look !== 'journal') settings.look = 'standard';
	settings.totalUses = Math.max(1, Math.floor(Number(settings.totalUses) || DEFAULT_SETTINGS.totalUses));
	// Any positive length, as the setup card and settings accept (half a day is 0.5).
	settings.passDays = Number(settings.passDays) > 0 ? Number(settings.passDays) : DEFAULT_SETTINGS.passDays;
	settings.inAppReminders = settings.inAppReminders !== false;
	settings.reminderLeadHours = Math.max(0, Number(settings.reminderLeadHours) || 0) || DEFAULT_SETTINGS.reminderLeadHours;
	settings.pricePaid = Math.max(0, Number(settings.pricePaid) || 0);
	settings.singlePrice = Math.max(0, Number(settings.singlePrice) || 0);
	settings.configured = fresh ? false : settings.configured !== false;
	const records: PassRecord[] = Array.isArray(input.records)
		? input.records
			.filter(r => !!r && typeof r.id === 'string' && !!parseDate(r.activatedAt) && !!parseDate(r.expiresAt))
			.map(r => {
				const record: PassRecord = {
					id: r.id as string,
					activatedAt: r.activatedAt as string,
					expiresAt: r.expiresAt as string,
					label: r.label ?? r.codeFragment ?? '',
					note: [r.context, r.note].filter(Boolean).join(' / '),
					createdAt: r.createdAt || (r.activatedAt as string)
				};
				if (r.sample === true || isSample(record)) record.sample = true;
				if (parseDate(r.updatedAt)) record.updatedAt = r.updatedAt;
				return record;
			})
		: [];
	const notified = Array.isArray(input.notified) ? input.notified.filter((key): key is string => typeof key === 'string').slice(-200) : [];
	const deleted = Object.fromEntries(Object.entries(input.deleted && typeof input.deleted === 'object' ? input.deleted : {})
		.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!parseDate(entry[1])));
	return { settings, records, notified, deleted };
}

function frontmatterDate(value: unknown): Date | null {
	if (typeof value !== 'string') return null;
	return /^\s*\d{4}-\d{2}-\d{2}\s*$/.test(value) ? parseLocalDay(value) : parseDate(value);
}

/** The note says when the pass started but not, or not readably, when it ends. */
export function lacksEnd(fm: Record<string, unknown> | undefined): boolean {
	return !!fm && !!frontmatterDate(fm.activated_at) && !frontmatterDate(fm.expires_at);
}

/** Read a record from note frontmatter with activated_at / expires_at fields. */
export function recordFromFrontmatter(fm: Record<string, unknown> | undefined, fallbackId: string, settings: PassSettings, known?: ReadonlySet<string>): PassRecord | null {
	if (!fm) return null;
	const start = frontmatterDate(fm.activated_at);
	if (!start) return null;
	const end = frontmatterDate(fm.expires_at) ?? addDays(start, settings.passDays);
	const raw = typeof fm.activation_id === 'string' && fm.activation_id ? fm.activation_id : fallbackId;
	// A note named "sample-…" is a real activation: its id must never read as the sample's.
	const id = raw.startsWith(SAMPLE_PREFIX) ? `note-${raw}` : raw;
	// Older imports kept the original id. Leave those records and their reminder keys as they are.
	if (known?.has(raw) || known?.has(id)) return null;
	return { id, activatedAt: start.toISOString(), expiresAt: end.toISOString(), label: '', note: '', createdAt: start.toISOString() };
}

/**
 * Change when a recorded pass started, keeping its own length (which may differ
 * from the current "days per pass" if that setting changed since).
 */
export function editRecord(record: PassRecord, activatedAt: Date, label: string, note: string): PassRecord {
	const start = parseDate(record.activatedAt);
	const end = parseDate(record.expiresAt);
	const length = start && end ? end.getTime() - start.getTime() : 0;
	return {
		...record,
		activatedAt: activatedAt.toISOString(),
		expiresAt: new Date(activatedAt.getTime() + length).toISOString(),
		label: label.trim(),
		note: note.trim()
	};
}

/** Marks the "about to end" reminder of a record as shown. */
export function endingKey(id: string): string {
	return `ending:${id}`;
}

export interface DueReminder {
	key: string;
	kind: 'ending' | 'start-by';
	at: Date;
}

/**
 * Reminders that are due now and not yet shown: the running pass ends within the
 * lead time, or the latest start that still fits every pass is within it.
 */
export function dueReminders(data: PassData, now: Date): DueReminder[] {
	const { settings } = data;
	if (!settings.inAppReminders) return [];
	const lead = settings.reminderLeadHours * 3_600_000;
	const seen = new Set(data.notified);
	const stats = computeStats(data, now);
	const due: DueReminder[] = [];
	if (stats.active && stats.activeEndsAt) {
		const left = stats.activeEndsAt.getTime() - now.getTime();
		const key = endingKey(stats.active.id);
		if (left > 0 && left <= lead && !seen.has(key)) due.push({ key, kind: 'ending', at: stats.activeEndsAt });
	}
	const next = stats.latestNextActivation;
	if (next && stats.remaining > 0 && stats.fitBeforeDeadline === stats.remaining) {
		const left = next.getTime() - now.getTime();
		const key = `start-by:${next.toISOString()}`;
		// Only useful when nothing is running past that moment.
		if (left > 0 && left <= lead && coveredUntil(data.records, now) < next.getTime() && !seen.has(key)) due.push({ key, kind: 'start-by', at: next });
	}
	return due;
}

export interface PassValue {
	/** The price spread over every use. */
	perUse: number;
	/** The price spread over every day the passes cover. */
	perDay: number;
	/** Face value of the uses not started yet. Not a refund amount. */
	leftValue: number;
	/** Uses that can no longer start before the deadline, and their face value. */
	expiring: number;
	expiringValue: number;
	/** The use at which the set has paid for itself against the single price (1-based); null without a single price. */
	breakEvenAt: number | null;
	/** Uses still needed to break even; 0 once reached. */
	toBreakEven: number | null;
	/** True when even using every pass would not reach the single-price total. */
	neverBreaksEven: boolean;
	/** Out of reach only because too few uses fit before the deadline. */
	shortOfDeadline: boolean;
	/** Single price × uses so far − price paid: positive once the set has paid off. */
	saved: number | null;
}

/** Money view of the set: null until a price is entered. */
export function computeValue(settings: PassSettings, stats: PassStats, records: PassRecord[] = []): PassValue | null {
	const price = settings.pricePaid;
	if (!(price > 0) || stats.total <= 0) return null;
	const perUse = price / stats.total;
	// Passes already started count with the length they were given, so changing the pass length later only moves the rest.
	const counted = records.slice(0, Math.min(stats.used, stats.total));
	let startedDays = 0;
	for (const record of counted) {
		const start = parseDate(record.activatedAt);
		const end = parseDate(record.expiresAt);
		startedDays += start && end ? Math.max(0, end.getTime() - start.getTime()) / MS_DAY : settings.passDays;
	}
	const days = startedDays + (stats.total - counted.length) * settings.passDays;
	const perDay = days > 0 ? price / days : 0;
	const expiring = stats.fitBeforeDeadline !== null && stats.fitBeforeDeadline < stats.remaining ? stats.remaining - stats.fitBeforeDeadline : 0;
	let breakEvenAt: number | null = null;
	let toBreakEven: number | null = null;
	let neverBreaksEven = false;
	let shortOfDeadline = false;
	let saved: number | null = null;
	if (settings.singlePrice > 0) {
		// A tiny tolerance so 10 000 / 1 000 breaks even at the 10th use, not the 11th.
		breakEvenAt = Math.max(1, Math.ceil(price / settings.singlePrice - 1e-9));
		// Out of reach also when the uses that still fit before the deadline stop short of it.
		const reachable = stats.used + (stats.fitBeforeDeadline ?? stats.remaining);
		neverBreaksEven = breakEvenAt > Math.min(stats.total, reachable);
		shortOfDeadline = neverBreaksEven && breakEvenAt <= stats.total;
		toBreakEven = Math.max(breakEvenAt - stats.used, 0);
		saved = stats.used * settings.singlePrice - price;
	}
	return { perUse, perDay, leftValue: stats.remaining * perUse, expiring, expiringValue: expiring * perUse, breakEvenAt, toBreakEven, neverBreaksEven, shortOfDeadline, saved };
}

export type HoleState = 'used' | 'left' | 'expiring';

/** One state per use, in order: used, still to use, or past what fits before the deadline. */
export function holeStates(stats: PassStats, value: PassValue | null): HoleState[] {
	const expiring = value?.expiring ?? (stats.fitBeforeDeadline !== null && stats.fitBeforeDeadline < stats.remaining ? stats.remaining - stats.fitBeforeDeadline : 0);
	return Array.from({ length: stats.total }, (_, i) => i < stats.used ? 'used' : i >= stats.total - expiring ? 'expiring' : 'left');
}

/** A whole amount with grouping, or one decimal below 10, after the currency symbol. */
export function formatMoney(amount: number, currency: string, locale?: string): string {
	// Whole amounts as they are (¥9,800); anything with cents to the cent ($19.99, $0.04), never rounded away.
	const digits = Math.round(amount * 100) % 100 === 0 ? 0 : 2;
	const text = Math.abs(amount).toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
	return `${amount < 0 ? '−' : ''}${currency}${text}`;
}

/** ISO 8601 with the local offset, e.g. 2027-04-30T23:59:00+09:00, from a local date and time. */
export function toLocalIso(date: Date): string {
	const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
	const offset = -date.getTimezoneOffset();
	const sign = offset >= 0 ? '+' : '-';
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00${sign}${pad(offset / 60)}:${pad(offset % 60)}`;
}

function valueReportLines(settings: PassSettings, stats: PassStats, records: PassRecord[]): string[] {
	const value = computeValue(settings, stats, records);
	if (!value) return [];
	const money = (n: number) => formatMoney(n, settings.currency, 'en');
	const lines = [`- Paid ${money(settings.pricePaid)}: ${money(value.perUse)} a use, ${money(value.perDay)} a day, ${money(value.leftValue)} still to use.`];
	if (value.breakEvenAt !== null) lines.push(value.neverBreaksEven ? (value.shortOfDeadline ? '- Does not break even: too few uses fit before the deadline.' : '- Does not break even against the single price.') : `- Breaks even at use ${value.breakEvenAt}${value.toBreakEven ? ` (${value.toBreakEven} more)` : ''}.`);
	if (value.expiring > 0) lines.push(`- ${value.expiring} would expire unused before the deadline (${money(value.expiringValue)}).`);
	return lines;
}

/** Settings that describe the pass itself; changing one of them counts as setting the pass up. Looks do not. */
// Currency is how prices are shown, not the pass: changing it alone does not make the sample your pass.
export const PASS_KEYS: readonly (keyof PassSettings)[] = ['passName', 'totalUses', 'passDays', 'deadline', 'deadlineMode', 'pricePaid', 'singlePrice'];
export function definesPass(key: string): boolean {
	return PASS_KEYS.some(passKey => passKey === key);
}

/** "YYYY-MM-DDTHH:MM" in this computer's time zone, as a date-time field shows it. */
export function toLocalInput(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * The moment a date-time field means. Where the clock goes back the same wall time happens twice; of those the one
 * closest to the previous value is kept, so editing a deadline in that hour does not move it an hour.
 */
export function fromLocalInput(input: string, previous: Date | null): Date | null {
	if (!input) return null;
	const first = new Date(input);
	if (!Number.isFinite(first.getTime())) return null;
	// Every moment within two hours that shows this wall time; quarter hours cover half-hour and 45-minute shifts too.
	const STEP = 15 * 60_000;
	const candidates: Date[] = [];
	for (let k = -8; k <= 8; k++) {
		const d = new Date(first.getTime() + k * STEP);
		if (toLocalInput(d) === input && !candidates.some(c => c.getTime() === d.getTime())) candidates.push(d);
	}
	if (candidates.length === 0) return first;
	candidates.sort((a, b) => a.getTime() - b.getTime());
	if (!previous) return candidates[0];
	// Stay on the same side of the change as the previous value: same UTC offset first, then the nearest.
	const sameOffset = candidates.find(d => d.getTimezoneOffset() === previous.getTimezoneOffset());
	return sameOffset ?? [...candidates].sort((a, b) => Math.abs(a.getTime() - previous.getTime()) - Math.abs(b.getTime() - previous.getTime()))[0];
}

/** A file this plugin wrote (its report or calendar file), which saving again may replace. */
export function isOwnExport(content: string): boolean {
	const text = content.replace(/\r\n/g, '\n');
	// The report: its own type in the note's properties (which may be empty), not anywhere in the text.
	const fm = /^---\n((?:[\s\S]*?\n)??)(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
	if (fm && /^type: pass-countdown-report$/m.test(fm[1])) return true;
	// The calendar file: a calendar whose own PRODID line names this plugin.
	return text.startsWith('BEGIN:VCALENDAR') && /^PRODID:-\/\/Pass Countdown\/\//m.test(text);
}

/** "name (2).md" for n = 2: where an export goes when a note of yours has its name. */
export function numberedPath(path: string, n: number): string {
	if (n <= 1) return path;
	const dot = path.lastIndexOf('.');
	return dot > path.lastIndexOf('/') ? `${path.slice(0, dot)} (${n})${path.slice(dot)}` : `${path} (${n})`;
}

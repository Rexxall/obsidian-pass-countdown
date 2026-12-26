import { DEFAULT_SETTINGS, PASS_KEYS, PassData, PassRecord, PassSettings, endingKey, isSample, normalizeData } from './core';

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof PassSettings)[];

/** When a record last changed. Records saved by 1.7.2 and earlier only say when they were made. */
function stamp(record: PassRecord | undefined): number {
	return record ? Date.parse(record.updatedAt ?? '') || Date.parse(record.createdAt) || 0 : 0;
}

/** Now, or just past every time given: a change made here wins over what it changes, whatever the clocks say. */
function after(now: Date, ...times: number[]): string {
	return new Date(Math.max(now.getTime(), ...times.map(time => time + 1))).toISOString();
}

const byId = (records: PassRecord[]) => new Map(records.map(record => [record.id, record]));
const content = (record: PassRecord) => JSON.stringify({ ...record, updatedAt: undefined });
const newest = (records: PassRecord[]) => Math.max(...records.map(record => Date.parse(record.createdAt) || 0));

interface SavedFile { settings?: Partial<PassSettings>; records?: unknown }

function savedFile(disk: unknown): SavedFile {
	return disk && typeof disk === 'object' ? disk : {};
}

/** False for a missing or empty file, which says nothing about what was recorded or deleted. */
export function hasData(disk: unknown): boolean {
	const raw = savedFile(disk);
	return !!raw.settings || Array.isArray(raw.records);
}

/**
 * Joins what this device holds with the file on disk, which a sync service may have replaced since.
 * `base` is the file as this device last read or wrote it: what differs from it in `mine` was changed here.
 * `changed` says whether the result differs from the file.
 */
export function mergeData(base: PassData, mine: PassData, disk: unknown, now: Date): { data: PassData; changed: boolean } {
	const raw = savedFile(disk);
	const readable = hasData(disk);
	const theirs: PassData = readable ? normalizeData(raw) : { settings: mine.settings, records: [], notified: [], deleted: {} };

	const before = byId(base.records);
	const here = byId(mine.records);
	const there = byId(theirs.records);
	const deleted = new Map<string, number>();
	for (const [id, at] of [...Object.entries(theirs.deleted), ...Object.entries(mine.deleted)]) deleted.set(id, Math.max(deleted.get(id) ?? 0, Date.parse(at)));

	const alive = (record: PassRecord | undefined) => !!record && (deleted.get(record.id) ?? 0) < stamp(record);

	// Changes made here since the last read or write are the latest there are.
	for (const [id, record] of here) {
		const old = before.get(id);
		if (old && content(old) === content(record)) continue;
		// New here: only its creation counts. The same note imported on both devices then never wins over an edited record,
		// and importing one that was deleted is the later choice.
		if (!old && !record.updatedAt && (!deleted.has(id) || alive(there.get(id)))) continue;
		here.set(id, { ...record, updatedAt: after(now, stamp(old), stamp(there.get(id)), deleted.get(id) ?? 0) });
	}
	const drop = (id: string) => {
		deleted.set(id, Date.parse(after(now, stamp(before.get(id)), stamp(here.get(id)), stamp(there.get(id)), deleted.get(id) ?? 0)));
	};
	for (const id of before.keys()) if (!here.has(id)) drop(id);

	const settings: PassSettings = { ...mine.settings };
	for (const key of SETTING_KEYS) {
		const inFile = typeof raw.settings?.[key] === typeof DEFAULT_SETTINGS[key];
		if (inFile && mine.settings[key] === base.settings[key]) Object.assign(settings, { [key]: theirs.settings[key] });
	}
	const setUpHere = mine.settings.configured;
	const setUpThere = theirs.settings.configured;
	settings.configured = setUpHere || setUpThere;
	// A pass set up on one side only, or just now here, is taken whole: never half of it, never the sample's.
	if (setUpHere !== setUpThere || (setUpHere && !base.settings.configured)) {
		const owner = setUpHere ? mine.settings : theirs.settings;
		for (const key of PASS_KEYS) Object.assign(settings, { [key]: owner[key] });
	}
	// The sample goes once a pass is set up, and two devices that each loaded one keep the later.
	const sampleHere = [...here.values()].filter(isSample);
	const sampleThere = [...there.values()].filter(isSample);
	if (setUpHere !== setUpThere) (setUpHere ? sampleThere : sampleHere).forEach(record => drop(record.id));
	else if (!setUpHere && sampleHere.length > 0 && sampleThere.length > 0 && !sampleHere.some(record => there.has(record.id))) {
		(newest(sampleHere) > newest(sampleThere) ? sampleThere : sampleHere).forEach(record => drop(record.id));
	}

	// A sample loaded before the other device's activations arrived goes, as it does when one is recorded here.
	else if (setUpHere) {
		const own = (side: Map<string, PassRecord>) => [...side.values()].some(record => !isSample(record) && alive(record));
		if (!own(here) && own(there)) sampleHere.forEach(record => drop(record.id));
		else if (own(here) && !own(there)) sampleThere.forEach(record => drop(record.id));
	}

	const records: PassRecord[] = [];
	for (const id of new Set([...there.keys(), ...here.keys()])) {
		const a = there.get(id);
		const b = here.get(id);
		const record = a && b ? (stamp(b) > stamp(a) ? b : a) : a ?? b;
		if (!record || (deleted.get(id) ?? 0) >= stamp(record)) continue;
		deleted.delete(id);
		records.push(record);
	}

	// "Already reminded" belongs to an end time: it does not follow a pass that was moved.
	const merged = byId(records);
	// `last`: the records that go with the side's saved reminders. One of them without its record, which is there now, is from
	// before a deletion: imported again, the pass reminds again. While the record is gone the reminder stays: 1.8.0 puts it
	// back, and the two would write in turn for ever.
	const stillTrue = (side: Map<string, PassRecord>, last: Map<string, PassRecord>, saved: string[]) => {
		const moved = new Set<string>();
		for (const [id, record] of side) if (merged.has(id) && merged.get(id)?.expiresAt !== record.expiresAt) moved.add(endingKey(id));
		const old = new Set(saved);
		for (const id of merged.keys()) if (!last.has(id) && old.has(endingKey(id))) moved.add(endingKey(id));
		return (key: string) => !moved.has(key);
	};
	const fromThere = theirs.notified.filter(stillTrue(there, there, theirs.notified));
	const onlyHere = mine.notified.filter(stillTrue(here, before, base.notified)).filter(key => !fromThere.includes(key));
	// Past the limit, keys the file dropped go first; otherwise two devices would keep putting theirs back.
	const known = new Set(base.notified);
	const notified = [...onlyHere.filter(key => known.has(key)), ...fromThere, ...onlyHere.filter(key => !known.has(key))].slice(-200);

	const data: PassData = {
		settings,
		records,
		notified,
		deleted: Object.fromEntries([...deleted].map(([id, at]) => [id, new Date(at).toISOString()]))
	};
	return { data, changed: !readable || JSON.stringify(data) !== JSON.stringify(theirs) };
}

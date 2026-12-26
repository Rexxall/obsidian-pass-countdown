import test from 'node:test';
import assert from 'node:assert/strict';
import { App, PluginManifest, TFile } from 'obsidian';
import PassCountdownPlugin from '../src/main';
import { DEFAULT_SETTINGS, MS_DAY, PassData, createRecord, editRecord, endingKey, normalizeData } from '../src/core';
import { mergeData } from '../src/merge';
import { mergeData as mergeData180 } from './fixtures/merge-1.8.0';

// Waiting for a sync tool takes no real time here.
Object.assign(globalThis, { window: { setTimeout: (run: () => void) => setTimeout(run, 0) } });

const settings = { ...DEFAULT_SETTINGS, totalUses: 10, deadline: '' };
const start = new Date('2026-12-01T00:00:00Z');
const copy = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
const record = (id: string, day = 0) => createRecord(settings, new Date(start.getTime() + day * MS_DAY), id, '', start, id);

/** One data.json that several running copies of the plugin read and write, as a synced vault does. */
function vault(initial: unknown) {
	const disk = { data: copy(initial) };
	const saved = () => normalizeData(disk.data);
	const ids = () => saved().records.map(r => r.id).sort();
	let writes = 0;
	const device = async (notes: { name: string; fm: Record<string, unknown> }[] = []) => {
		const files = notes.map(note => Object.assign(new TFile(), { basename: note.name, extension: 'md', fm: note.fm }));
		const plugin = new PassCountdownPlugin({
			workspace: { getLeavesOfType: () => [] },
			vault: {
				configDir: 'config',
				adapter: { exists: async () => false },
				getFolderByPath: () => ({ children: files })
			},
			metadataCache: { getFileCache: (file: { fm: unknown }) => ({ frontmatter: file.fm }) }
		} as unknown as App, {} as PluginManifest);
		plugin.loadData = async () => copy(disk.data);
		plugin.saveData = async (data: unknown) => { writes++; disk.data = copy(data); };
		await plugin.readData();
		return { plugin };
	};
	return { disk, saved, ids, device, writes: () => writes };
}

test('a device that has not reloaded keeps what another one recorded, also when it only shows a reminder', async () => {
	const almostOver = { ...record('a'), activatedAt: new Date(Date.now() - 6.9 * MS_DAY).toISOString(), expiresAt: new Date(Date.now() + 0.1 * MS_DAY).toISOString() };
	const shared = vault({ settings, records: [almostOver], notified: [] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await desktop.addRecord(record('b', 7));
	await phone.checkReminders();
	assert.deepEqual(shared.ids(), ['a', 'b']);
	assert.deepEqual(shared.saved().notified, ['ending:a']);
	await phone.addRecord(record('c', 14));
	assert.deepEqual(shared.ids(), ['a', 'b', 'c']);
	assert.equal(phone.stats().used, 3);
});

test('a record deleted on one device is not brought back by another', async () => {
	const shared = vault({ settings, records: [record('a'), record('b', 7)], notified: [] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await desktop.removeRecord('a');
	await phone.addRecord(record('c', 14));
	assert.deepEqual(shared.ids(), ['b', 'c']);
	// And the other way round: deleted here while the file still has it.
	await phone.removeRecord('b');
	await desktop.addRecord(record('d', 21));
	assert.deepEqual(shared.ids(), ['c', 'd']);
	// Emptying the list is a deletion too.
	await desktop.removeRecord('c');
	await desktop.removeRecord('d');
	await phone.onExternalSettingsChange();
	assert.equal(phone.stats().used, 0);
});

test('an edit and a settings change made on different devices both stay', async () => {
	const shared = vault({ settings, records: [record('a'), record('b', 7)], notified: [] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await desktop.updateRecord(editRecord(record('a'), start, 'desk', ''));
	desktop.data.settings.passName = 'Renamed';
	await desktop.save();
	const held = phone.data.settings; // the settings tab holds on to this object
	await phone.updateRecord(editRecord(record('b', 7), start, 'phone', ''));
	held.look = 'journal';
	await phone.save();
	const now = shared.saved();
	assert.deepEqual(now.records.map(r => r.label).sort(), ['desk', 'phone']);
	assert.equal(now.settings.passName, 'Renamed');
	assert.equal(now.settings.look, 'journal');
});

test('an outside change shows without a restart; a missing or empty file changes nothing', async () => {
	const shared = vault({ settings, records: [record('a')], notified: [] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await desktop.addRecord(record('b', 7));
	await phone.onExternalSettingsChange();
	assert.equal(phone.stats().used, 2);
	for (const broken of [null, {}]) {
		shared.disk.data = broken;
		await phone.onExternalSettingsChange();
		assert.equal(phone.stats().used, 2);
	}
	await phone.save();
	assert.deepEqual(shared.ids(), ['a', 'b']);
});

test('two changes at once on one device are both saved', async () => {
	const shared = vault({ settings, records: [], notified: [] });
	const { plugin } = await shared.device();
	await Promise.all([plugin.addRecord(record('a')), plugin.addRecord(record('b', 7)), plugin.removeRecord('a')]);
	assert.deepEqual(shared.ids(), ['b']);
});

test('a sample on one device never mixes with the pass set up on another', async () => {
	for (const sampleSavesLast of [true, false]) {
		const shared = vault({ settings: { ...DEFAULT_SETTINGS, configured: false }, records: [], notified: [] });
		const { plugin: phone } = await shared.device();
		const { plugin: desktop } = await shared.device();
		const own = async () => { await desktop.setUp({ passName: 'Mine', totalUses: 10, passDays: 1 }); await desktop.addRecord(record('a')); };
		if (!sampleSavesLast) await phone.loadSample();
		await own();
		if (sampleSavesLast) await phone.loadSample();
		const now = shared.saved();
		assert.deepEqual(now.records.map(r => r.id), ['a']);
		assert.deepEqual([now.settings.passName, now.settings.totalUses, now.settings.passDays, now.settings.configured], ['Mine', 10, 1, true]);
	}
});

test('a file from a device that never received a record does not remove it; one from a device that deleted it does', async () => {
	const older = { settings, records: [record('a')], notified: [] };
	const shared = vault(older);
	const { plugin: phone } = await shared.device();
	await phone.addRecord(record('x', 7));
	const { plugin: desktop } = await shared.device();
	// The sync service puts back the desktop's file, written before x reached it.
	shared.disk.data = copy(older);
	await phone.onExternalSettingsChange();
	assert.equal(phone.stats().used, 2);
	assert.deepEqual(shared.ids(), ['a', 'x']);
	await desktop.removeRecord('x');
	await phone.onExternalSettingsChange();
	assert.equal(phone.stats().used, 1);
	assert.deepEqual(shared.ids(), ['a']);
});

test('importing a deleted activation again brings it back on every device', async () => {
	const fm = { activated_at: start.toISOString(), expires_at: record('x').expiresAt };
	const shared = vault({ settings, records: [], notified: [] });
	const { plugin: phone } = await shared.device([{ name: 'trip', fm }]);
	const { plugin: desktop } = await shared.device();
	await phone.importFromFolder('Activations');
	await desktop.onExternalSettingsChange();
	await desktop.removeRecord('trip');
	await phone.onExternalSettingsChange();
	assert.equal(await phone.importFromFolder('Activations'), 1);
	await desktop.save();
	assert.deepEqual(shared.ids(), ['trip']);
	assert.equal(desktop.stats().used, 1);
});

test('a deletion holds for a pass planned for later, and against a clock that runs ahead', async () => {
	const planned = { ...record('a'), createdAt: '2099-01-01T00:00:00.000Z' };
	const ahead = { ...record('b'), updatedAt: '2099-01-01T00:00:00.000Z' };
	const shared = vault({ settings, records: [planned, ahead], notified: [] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await phone.removeRecord('a');
	await phone.updateRecord(editRecord(phone.data.records[0], start, 'mine', ''));
	await desktop.save();
	assert.deepEqual(shared.saved().records.map(r => [r.id, r.label]), [['b', 'mine']]);
});

test('a pass moved on one device keeps its cleared reminder cleared', async () => {
	const shared = vault({ settings, records: [record('a')], notified: ['ending:a', 'start-by:x'] });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await desktop.updateRecord(editRecord(record('a'), new Date(start.getTime() + MS_DAY), '', ''));
	assert.deepEqual(shared.saved().notified, ['start-by:x']);
	await phone.save();
	assert.deepEqual(shared.saved().notified, ['start-by:x']);
	assert.deepEqual(phone.data.notified, ['start-by:x']);
});

test('devices that react to each other settle instead of rewriting the file for ever', async () => {
	const shared = vault({ settings, records: [record('a')], notified: Array.from({ length: 200 }, (_, i) => `start-by:${i}`) });
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	const stale = copy(shared.disk.data);
	await phone.addRecord(record('p', 7));
	phone.data.notified = [...phone.data.notified, 'start-by:phone'].slice(-200);
	await phone.save();
	shared.disk.data = stale;
	await desktop.addRecord(record('d', 14));
	for (let i = 0; i < 3; i++) for (const plugin of [phone, desktop]) await plugin.onExternalSettingsChange();
	const settled = shared.writes();
	for (const plugin of [phone, desktop]) await plugin.onExternalSettingsChange();
	assert.equal(shared.writes(), settled);
	assert.deepEqual(shared.ids(), ['a', 'd', 'p']);
	assert.equal(phone.data.notified.length, 200);
});

test('data saved by 1.7.2 opens as it is, and settings it lacks are kept', async () => {
	const { look: _look, ...older } = { ...settings, passName: 'Older' };
	const shared = vault({ settings, records: [record('a')], notified: [] });
	const { plugin } = await shared.device();
	assert.deepEqual(plugin.data.records, [record('a')]);
	assert.deepEqual(plugin.data.deleted, {});
	plugin.data.settings.look = 'journal';
	await plugin.save();
	shared.disk.data = { settings: older, records: [record('a')], notified: [] };
	await plugin.onExternalSettingsChange();
	assert.equal(plugin.data.settings.passName, 'Older');
	assert.equal(shared.saved().settings.look, 'journal');
});

test('a failed save is tried again with the next one', async () => {
	const shared = vault({ settings, records: [], notified: [] });
	const { plugin } = await shared.device();
	const write = plugin.saveData;
	plugin.saveData = async () => { throw new Error('disk full'); };
	plugin.data.settings.passName = 'Kept';
	await assert.rejects(plugin.addRecord(record('a')));
	plugin.saveData = write;
	await plugin.addRecord(record('b', 7));
	assert.deepEqual(shared.ids(), ['a', 'b']);
	assert.equal(shared.saved().settings.passName, 'Kept');
});

test('samples loaded on two devices do not add up', async () => {
	const shared = vault(null);
	const { plugin: phone } = await shared.device();
	const { plugin: desktop } = await shared.device();
	await phone.loadSample();
	await new Promise(resolve => setTimeout(resolve, 5));
	await desktop.loadSample();
	await phone.onExternalSettingsChange();
	assert.deepEqual([phone.stats().used, desktop.stats().used], [7, 7]);
});

/** data.json as real bytes, read the way Obsidian does: null without a file, undefined when it cannot be parsed or read. */
async function fileDevice(files: Map<string, string>, opts: { locked?: boolean; old?: unknown } = {}) {
	const path = 'plugin/data.json';
	const state = { locked: opts.locked ?? false, reads: 0, onRead: () => {} };
	const read = (file: string) => {
		if (state.locked) throw new Error('EACCES');
		return new TextEncoder().encode(files.get(file)).buffer;
	};
	const plugin = new PassCountdownPlugin({
		workspace: { getLeavesOfType: () => [] },
		vault: {
			configDir: 'config',
			adapter: {
				exists: async (file: string) => files.has(file) || (!!opts.old && file.startsWith('config/')),
				read: async () => JSON.stringify(opts.old),
				readBinary: async (file: string) => read(file),
				writeBinary: async (file: string, bytes: ArrayBuffer) => { files.set(file, new TextDecoder().decode(bytes)); }
			}
		}
	} as unknown as App, { dir: 'plugin' } as PluginManifest);
	plugin.manifest = { dir: 'plugin' } as PluginManifest;
	plugin.loadData = async () => {
		state.reads++;
		state.onRead();
		if (!files.has(path)) return null;
		try { return JSON.parse(new TextDecoder().decode(read(path))) as unknown; } catch { return undefined; }
	};
	plugin.saveData = async (data: unknown) => { files.set(path, JSON.stringify(data)); };
	await plugin.readData();
	return { plugin, state, ids: () => normalizeData(JSON.parse(files.get(path)!)).records.map(r => r.id).sort() };
}
const fileOf = (...records: unknown[]) => JSON.stringify({ settings, records, notified: [] });

test('a save made while the file is half written waits for the rest of it', async () => {
	const files = new Map([['plugin/data.json', fileOf(record('a'))]]);
	const { plugin, state, ids } = await fileDevice(files);
	const arriving = fileOf(record('a'), record('b', 7));
	files.set('plugin/data.json', arriving.slice(0, 90));
	state.reads = 0;
	state.onRead = () => { if (state.reads === 3) files.set('plugin/data.json', arriving); };
	await plugin.addRecord(record('c', 14));
	assert.deepEqual(ids(), ['a', 'b', 'c']);
	assert.equal(files.size, 1);
});

test('a file being replaced is not taken for no file', async () => {
	const files = new Map([['plugin/data.json', fileOf(record('a'))]]);
	const { plugin, state, ids } = await fileDevice(files);
	files.delete('plugin/data.json');
	state.reads = 0;
	state.onRead = () => { if (state.reads === 2) files.set('plugin/data.json', fileOf(record('a'), record('b', 7))); };
	await plugin.addRecord(record('c', 14));
	assert.deepEqual(ids(), ['a', 'b', 'c']);
});

test('a file that stays broken is copied before it is written over, once', async () => {
	const files = new Map([['plugin/data.json', fileOf(record('a'))]]);
	const { plugin, ids } = await fileDevice(files);
	const broken = fileOf(record('a'), record('b', 7)).slice(0, 90);
	files.set('plugin/data.json', broken);
	await plugin.addRecord(record('c', 14));
	assert.deepEqual(ids(), ['a', 'c']);
	const copies = [...files].filter(([path]) => path !== 'plugin/data.json');
	assert.equal(copies.length, 1);
	assert.match(copies[0][0], /^plugin\/data-unreadable-\d{4}-\d\d-\d\d\.json$/);
	assert.equal(copies[0][1], broken);
	await plugin.addRecord(record('d', 21));
	assert.equal(files.size, 2);
	// Broken again the same day: the first copy stays.
	files.set('plugin/data.json', '{');
	await plugin.save();
	assert.equal(files.size, 3);
	assert.equal(files.get(copies[0][0]), broken);
	// An empty file holds nothing to copy.
	files.set('plugin/data.json', '');
	await plugin.save();
	assert.equal(files.size, 3);
	assert.deepEqual(ids(), ['a', 'c', 'd']);
});

test('a file that can be neither read nor copied is left alone, and the change is saved later', async () => {
	const files = new Map([['plugin/data.json', fileOf(record('a'))]]);
	const { plugin, state, ids } = await fileDevice(files);
	const other = fileOf(record('a'), record('b', 7));
	files.set('plugin/data.json', other);
	state.locked = true;
	await plugin.addRecord(record('c', 14));
	assert.equal(files.get('plugin/data.json'), other);
	assert.equal(plugin.stats().used, 2);
	await plugin.catchUp();
	assert.equal(files.get('plugin/data.json'), other);
	state.locked = false;
	await plugin.catchUp();
	assert.deepEqual(ids(), ['a', 'b', 'c']);
});

test('starting while the file cannot be read changes nothing, and its data comes back', async () => {
	const whole = JSON.stringify({ settings: { ...settings, passName: 'Mine' }, records: [record('a')], notified: [] });
	const files = new Map([['plugin/data.json', whole.slice(0, 90)]]);
	const { plugin } = await fileDevice(files, { old: { settings, records: [record('old')], notified: [] } });
	assert.deepEqual([...files], [['plugin/data.json', whole.slice(0, 90)]]);
	assert.equal(plugin.data.records.length, 0, 'the old tracker is not read instead');
	files.set('plugin/data.json', whole);
	await plugin.catchUp();
	assert.deepEqual([plugin.data.settings.passName, plugin.stats().used, plugin.hasOwnPass()], ['Mine', 1, true]);
	assert.equal(files.get('plugin/data.json'), whole);
});

test('importing a note again does not undo an edit made on another device', async () => {
	const fm = { activated_at: start.toISOString(), expires_at: record('x').expiresAt };
	for (const offline of [false, true]) {
		const shared = vault({ settings, records: [], notified: [] });
		const { plugin: phone } = await shared.device([{ name: 'trip', fm }]);
		const { plugin: desktop } = await shared.device([{ name: 'trip', fm }]);
		await desktop.importFromFolder('Activations');
		await desktop.updateRecord(editRecord(desktop.data.records[0], start, '', 'Window seat'));
		const edited = copy(shared.disk.data);
		// Offline, the phone saves its import first and the desktop's file arrives later.
		if (offline) shared.disk.data = { settings, records: [], notified: [] };
		await phone.importFromFolder('Activations');
		if (offline) {
			shared.disk.data = edited;
			await phone.onExternalSettingsChange();
		}
		assert.deepEqual(shared.saved().records.map(r => [r.id, r.note]), [['trip', 'Window seat']]);
	}
});

test('a sample loaded before the real activations arrive does not count among them', async () => {
	for (const sampleLast of [true, false]) {
		const shared = vault({ settings, records: [], notified: [] });
		const { plugin: phone } = await shared.device();
		const { plugin: desktop } = await shared.device();
		if (!sampleLast) await phone.loadSample();
		await desktop.addRecord(record('a'));
		if (sampleLast) await phone.loadSample();
		await phone.onExternalSettingsChange();
		assert.deepEqual(shared.ids(), ['a']);
		assert.deepEqual([phone.stats().used, desktop.stats().used], [1, 1]);
	}
});

test('an activation deleted and imported again reminds again', async () => {
	const begin = new Date(Date.now() - 6.9 * MS_DAY);
	const fm = { activated_at: begin.toISOString(), expires_at: new Date(+begin + 7 * MS_DAY).toISOString() };
	const shared = vault({ settings, records: [], notified: [] });
	const { plugin } = await shared.device([{ name: 'trip', fm }]);
	await plugin.importFromFolder('Activations');
	await plugin.checkReminders();
	assert.deepEqual(shared.saved().notified, ['ending:trip']);
	await plugin.removeRecord('trip');
	await plugin.importFromFolder('Activations');
	assert.deepEqual(shared.saved().notified, []);
	await plugin.checkReminders();
	assert.deepEqual(shared.saved().notified, ['ending:trip']);
});

type Merge = typeof mergeData;

/** Devices that run the given versions of the merge. Each has the file of its own; a sync tool brings another's over, whole. */
function devices(merges: Merge[], first: PassData, clock: { now: number }) {
	const all = merges.map(merge => {
		const device = {
			disk: copy(first), mine: normalizeData(copy(first)), base: normalizeData(copy(first)), writes: 0,
			sync(own: boolean) {
				const { data, changed } = merge(device.base, device.mine, device.disk, new Date(clock.now));
				device.mine = data;
				if (own || changed) { device.disk = copy(data); device.writes++; }
				device.base = normalizeData(copy(data));
			}
		};
		return device;
	});
	/** Every file goes to every device, over and over. Returns how many rounds it takes until nobody writes. */
	const settle = () => {
		for (let round = 0; round < 20; round++) {
			const before = all.reduce((sum, d) => sum + d.writes, 0);
			for (const from of all) for (const to of all) if (from !== to) { clock.now += 1000; to.disk = copy(from.disk); to.sync(false); }
			if (all.reduce((sum, d) => sum + d.writes, 0) === before) return round;
		}
		return Infinity;
	};
	return { all, settle };
}
const versions: [string, Merge[]][] = [['new and new', [mergeData, mergeData]], ['new and 1.8.0', [mergeData, mergeData180]], ['1.8.0 and new', [mergeData180, mergeData]], ['1.8.0 and 1.8.0', [mergeData180, mergeData180]], ['three', [mergeData, mergeData180, mergeData]]];

for (const [name, merges] of versions) {
	test(`a reminded activation deleted, then imported again: both devices stop writing (${name})`, () => {
		for (let deletes = 0; deletes < merges.length; deletes++) for (let imports = 0; imports < merges.length; imports++) for (const meanwhile of [true, false]) {
			const clock = { now: +start + 30 * MS_DAY };
			const { all, settle } = devices(merges, normalizeData({ settings, records: [record('a'), record('b', 7)], notified: [endingKey('a'), endingKey('b')] }), clock);
			const label = `deleted on ${deletes}, imported on ${imports}`;
			all[deletes].mine.records = all[deletes].mine.records.filter(r => r.id !== 'a');
			all[deletes].sync(true);
			if (meanwhile || deletes !== imports) assert.ok(settle() < 5, `${label}: after the deletion`);
			for (const d of all) if (meanwhile) assert.deepEqual(d.mine.records.map(r => r.id), ['b'], label);
			clock.now += 1000;
			if (!all[imports].mine.records.some(r => r.id === 'a')) all[imports].mine.records.push(record('a'));
			all[imports].sync(true);
			if (merges[imports] === mergeData && merges.every(m => m === mergeData)) assert.ok(!all[imports].mine.notified.includes(endingKey('a')), `${label}: reminds again`);
			assert.ok(settle() < 5, `${label}: after the import`);
			for (const d of all) {
				assert.deepEqual(d.mine.records.map(r => r.id).sort(), ['a', 'b'], label);
				assert.deepEqual(d.disk, all[0].disk, label);
				// A device that never saw the deletion still says it has reminded, and that is taken over.
				if (meanwhile && merges.every(m => m === mergeData)) assert.deepEqual(d.mine.notified, [endingKey('b')], `${label}: on every device`);
			}
		}
	});

	test(`whatever is done on the devices, they end up alike and stop writing (${name})`, () => {
		let seed = 11;
		const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		for (let run = 0; run < 400; run++) {
			const clock = { now: +start + 30 * MS_DAY };
			const { all, settle } = devices(merges, normalizeData({ settings, records: [record('a'), record('b', 7)], notified: [endingKey('a')] }), clock);
			const log: string[] = [];
			for (let step = 0; step < 14; step++) {
				const which = rnd(all.length);
				const d = all[which];
				const id = ['a', 'b', 'c'][rnd(3)];
				const at = d.mine.records.findIndex(r => r.id === id);
				const what = rnd(6);
				clock.now += 1000 + rnd(3) * MS_DAY;
				log.push(`${which}:${what}${id}`);
				if (what === 0 && at >= 0) d.mine.records.splice(at, 1);
				else if (what === 1 && at < 0) d.mine.records.push(record(id));
				else if (what === 2 && at >= 0) d.mine.records[at] = editRecord(d.mine.records[at], new Date(+start + rnd(9) * MS_DAY), '', `${step}`);
				else if (what === 3 && at >= 0 && !d.mine.notified.includes(endingKey(id))) d.mine.notified.push(endingKey(id));
				else if (what === 4) { d.disk = copy(all[rnd(all.length)].disk); d.sync(false); continue; }
				d.sync(true);
			}
			assert.ok(settle() < 8, `run ${run} never settles: ${log.join(' ')}`);
			for (const d of all) assert.deepEqual(d.disk, all[0].disk, `run ${run}: ${log.join(' ')}`);
		}
	});
}

test('a whole file that arrives after the damaged one was saved over gives back its settings and records', async () => {
	const shared = vault({ settings: { ...settings, totalUses: 25, configured: true }, records: [record('a')], notified: [] });
	const whole = copy(shared.disk.data);
	const { plugin: fresh } = await shared.device();
	Object.assign(fresh, { manifest: { dir: 'p' } });
	let broken = true;
	fresh.loadData = async () => broken ? undefined : copy(shared.disk.data);
	fresh.saveData = async (data: unknown) => { broken = false; shared.disk.data = copy(data); };
	Object.assign(fresh.app.vault.adapter, { exists: async (path: string) => path === 'p/data.json', readBinary: async () => new TextEncoder().encode('{').buffer, writeBinary: async () => undefined });
	await fresh.readData();
	await fresh.addRecord(record('b', 7));
	assert.deepEqual(shared.ids(), ['b']);
	// Saved before Obsidian says that the file changed.
	shared.disk.data = whole;
	await fresh.addRecord(record('c', 14));
	assert.deepEqual(shared.ids(), ['a', 'b', 'c']);
	assert.equal(shared.saved().settings.totalUses, 25);
});

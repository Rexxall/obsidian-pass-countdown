import test from 'node:test';
import assert from 'node:assert/strict';
import { App, PluginManifest, TFile } from 'obsidian';
import PassCountdownPlugin from '../src/main';
import { DEFAULT_SETTINGS, MS_DAY, createRecord, editRecord, normalizeData } from '../src/core';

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

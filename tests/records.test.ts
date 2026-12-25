import test from 'node:test';
import assert from 'node:assert/strict';
import { App, PluginManifest, TFile } from 'obsidian';
import PassCountdownPlugin from '../src/main';
import { DEFAULT_SETTINGS, MS_DAY, createRecord, editRecord, normalizeData } from '../src/core';

const settings = { ...DEFAULT_SETTINGS, totalUses: 10, deadline: '' };
const start = new Date('2026-12-01T00:00:00Z');
const copy = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
const record = (id: string, day = 0) => createRecord(settings, new Date(start.getTime() + day * MS_DAY), id, '', start, id);

/** One data.json that the plugin reads and writes. */
function vault(initial: unknown) {
	const disk = { data: copy(initial) };
	const saved = () => normalizeData(disk.data);
	const device = async (notes: { name: string; fm: Record<string, unknown> }[] = []) => {
		const files = notes.map(note => Object.assign(new TFile(), { basename: note.name, extension: 'md', fm: note.fm }));
		const written = new Map<string, string>();
		const plugin = new PassCountdownPlugin({
			workspace: { getLeavesOfType: () => [] },
			vault: {
				getFolderByPath: () => ({ children: files }),
				getFileByPath: (path: string) => written.has(path) ? { path } : null,
				create: async (path: string, text: string) => { written.set(path, text); }
			},
			metadataCache: { getFileCache: (file: { fm: unknown }) => ({ frontmatter: file.fm }) }
		} as unknown as App, {} as PluginManifest);
		plugin.loadData = async () => copy(disk.data);
		plugin.saveData = async (data: unknown) => { disk.data = copy(data); };
		plugin.data = normalizeData(await plugin.loadData());
		return { plugin, written };
	};
	return { saved, device };
}

test('moving a pass whose reminder was shown reminds again; changing only its label does not', async () => {
	const now = Date.now();
	const running = createRecord(settings, new Date(now - 6.9 * MS_DAY), '', '', new Date(now), 'a');
	const shared = vault({ settings, records: [running], notified: [] });
	const { plugin } = await shared.device();
	await plugin.checkReminders();
	await plugin.updateRecord(editRecord(plugin.data.records[0], new Date(running.activatedAt), 'label', ''));
	assert.deepEqual(shared.saved().notified, ['ending:a']);
	await plugin.updateRecord(editRecord(plugin.data.records[0], new Date(now - 6.8 * MS_DAY), 'label', ''));
	assert.deepEqual(shared.saved().notified, []);
	await plugin.checkReminders();
	assert.deepEqual(shared.saved().notified, ['ending:a']);
});

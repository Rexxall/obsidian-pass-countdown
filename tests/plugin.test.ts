import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { App, PluginManifest, TFile } from 'obsidian';
import PassCountdownPlugin from '../src/main';
import { DEFAULT_SETTINGS, MS_DAY, computeValue, createRecord, editRecord, normalizeData } from '../src/core';

const settings = { ...DEFAULT_SETTINGS, totalUses: 10, pricePaid: 1000 };
const start = new Date('2026-12-01T00:00:00Z');

function tracker() {
	const files = new Map<string, string>();
	const note = Object.assign(new TFile(), { basename: 'sample-01', extension: 'md' });
	const opened: string[] = [];
	const app = {
		vault: {
			getFolderByPath: () => ({ children: [note] }),
			getFileByPath: (path: string) => files.has(path) ? { path } : null,
			read: (file: TFile) => files.get(file.path),
			process: (file: TFile, change: (text: string) => string) => files.set(file.path, change(files.get(file.path)!)),
			create: (path: string, text: string) => files.set(path, text)
		},
		workspace: { getLeaf: () => ({ openFile: (file: TFile) => opened.push(file.path) }) },
		metadataCache: { getFileCache: () => ({ frontmatter: { activated_at: start.toISOString() } }) }
	};
	const plugin = new PassCountdownPlugin(app as unknown as App, {} as PluginManifest);
	plugin.save = async () => {};
	plugin.data = normalizeData({ settings });
	return { plugin, files, opened };
}

test('legacy samples edited before or after upgrade stay out of exports and totals', async () => {
	const created = new Date(start.getTime() + 2 * MS_DAY);
	const sample = createRecord(settings, start, 'Sample', 'Sample record, remove it any time', created, `sample-${start.getTime()}`);
	for (const before of [true, false]) {
		const { plugin, files } = tracker();
		const record = before ? editRecord(sample, start, sample.label, 'My trip') : sample;
		plugin.data = normalizeData({ settings, records: [record] });
		if (!before) await plugin.updateRecord(editRecord(plugin.data.records[0], new Date(+start + MS_DAY), 'Edited', 'My trip'));
		await plugin.exportIcs();
		assert.doesNotMatch(files.get(settings.icsPath)!, /BEGIN:VEVENT|My trip/);
		assert.equal(plugin.data.records[0].sample, true);
		await plugin.removeSamples(false);
		assert.equal(plugin.stats().remaining, 10);
	}
});

test('reimporting a legacy sample- note adds zero activations', async () => {
	const { plugin } = tracker();
	const real = createRecord(settings, start, '', 'Keep this', start, 'sample-01');
	plugin.data = normalizeData({ settings, records: [real] });
	const added = await plugin.importFromFolder('Activations');
	const stats = plugin.stats();
	assert.deepEqual([added, stats.remaining, computeValue(settings, stats)?.leftValue], [0, 9, 900]);
	assert.deepEqual(plugin.data.records, [real]);
});

test('a sample with the same ID does not block a real note', async () => {
	const { plugin } = tracker();
	plugin.data.records.push({ ...createRecord(settings, start, '', '', start, 'sample-01'), sample: true });
	assert.equal(await plugin.importFromFolder('Activations'), 1);
	assert.equal(await plugin.importFromFolder('Activations'), 0);
	assert.deepEqual(plugin.data.records.map(record => record.id), ['note-sample-01']);
});

test('all READMEs warn that export markers allow whole-file replacement', async () => {
	const { plugin, files } = tracker();
	files.set(settings.reportPath, '---\ntype: pass-countdown-report\n---\nMy notes');
	await plugin.exportReport();
	assert.doesNotMatch(files.get(settings.reportPath)!, /My notes/);
	for (const [path, replacement, warning] of [
		['README.md', /entire file|whole file/, /personal notes|personal information/],
		['README.zh.md', /整个文件|全文/, /私人|个人/],
		['README.ja.md', /ファイル全体|ファイルごと/, /個人的な|個人用の/]
	] as const) {
		const writes = readFileSync(path, 'utf8').split('</details>').find(section => section.includes('Pass Countdown/report.md') && section.includes('reminders.ics'))!;
		assert.match(writes, /type: pass-countdown-report/, path);
		assert.ok(writes.includes('PRODID:-//Pass Countdown//'), path);
		assert.match(writes, replacement, path);
		assert.match(writes, warning, path);
	}
});

test('the skill verifies the opened report after a name collision', async () => {
	const { plugin, files, opened } = tracker();
	files.set(settings.reportPath, 'My notes');
	await plugin.exportReport();
	assert.deepEqual(opened, ['Pass Countdown/report (2).md']);
	assert.equal(files.get(settings.reportPath), 'My notes');
	assert.match(files.get(opened[0])!, /type: pass-countdown-report/);
	const check = readFileSync('skills/pass-countdown/SKILL.md', 'utf8').split('## Check it worked')[1];
	assert.match(check, /opened (tab|report)|tab (?:that )?opens/);
	assert.doesNotMatch(check, /read the configured path|Pass Countdown\/report\.md/);
});

test('an export leaves a note that took its place while it was being saved', async () => {
	const { plugin, files } = tracker();
	files.set(settings.reportPath, '---\ntype: pass-countdown-report\n---\nold');
	const { process } = plugin.app.vault;
	plugin.app.vault.process = async (file, change) => {
		if (file.path === settings.reportPath) files.set(file.path, 'My notes');
		return process(file, change);
	};
	await plugin.exportReport();
	assert.equal(files.get(settings.reportPath), 'My notes');
	assert.match(files.get('Pass Countdown/report (2).md')!, /type: pass-countdown-report/);
});

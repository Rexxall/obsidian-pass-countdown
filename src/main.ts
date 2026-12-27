import { App, ItemView, MarkdownRenderChild, Modal, Notice, Platform, Plugin, PluginSettingTab, Setting, SettingDefinitionItem, TFile, Vault, WorkspaceLeaf, apiVersion, getLanguage, normalizePath, setIcon } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	MS_DAY,
	PassData,
	PassRecord,
	PassSettings,
	PassStats,
	buildIcs,
	buildMarkdownReport,
	computeStats,
	unusedAtPace,
	computeValue,
	isOwnExport,
	lacksEnd,
	numberedPath,
	formatMoney,
	holeStates,
	toLocalIso,
	PassValue,
	createRecord,
	dueReminders,
	editRecord,
	endingKey,
	normalizeData,
	overlappingRecords,
	parseDate,
	recordFromFrontmatter,
	sortRecords,
	SAMPLE_PREFIX,
	isSample,
	withoutSamples,
	definesPass,
	fromLocalInput,
	toLocalInput
} from './core';
import { DiskRead, readDataFile, setAside } from './dataFile';
import { hasData, mergeData } from './merge';
import { feedbackUrl, platformName, type FeedbackKind } from './feedback';
import { dateLocale, isZh, tr } from './i18n';
import { registerBasesViewWhenReady } from './basesSupport';
import { watchSettingGroups } from './settingGroups';
import { COUNTDOWN_VIEW_ID, countdownViewRegistration } from './basesView';

const VIEW_TYPE = 'pass-countdown-view';
const CODE_BLOCK = 'pass-countdown';
const OLD_TRACKER_ID = 'povo-7day-tracker';
const FRONTMATTER_FIELDS = ['activated_at', 'expires_at', 'activation_id'];

/** Follows the Obsidian interface language rather than the system locale. */
function formatDateTime(date: Date): string {
	return date.toLocaleString(dateLocale(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** A date is one unit: the text around it wraps, the date itself never breaks (no "12月 / 7日" in a narrow panel). */
function appendDate(parent: HTMLElement, text: string, before = '', after = ''): void {
	if (before) parent.appendText(before);
	parent.createSpan({ cls: 'pc-date', text });
	if (after) parent.appendText(after);
}

/** Month, day and time only; the year is shown when it is not this year. */
function formatShort(date: Date): string {
	const sameYear = date.getFullYear() === new Date().getFullYear();
	return date.toLocaleString(dateLocale(), { year: sameYear ? undefined : 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date): string {
	return date.toLocaleDateString(dateLocale(), { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDuration(ms: number): string {
	const zh = isZh();
	if (ms <= 0) return zh ? '0 分钟' : '0 min';
	const days = Math.floor(ms / MS_DAY);
	const hours = Math.floor((ms % MS_DAY) / 3_600_000);
	if (days > 0) return zh ? `${days} 天 ${hours} 小时` : `${days} d ${hours} h`;
	const minutes = Math.floor((ms % 3_600_000) / 60_000);
	if (zh) return hours > 0 ? `${hours} 小时 ${minutes} 分` : `${minutes} 分钟`;
	return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

/** Value for <input type="datetime-local"> in the user's local time. */

function newId(): string {
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A copy that later changes do not reach. Records are replaced, never changed in place. */
function snapshot(data: PassData): PassData {
	return { settings: { ...data.settings }, records: [...data.records], notified: [...data.notified], deleted: { ...data.deleted } };
}

export default class PassCountdownPlugin extends Plugin {
	data: PassData;
	/** data.json as last read or written here, to tell what changed on this device from what changed elsewhere. */
	private base: PassData;
	private lastWrite: Promise<void> = Promise.resolve();
	private nextSave: Promise<void> | null = null;
	/** data.json was there when last read or written, so finding none is likely a sync tool replacing it. */
	private onDisk = false;
	/** data.json could not be read at the start: what is in use lacks what the file holds. */
	private unread = false;
	/** A save is waiting, because data.json could neither be read nor copied. */
	private held = false;
	private statusBar: HTMLElement | null = null;
	/** Pass cards embedded in notes, redrawn with the panel. */
	readonly embeds = new Set<() => void>();

	async onload() {
		if (await this.readData()) {
			await this.save();
			this.app.workspace.onLayoutReady(() => new Notice(tr(
				`Pass Countdown: imported ${this.data.records.length} activations from the old povo tracker. Disable it once everything looks right.`,
				`Pass Countdown：已从旧版 povo 计数插件导入 ${this.data.records.length} 条激活记录。确认无误后可以停用旧插件。`
			), 0));
		} else if (this.unread) {
			this.app.workspace.onLayoutReady(() => new Notice(tr(
				'Pass Countdown: data.json could not be read, so your pass and activations are not shown. The file has not been changed. They come back as soon as it can be read, for example when your sync tool has finished.',
				'Pass Countdown：读不出 data.json，所以没有显示你的券和激活记录。文件没有被改动；等它能读了（比如同步完成后），内容会自动回来。'
			), 0));
		}

		this.registerView(VIEW_TYPE, leaf => new PassCountdownView(leaf, this));
		this.addRibbonIcon('ticket', tr('Open pass countdown', '打开通行证倒计时'), () => void this.activateView());

		this.addCommand({ id: 'open', name: tr('Open tracker', '打开倒计时面板'), callback: () => void this.activateView() });
		this.addCommand({ id: 'record', name: tr('Record an activation', '记录一次激活'), callback: () => this.openRecord() });
		this.addCommand({ id: 'export-ics', name: tr('Export reminders (.ics)', '导出提醒（.ics）'), callback: () => void this.exportIcs() });
		this.addCommand({ id: 'export-report', name: tr('Export Markdown report', '导出 Markdown 报告'), callback: () => void this.exportReport() });
		this.addCommand({ id: 'import-notes', name: tr('Import activations from notes in a folder', '从文件夹里的笔记导入激活记录'), callback: () => new ImportModal(this.app, this).open() });
		this.addCommand({
			id: 'insert-card',
			name: tr('Insert pass card into the current note', '在当前笔记插入通行证卡片'),
			editorCallback: editor => editor.replaceSelection(`\`\`\`${CODE_BLOCK}\n\`\`\`\n`)
		});

		this.registerMarkdownCodeBlockProcessor(CODE_BLOCK, (_source, el, ctx) => {
			const child = new PassEmbed(el, this);
			ctx.addChild(child);
		});

		registerBasesViewWhenReady(this, COUNTDOWN_VIEW_ID, () => countdownViewRegistration(this, () => this.data.settings));

		this.statusBar = this.addStatusBarItem();
		this.statusBar.addClass('pass-countdown-status');
		this.updateStatusBar();
		this.registerInterval(window.setInterval(() => { void this.catchUp(); this.refreshAll(); void this.checkReminders(); }, 60_000));
		this.app.workspace.onLayoutReady(() => void this.checkReminders());

		this.addSettingTab(new PassCountdownSettingTab(this.app, this));
	}

	/** The tracker this plugin grew out of had the id "povo-7day-tracker"; its data is read once when this one has none. */
	private async importFromOldTracker(): Promise<unknown> {
		const path = normalizePath(`${this.app.vault.configDir}/plugins/${OLD_TRACKER_ID}/data.json`);
		try {
			if (!(await this.app.vault.adapter.exists(path))) return null;
			return JSON.parse(await this.app.vault.adapter.read(path)) as unknown;
		} catch (error) {
			console.error('Pass Countdown: could not read the old tracker data.', error);
			return null;
		}
	}

	/** Load the saved data. True when it came from the old tracker and is not in this plugin's own file yet. */
	async readData(): Promise<boolean> {
		const disk = await readDataFile(() => this.loadData(), false);
		this.onDisk = disk.state !== 'missing';
		this.unread = disk.state === 'unreadable';
		const imported = disk.state === 'missing' ? await this.importFromOldTracker() : null;
		this.data = normalizeData(disk.state === 'ok' ? disk.data : imported);
		this.base = snapshot(this.data);
		return !!imported;
	}

	/** Saves run one after another; changes made while one is waiting go with it. */
	async save() {
		this.nextSave ??= this.inTurn(async () => {
			this.nextSave = null;
			const disk = await this.readToReplace();
			if (!disk) return;
			this.takeIn(disk.state === 'ok' ? disk.data : null);
			await this.write();
		});
		await this.nextSave;
		this.refreshAll();
	}

	/** Another device's data.json arrived. It is written again only when it lacks something recorded here. */
	async onExternalSettingsChange() {
		await this.inTurn(async () => {
			const disk = await readDataFile(() => this.loadData(), this.onDisk);
			// Missing, empty or broken: likely still arriving. The next save writes everything this device has.
			if (disk.state !== 'ok' || !hasData(disk.data)) return;
			this.onDisk = true;
			this.unread = false;
			if (this.takeIn(disk.data)) await this.write();
			else this.base = snapshot(this.data);
		});
		this.refreshAll();
	}

	/** Once a minute: a save that had to wait, or a file that could not be read at the start, gets another try. */
	async catchUp() {
		if (this.held) await this.save();
		else if (this.unread) await this.onExternalSettingsChange();
	}

	/**
	 * data.json as it is just before it is written over. A file that stays unreadable is copied beside it first, so
	 * nothing in it is lost. Null when even that fails: the file is left alone and the save waits.
	 */
	private async readToReplace(): Promise<Exclude<DiskRead, { state: 'unreadable' }> | null> {
		const read = await readDataFile(() => this.loadData(), this.onDisk);
		if (read.state !== 'unreadable') return read;
		const dir = this.manifest.dir;
		const kept = dir ? await setAside(this.app.vault.adapter, dir, new Date().toISOString().slice(0, 10)) : read;
		if (kept.state === 'unreadable') {
			if (!this.held) new Notice(tr(
				'Pass Countdown: data.json cannot be read right now, so your change is not saved yet. It is kept while Obsidian stays open, and saving is tried again every minute.',
				'Pass Countdown：现在读不出 data.json，刚才的改动还没存进去。只要 Obsidian 开着，改动就还在，每分钟会再试一次。'
			), 0);
			this.held = true;
			return null;
		}
		if (kept.state !== 'aside') return kept;
		if (kept.backup) new Notice(tr(
			`Pass Countdown: data.json was damaged. A copy is in ${kept.backup}, and what this device has was saved.`,
			`Pass Countdown：data.json 已损坏。原文件另存为 ${kept.backup}，并保存了这台设备上的数据。`
		), 0);
		return { state: 'missing' };
	}

	private inTurn(work: () => Promise<void>): Promise<void> {
		const run = this.lastWrite.then(work);
		this.lastWrite = run.catch(() => undefined);
		return run;
	}

	/** Join the file with the data in use. The settings object stays the same one: an open settings tab holds on to it. */
	private takeIn(disk: unknown): boolean {
		const { data, changed } = mergeData(this.base, this.data, disk, new Date());
		Object.assign(this.data.settings, data.settings);
		this.data.records = data.records;
		this.data.notified = data.notified;
		this.data.deleted = data.deleted;
		return changed;
	}

	private async write() {
		const written = snapshot(this.data);
		await this.saveData(written);
		this.base = written;
		this.onDisk = true;
		this.unread = false;
		this.held = false;
	}

	stats(): PassStats {
		return computeStats({ ...this.data, records: this.shownRecords() }, new Date());
	}

	/** Until your own pass is set up, the sample is shown alone: activations already imported wait, and never count towards it. */
	shownRecords(): PassRecord[] {
		const { settings, records } = this.data;
		const samples = settings.configured ? [] : records.filter(isSample);
		return samples.length > 0 ? samples : records;
	}

	/**
	 * Record an activation. Before your own pass is set up (looking at the sample, say), there is nothing real to record
	 * it against: the sample goes and the panel asks for your pass first.
	 */
	openRecord() {
		if (this.hasOwnPass()) {
			// A real activation never sits next to the sample: the sample goes first, so counts and money stay right.
			void (async () => {
				if (this.data.records.some(isSample)) await this.removeSamples(false);
				new RecordModal(this.app, this).open();
			})();
			return;
		}
		void (async () => {
			if (this.data.records.some(isSample)) await this.removeSamples(false);
			await this.activateView();
			new Notice(tr('Set up your pass first, then record activations.', '先设置你的券，再记录激活。'));
		})();
	}

	/** Your own pass is set up. Activations imported before that wait for it. */
	hasOwnPass(): boolean {
		return this.data.settings.configured;
	}

	/** Not set up and not looking at the sample: the panel asks for the pass, also when activations were imported first. */
	needsSetup(): boolean {
		return !this.data.settings.configured && !this.data.records.some(isSample);
	}

	/**
	 * A change to the pass in settings makes it yours. If the sample was showing, its made-up pass and records go
	 * first, so nothing of the sample stays behind as your pass.
	 */
	startOwnPass(): boolean {
		const s = this.data.settings;
		if (s.configured) return false;
		const hadSample = this.data.records.some(isSample);
		if (hadSample) {
			this.data.records = this.data.records.filter(record => !isSample(record));
			const { passName, totalUses, passDays, deadline, pricePaid, singlePrice } = DEFAULT_SETTINGS;
			Object.assign(s, { passName, totalUses, passDays, deadline, pricePaid, singlePrice });
			new Notice(tr('Sample removed. The pass is yours to fill in now.', '示例已删除，现在填的是你自己的券。'));
		}
		s.configured = true;
		return hadSample;
	}

	/** Store the pass from the setup card and start counting. */
	async setUp(values: Partial<PassSettings>) {
		Object.assign(this.data.settings, values, { configured: true });
		await this.save();
	}

	refreshAll() {
		this.updateStatusBar();
		this.embeds.forEach(render => render());
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof PassCountdownView) leaf.view.render();
		}
	}

	updateStatusBar() {
		if (!this.statusBar) return;
		if (this.needsSetup()) {
			this.statusBar.setText('');
			return;
		}
		const stats = this.stats();
		const left = stats.activeEndsAt ? formatDuration(stats.activeEndsAt.getTime() - Date.now()) : '';
		const active = left ? ` · ${tr(`${left} left`, `剩 ${left}`)}` : '';
		this.statusBar.setText(`${stats.remaining}/${stats.total}${active}`);
		this.statusBar.setAttr('aria-label', `${this.data.settings.passName}: ${tr(`${stats.remaining} of ${stats.total} left`, `共 ${stats.total} 次，剩 ${stats.remaining} 次`)}`);
	}

	async activateView() {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (existing) {
			await this.app.workspace.revealLeaf(existing);
			return;
		}
		const leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getLeaf(true);
		await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await this.app.workspace.revealLeaf(leaf);
	}

	async addRecord(record: PassRecord) {
		this.data.records.push(record);
		await this.save();
	}

	async updateRecord(record: PassRecord) {
		const previous = this.data.records.find(existing => existing.id === record.id);
		if (previous) this.data.records = this.data.records.map(existing => existing.id === record.id ? record : existing);
		// Deleted on another device while it was being edited here: saving it is the later choice.
		else this.data.records.push(record);
		// A new end time is worth a new reminder.
		if (previous && previous.expiresAt !== record.expiresAt) this.data.notified = this.data.notified.filter(key => key !== endingKey(record.id));
		await this.save();
	}

	/** Show each due reminder once, while Obsidian is open. */
	async checkReminders() {
		// The sample pass reminds nobody; reminders start with your own pass.
		if (!this.hasOwnPass()) return;
		const due = dueReminders(withoutSamples(this.data), new Date());
		if (due.length === 0) return;
		const name = this.data.settings.passName;
		for (const reminder of due) {
			const when = formatDateTime(reminder.at);
			const message = reminder.kind === 'ending'
				? tr(`${name}: the current pass ends ${when}.`, `${name}：当前这张 ${when} 到期。`)
				: tr(`${name}: start the next pass by ${when} to use every one before the deadline.`, `${name}：最晚 ${when} 激活下一张，才能在截止前全部用完。`);
			new Notice(message, 0);
			this.data.notified.push(reminder.key);
		}
		this.data.notified = this.data.notified.slice(-200);
		await this.save();
	}

	/** One pass started two days ago, so the countdown, ring and pace show at once. */
	async loadSample() {
		// Before the pass is set up, the sample brings a made-up pass with a price, so every card shows; removing it restores the defaults.
		if (!this.data.settings.configured) {
			Object.assign(this.data.settings, { passName: tr('Sample 7-day pass', '示例：7 日乘车券'), totalUses: 20, passDays: 7, deadline: toLocalIso(new Date(Date.now() + 150 * MS_DAY)), pricePaid: 9800, singlePrice: 1200 });
			for (let i = 6; i >= 1; i--) {
				const begin = new Date(Date.now() - (2 + 7 * i) * MS_DAY);
				this.data.records.push({ id: `${SAMPLE_PREFIX}${begin.getTime()}`, sample: true, activatedAt: begin.toISOString(), expiresAt: new Date(begin.getTime() + 7 * MS_DAY).toISOString(), label: tr('Sample', '示例'), note: '', createdAt: new Date().toISOString() });
			}
		}
		const start = new Date(Date.now() - 2 * MS_DAY);
		const end = new Date(start.getTime() + this.data.settings.passDays * MS_DAY);
		this.data.records.push({ id: `${SAMPLE_PREFIX}${start.getTime()}`, sample: true, activatedAt: start.toISOString(), expiresAt: end.toISOString(), label: tr('Sample', '示例'), note: tr('Sample record, remove it any time', '示例记录，随时可删'), createdAt: new Date().toISOString() });
		await this.save();
	}

	async removeSamples(notify = true) {
		this.data.records = this.data.records.filter(record => !isSample(record));
		// Only what the sample filled in goes back; your look, reminder and export choices stay.
		if (!this.data.settings.configured) {
			const { passName, totalUses, passDays, deadline, pricePaid, singlePrice } = DEFAULT_SETTINGS;
			Object.assign(this.data.settings, { passName, totalUses, passDays, deadline, pricePaid, singlePrice });
		}
		await this.save();
		if (notify) new Notice(tr('Sample removed.', '示例已删除。'));
	}

	async removeRecord(id: string) {
		this.data.records = this.data.records.filter(record => record.id !== id);
		await this.save();
	}

	async writeVaultFile(path: string, content: string): Promise<string> {
		// A note of yours at the export path is never replaced: the export goes next to it, as "name (2)".
		for (let n = 1; ; n++) {
			const target = numberedPath(normalizePath(path), n);
			const file = this.app.vault.getFileByPath(target);
			if (!file) {
				const folder = target.includes('/') ? target.slice(0, target.lastIndexOf('/')) : '';
				if (folder && !this.app.vault.getFolderByPath(folder)) await this.app.vault.createFolder(folder);
				await this.app.vault.create(target, content);
				return target;
			}
			if (!isOwnExport(await this.app.vault.read(file))) continue;
			// Looked at again as it is written: a sync tool may have put another file here since.
			let replaced = false;
			await this.app.vault.process(file, current => {
				replaced = isOwnExport(current);
				return replaced ? content : current;
			});
			if (replaced) return target;
		}
	}

	async exportIcs() {
		if (!this.hasOwnPass()) {
			new Notice(tr('Set up your pass first; the calendar file is about your own pass.', '先设置你的券；日历文件写的是你自己的券。'));
			return;
		}
		const path = await this.writeVaultFile(this.data.settings.icsPath, buildIcs(withoutSamples(this.data), new Date()));
		new Notice(tr(`Saved ${path}. Open it to add the reminders to your calendar.`, `已保存 ${path}。打开它即可把提醒加入日历。`));
	}

	async exportReport() {
		if (!this.hasOwnPass()) {
			new Notice(tr('Set up your pass first; the report is about your own pass.', '先设置你的券；报告写的是你自己的券。'));
			return;
		}
		const path = await this.writeVaultFile(this.data.settings.reportPath, buildMarkdownReport(withoutSamples(this.data), new Date(), formatDateTime));
		const file = this.app.vault.getFileByPath(path);
		if (file) await this.app.workspace.getLeaf(true).openFile(file);
	}

	/** Returns null when the folder does not exist. */
	async importFromFolder(folderPath: string): Promise<number | null> {
		const folder = this.app.vault.getFolderByPath(normalizePath(folderPath));
		if (!folder) return null;
		// Real activations never sit next to the sample: it goes first, and the panel then asks for your pass.
		if (this.data.records.some(isSample)) await this.removeSamples(false);
		const files: TFile[] = [];
		Vault.recurseChildren(folder, child => { if (child instanceof TFile && child.extension === 'md') files.push(child); });
		const known = new Set(this.data.records.map(record => record.id));
		let added = 0;
		let waiting = 0;
		for (const file of files) {
			const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
			// Without an end time the pass length decides it, and that is not known before setup.
			if (!this.hasOwnPass() && lacksEnd(fm)) {
				waiting++;
				continue;
			}
			const record = recordFromFrontmatter(fm, file.basename, this.data.settings, known);
			if (!record) continue;
			this.data.records.push(record);
			known.add(record.id);
			added++;
		}
		if (added > 0) await this.save();
		if (waiting > 0) new Notice(tr(
			`Not imported: ${waiting} note(s) without a valid end time. Set up your pass, then import the folder again.`,
			`有 ${waiting} 篇笔记没有写有效的到期时间，还没导入。先设置你的券，再导入一次这个文件夹。`
		), 0);
		return added;
	}
}

class PassCountdownView extends ItemView {
	constructor(leaf: WorkspaceLeaf, private plugin: PassCountdownPlugin) {
		super(leaf);
	}

	getViewType() { return VIEW_TYPE; }
	getDisplayText() { return tr('Pass countdown', '通行证倒计时'); }
	getIcon() { return 'ticket'; }

	async onOpen() { this.render(); }

	/** Something typed into the setup card that has not been saved yet. */
	private setupInProgress(): boolean {
		const card = this.containerEl.querySelector('.pc-setup');
		if (!card) return false;
		if (card.contains(activeDocument.activeElement)) return true;
		return Array.from(card.querySelectorAll<HTMLInputElement>('input.pc-setup-input')).some(input => input.value !== input.defaultValue);
	}

	render() {
		// The panel refreshes every minute; a setup card being filled in is left alone until it is saved.
		if (this.plugin.needsSetup() && this.setupInProgress()) return;
		const root = this.contentEl;
		root.empty();
		root.addClass('pass-countdown', 'ap', 'ap-view');
		const { settings } = this.plugin.data;
		applyLook(root, settings);
		const stats = this.plugin.stats();
		const now = Date.now();
		const records = sortRecords(this.plugin.shownRecords(), 'asc');
		const activeIndex = stats.active ? records.findIndex(record => record.id === stats.active?.id) : -1;

		// Glass bar: the panel scrolls under it.
		const head = root.createDiv({ cls: 'ap-head ap-bar-glass' });
		const headMain = head.createDiv({ cls: 'ap-head-main' });
		headMain.createDiv({ cls: 'ap-fig', text: `FIG. PC · ${String(records.length).padStart(2, '0')}` });
		headMain.createDiv({ cls: 'ap-eyebrow', text: tr('Pass countdown', '通行证倒计时') });
		headMain.createDiv({ cls: 'ap-title', text: settings.passName });
		const actions = head.createDiv({ cls: 'ap-head-actions' });
		actions.createSpan(statePill(stats));
		const reportBtn = actions.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': tr('Export Markdown report', '导出 Markdown 报告') } });
		setIcon(reportBtn, 'file-text');
		reportBtn.onclick = () => void this.plugin.exportReport();

		const stack = root.createDiv({ cls: 'ap-stack' });

		if (this.plugin.needsSetup()) {
			headMain.querySelector('.ap-title')?.setText(tr('New pass', '新的票'));
			actions.empty();
			setupCard(stack, this.plugin);
			return;
		}

		// Some will go unused: that comes before everything else, and nothing else competes with it in colour.
		const short = this.shortfall(stack, stats);
		stack.toggleClass('has-alert', short);

		// How many are left: the one number this tool exists for.
		leftCard(stack.createDiv({ cls: 'ap-card pc-left' }), stats);

		// The pass that is running now, with a ring for the time it has left.
		const current = stack.createDiv({ cls: 'ap-card is-inset pc-current' });
		const currentMain = current.createDiv({ cls: 'pc-current-main' });
		if (stats.active && stats.activeEndsAt) {
			const start = parseDate(stats.active.activatedAt);
			const end = stats.activeEndsAt;
			currentMain.createDiv({ cls: 'ap-eyebrow', text: `${tr('Current pass', '当前这张')} · #${activeIndex + 1}` });
			const value = currentMain.createDiv({ cls: 'pc-current-time' });
			if (isZh()) value.appendText('还剩 ');
			value.createSpan({ cls: 'pc-duration', text: formatDuration(end.getTime() - now) });
			if (!isZh()) value.appendText(' left');
			const endsLine = currentMain.createDiv({ cls: 'ap-cap' });
			if (isZh()) appendDate(endsLine, formatShort(end), '', ' 到期');
			else appendDate(endsLine, formatShort(end), 'Ends ');
			const span = start ? end.getTime() - start.getTime() : 0;
			this.ring(current, span > 0 ? (end.getTime() - now) / span : 0);
		} else {
			currentMain.createDiv({ cls: 'ap-eyebrow', text: tr('Current pass', '当前这张') });
			currentMain.createDiv({ cls: 'pc-current-time', text: tr('No active pass', '没有正在使用的') });
			currentMain.createDiv({ cls: 'ap-cap', text: tr('Record one right after you activate it.', '激活后马上记一笔。') });
		}

		if (!short) this.paceCallout(stack, stats);

		// Price and break-even, only once a price is entered: a punched ticket, one hole per use.
		const value = computeValue(settings, stats, this.plugin.shownRecords());
		if (value) valueCard(stack.createDiv({ cls: 'ap-card pc-value' }), settings, stats, value);

		const buttons = stack.createDiv({ cls: 'ap-actions pc-buttons' });
		const recordBtn = buttons.createEl('button', { text: tr('Record activation', '记录激活'), cls: 'mod-cta ap-wide pc-record' });
		recordBtn.disabled = stats.remaining <= 0;
		recordBtn.onclick = () => this.plugin.openRecord();
		const icsBtn = buttons.createEl('button', { text: tr('Export .ics', '导出 .ics'), attr: { 'aria-label': tr('Export reminders (.ics)', '导出提醒（.ics）') } });
		icsBtn.onclick = () => void this.plugin.exportIcs();

		const section = stack.createDiv({ cls: 'ap-section pc-history' });
		section.createDiv({ cls: 'ap-section-title', text: tr('History', '记录') });
		if (records.length === 0) {
			const empty = section.createDiv({ cls: 'ap-group ap-empty' });
			empty.createDiv({ cls: 'ap-empty-title', text: tr('No activations yet', '还没有激活记录') });
			empty.createDiv({ cls: 'ap-empty-text', text: tr('Record a pass right after you activate it, and the countdown starts. To look around first, load a sample pass; it is never exported and can be removed in one click.', '激活后马上记一笔，倒计时就开始了。想先看看效果，可以载入一条示例，它不会被导出，一键就能删。') });
			empty.createEl('button', { text: tr('Load a sample', '载入示例'), cls: 'pc-load-sample' }).onclick = () => void this.plugin.loadSample();
			return;
		}
		if (records.some(isSample)) {
			const banner = section.createDiv({ cls: 'ap-notice pc-sample-banner' });
			banner.createSpan({ cls: 'ap-grow', text: tr('A sample record is shown. It is never exported or reminded about.', '正在显示示例记录，它不会被导出，也不会提醒。') });
			banner.createEl('button', { text: tr('Remove sample', '删除示例') }).onclick = () => void this.plugin.removeSamples();
		}
		const list = section.createDiv({ cls: 'ap-group' });
		[...records].reverse().forEach((record, i) => {
			const start = parseDate(record.activatedAt);
			const end = parseDate(record.expiresAt);
			const isActive = !!start && !!end && start.getTime() <= now && end.getTime() > now;
			const row = list.createDiv({ cls: `ap-row pc-row${isActive ? ' is-active' : ''}` });
			row.createSpan({ cls: 'pc-row-index ap-num', text: `#${records.length - i}` });
			const body = row.createDiv({ cls: 'ap-row-main' });
			// Each end stays on one line; a narrow panel breaks only at the arrow.
			const when = body.createDiv({ cls: 'ap-row-title ap-num pc-row-when' });
			when.createSpan({ cls: 'pc-when', text: `${start ? formatShort(start) : '—'} →` });
			when.appendText(' ');
			when.createSpan({ cls: 'pc-when', text: end ? formatShort(end) : '—' });
			const extra = [record.label, record.note].filter(Boolean).join(' · ');
			// The active pill sits under the dates, so it never lands on top of them in a narrow panel.
			if (extra || isActive) {
				const desc = body.createDiv({ cls: 'ap-row-desc pc-row-note' });
				if (isActive) desc.createSpan({ cls: 'ap-pill is-good pc-row-pill', text: tr('Active', '使用中') });
				if (extra) desc.appendText(extra);
			}
			// Shown on hover or keyboard focus; always shown on touch screens.
			const rowActions = row.createDiv({ cls: 'ap-row-actions' });
			const edit = rowActions.createEl('button', { cls: 'pc-row-edit clickable-icon', attr: { 'aria-label': tr('Edit record', '编辑') } });
			setIcon(edit, 'pencil');
			edit.onclick = () => new RecordModal(this.app, this.plugin, record).open();
			const del = rowActions.createEl('button', { cls: 'pc-row-delete clickable-icon', attr: { 'aria-label': tr('Delete record', '删除') } });
			setIcon(del, 'trash-2');
			let armed = false;
			del.onclick = () => {
				if (!armed) {
					armed = true;
					del.addClass('is-armed');
					rowActions.addClass('is-pinned');
					del.setAttr('aria-label', tr('Click again to delete', '再点一次删除'));
					window.setTimeout(() => { armed = false; del.removeClass('is-armed'); rowActions.removeClass('is-pinned'); del.setAttr('aria-label', tr('Delete record', '删除')); }, 4000);
					return;
				}
				void this.plugin.removeRecord(record.id);
			};
		});
	}

	/** Ring for the share of the current pass that is still left. */
	private ring(parent: HTMLElement, ratio: number) {
		const circumference = 2 * Math.PI * 15;
		const wrap = parent.createDiv({ cls: 'pc-ring', attr: { 'aria-hidden': 'true' } });
		const svg = wrap.createSvg('svg', { attr: { viewBox: '0 0 36 36' } });
		svg.createSvg('circle', { cls: 'pc-ring-bg', attr: { cx: 18, cy: 18, r: 15 } });
		const fg = svg.createSvg('circle', { cls: 'pc-ring-fg', attr: { cx: 18, cy: 18, r: 15, 'stroke-dasharray': circumference.toFixed(2) } });
		fg.setAttr('stroke-dashoffset', (circumference * (1 - Math.min(Math.max(ratio, 0), 1))).toFixed(2));
	}

	/** The warning on top when not every pass will be used: how many go unused, then what is left and for how long. */
	private shortfall(parent: HTMLElement, stats: PassStats): boolean {
		const { remaining, daysToDeadline: days, fitBeforeDeadline: fit } = stats;
		if (remaining === 0 || days === null || fit === null) return false;
		const atPace = unusedAtPace(this.plugin.shownRecords(), stats, new Date());
		const unused = atPace ?? remaining - fit;
		if (days > 0 && unused <= 0) return false;
		const over = days <= 0;
		const alert = parent.createDiv({ cls: `pc-alert${over ? ' is-over' : ''}` });
		setIcon(alert.createSpan({ cls: 'pc-alert-icon', attr: { 'aria-hidden': 'true' } }), 'triangle-alert');
		const text = alert.createDiv({ cls: 'pc-alert-text' });
		const title = text.createDiv({ cls: 'pc-alert-title' });
		if (over) {
			title.setText(tr('The deadline has passed', '已过截止时间'));
			text.createDiv({ text: tr(`${remaining} can no longer be started.`, `剩下的 ${remaining} 次已无法激活。`) });
			return true;
		}
		title.setText(atPace !== null
			? tr(`At this pace, ${unused} will go unused`, `照现在的速度，会剩 ${unused} 次用不完`)
			: tr(`At least ${unused} will go unused`, `至少会剩 ${unused} 次用不完`));
		const whole = Math.floor(days);
		const time = whole >= 1 ? tr(`${whole} ${whole === 1 ? 'day' : 'days'}`, `${whole} 天`) : formatDuration(days * MS_DAY);
		text.createDiv({ text: tr(`${remaining} left, ${time} to go.`, `还剩 ${remaining} 次、${time}。`) });
		// What can still be done about it.
		const free = days - Math.max(0, (stats.activeEndsAt?.getTime() ?? 0) - Date.now()) / MS_DAY;
		const every = Math.max(Math.floor(free / remaining * 10) / 10, this.plugin.data.settings.passDays);
		text.createDiv({ text: fit < remaining
			? tr(`Back to back, only ${fit} still fit.`, `一张接一张，也只够 ${fit} 次。`)
			: tr(`Start one every ${every} ${every === 1 ? 'day' : 'days'} to use them all.`, `每 ${every} 天激活一次就能用完。`) });
		return true;
	}

	/** One sentence that answers "when do I have to start the next one?". */
	private paceCallout(parent: HTMLElement, stats: PassStats) {
		const tone = stats.remaining === 0 ? 'good' : stats.cadenceTone;
		const callout = parent.createDiv({ cls: `ap-notice${tone === 'normal' ? '' : ` is-${tone}`}` });
		const text = callout.createDiv();
		if (stats.remaining === 0) {
			text.createEl('strong', { text: tr(`All ${stats.total} uses are recorded.`, `${stats.total} 次已全部记录。`) });
			return;
		}
		if (!stats.deadline || stats.daysToDeadline === null) {
			// The deadline is set right here, the same field as in the first form, instead of in settings.
			text.appendText(tr('Add the deadline to see whether you can use them all: ', '填上截止时间，就能看出能不能全部用完：'));
			const input = text.createEl('input', { type: 'datetime-local', cls: 'pc-deadline-input pc-inline-deadline', attr: { 'aria-label': tr('Deadline', '截止时间') } });
			input.addEventListener('change', () => {
				const parsed = input.value ? new Date(input.value) : null;
				if (!parsed || !Number.isFinite(parsed.getTime())) return;
				applySetting(this.plugin.data.settings, 'deadline', toLocalIso(parsed));
				void this.plugin.save();
			});
			return;
		}
		text.createEl('strong', { text: tr('On pace. ', '节奏正常。') });
		if (stats.latestNextActivation) {
			text.appendText(tr(`To use all ${stats.remaining} before the deadline, start the next one by `, `要在截止前用完剩下的 ${stats.remaining} 次，下一张最晚在 `));
			text.createEl('strong', { cls: 'pc-date', text: formatDateTime(stats.latestNextActivation) });
			text.appendText(tr('.', ' 激活。'));
		}
		if (stats.daysPerUse !== null) text.createDiv({ cls: 'ap-cap', text: tr(`${stats.daysPerUse.toFixed(1)} days per use left`, `平均每次还有 ${stats.daysPerUse.toFixed(1)} 天`) });
	}
}

class RecordModal extends Modal {
	/** Pass a record to edit it instead of recording a new activation. */
	constructor(app: App, private plugin: PassCountdownPlugin, private editing?: PassRecord) {
		super(app);
	}

	onOpen() {
		const { contentEl, modalEl } = this;
		const { settings } = this.plugin.data;
		const stats = this.plugin.stats();
		const editing = this.editing;
		modalEl.addClass('pass-countdown-modal', 'ap', 'ap-modal');
		const position = editing ? sortRecords(this.plugin.shownRecords()).findIndex(record => record.id === editing.id) + 1 : stats.used + 1;
		this.setTitle(editing ? tr('Edit activation', '编辑激活记录') : tr('Record activation', '记录激活'));
		contentEl.createDiv({ cls: 'ap-modal-kicker', text: `${settings.passName} · #${position}` });

		if (!editing && stats.remaining <= 0) {
			contentEl.createDiv({ cls: 'ap-notice is-danger', text: tr(`All ${stats.total} uses are recorded.`, `${stats.total} 次已全部记录。`) });
			return;
		}

		let when = (editing && parseDate(editing.activatedAt)) || new Date();
		let label = editing?.label ?? '';
		let note = editing?.note ?? '';
		const passMs = () => {
			const start = editing ? parseDate(editing.activatedAt) : null;
			const end = editing ? parseDate(editing.expiresAt) : null;
			return start && end ? end.getTime() - start.getTime() : settings.passDays * MS_DAY;
		};

		new Setting(contentEl)
			.setName(tr('Activated at', '激活时间'))
			.setDesc(tr('Your local time.', '本机当地时间。'))
			.addText(text => {
				text.inputEl.type = 'datetime-local';
				text.setValue(toLocalInput(when)).onChange(value => {
					const parsed = fromLocalInput(value, when);
					if (parsed) { when = parsed; update(); }
				});
			});

		// Show the result before saving: when this pass ends and how many are left after it.
		const preview = contentEl.createDiv({ cls: 'ap-card is-flat pc-preview' });
		const endCol = preview.createDiv();
		endCol.createDiv({ cls: 'ap-cap', text: tr('This pass will end', '这张的到期时间') });
		const endValue = endCol.createDiv({ cls: 'pc-preview-value ap-num pc-date' });
		const leftCol = preview.createDiv({ cls: 'pc-preview-right' });
		leftCol.createDiv({ cls: 'ap-cap', text: editing ? tr('Left', '剩余') : tr('After this', '记完后') });
		const after = editing ? stats.remaining : stats.remaining - 1;
		leftCol.createDiv({ cls: 'pc-preview-value ap-num', text: tr(`${after} left`, `剩 ${after} 次`) });
		const warning = contentEl.createDiv({ cls: 'ap-notice is-warn pc-overlap' });

		const update = () => {
			const end = new Date(when.getTime() + passMs());
			endValue.setText(formatDateTime(end));
			const overlap = overlappingRecords(this.plugin.shownRecords(), when, end, editing?.id);
			warning.toggle(overlap.length > 0);
			warning.setText(overlap.length > 0
				? tr(`This would overlap ${overlap.length === 1 ? 'another pass' : `${overlap.length} other passes`}. Check before activating another one.`, `会和另外 ${overlap.length} 张的使用时间重叠。再激活之前先确认一下。`)
				: '');
		};

		new Setting(contentEl)
			.setName(tr('Label', '标签'))
			.setDesc(tr('Optional, such as the last characters of the code. Do not store the full code.', '可不填，比如兑换码末几位。不要存完整的码。'))
			.addText(text => text.setValue(label).onChange(value => { label = value; }));
		new Setting(contentEl)
			.setName(tr('Note', '备注'))
			.addText(text => text.setValue(note).onChange(value => { note = value; }));
		update();

		const foot = contentEl.createDiv({ cls: 'ap-modal-foot' });
		foot.createDiv({ cls: 'ap-foot-note', text: editing ? tr('The pass keeps its length.', '有效时长不变。') : tr(`Ends ${settings.passDays} ${settings.passDays === 1 ? 'day' : 'days'} after activation.`, `激活后 ${settings.passDays} 天到期。`) });
		const cancel = foot.createEl('button', { text: tr('Cancel', '取消') });
		cancel.onclick = () => this.close();
		const save = foot.createEl('button', { text: tr('Save', '保存'), cls: 'mod-cta' });
		save.onclick = async () => {
			save.disabled = true;
			if (editing) {
				await this.plugin.updateRecord(editRecord(editing, when, label, note));
				new Notice(tr('Saved.', '已保存。'));
			} else {
				await this.plugin.addRecord(createRecord(settings, when, label, note, new Date(), newId()));
				const left = this.plugin.stats().remaining;
				new Notice(tr(`Recorded. ${left} left.`, `已记录，还剩 ${left} 次。`));
			}
			this.close();
		};
	}

	onClose() { this.contentEl.empty(); }
}

/** A compact pass card inside a note, from a `pass-countdown` code block. */
class PassEmbed extends MarkdownRenderChild {
	private readonly render = () => this.draw();

	constructor(containerEl: HTMLElement, private plugin: PassCountdownPlugin) {
		super(containerEl);
	}

	onload() {
		this.plugin.embeds.add(this.render);
		this.draw();
	}

	onunload() {
		this.plugin.embeds.delete(this.render);
	}

	private draw() {
		const el = this.containerEl;
		el.empty();
		const { settings } = this.plugin.data;
		el.addClass('pass-countdown', 'pc-embed', 'ap');
		applyLook(el, settings);
		if (this.plugin.needsSetup()) {
			const card = el.createDiv({ cls: 'ap-card pc-embed-setup' });
			card.createDiv({ cls: 'ap-muted', text: tr('No pass set up yet.', '还没有设置票。') });
			card.createEl('button', { text: tr('Set up in the panel', '去面板设置') }).onclick = () => void this.plugin.activateView();
			return;
		}
		const stats = this.plugin.stats();
		const card = el.createDiv({ cls: 'ap-card pc-left' });
		const top = card.createDiv({ cls: 'pc-embed-top' });
		top.createDiv({ cls: 'ap-eyebrow', text: settings.passName });
		top.createSpan(statePill(stats));
		leftCard(card, stats);
		const lines = card.createDiv({ cls: 'pc-embed-lines' });
		if (stats.activeEndsAt) {
			const left = formatDuration(stats.activeEndsAt.getTime() - Date.now());
			const ends = formatShort(stats.activeEndsAt);
			const line = lines.createDiv();
			if (isZh()) appendDate(line, ends, `当前这张还剩 ${left}，`, ' 到期');
			else appendDate(line, ends, `Current pass: ${left} left, ends `);
		}
		if (stats.remaining > 0 && stats.daysToDeadline !== null && stats.daysToDeadline > 0) {
			const tight = stats.fitBeforeDeadline !== null && stats.fitBeforeDeadline < stats.remaining;
			const next = stats.latestNextActivation ? formatShort(stats.latestNextActivation) : '';
			const line = lines.createDiv({ cls: tight ? 'pc-embed-warn' : 'ap-muted' });
			if (tight) line.setText(tr(`Only ${stats.fitBeforeDeadline} of ${stats.remaining} can still start before the deadline.`, `剩下 ${stats.remaining} 次，截止前只来得及激活 ${stats.fitBeforeDeadline} 次。`));
			else if (next) appendDate(line, next, tr('Start the next one by ', '下一张最晚 '), tr('.', ' 激活。'));
		}
		const value = computeValue(settings, stats, this.plugin.shownRecords());
		if (value) lines.createDiv({ cls: 'ap-muted', text: valueLine(settings, value) });
	}
}

class ImportModal extends Modal {
	constructor(app: App, private plugin: PassCountdownPlugin) {
		super(app);
	}

	onOpen() {
		this.setTitle(tr('Import activations from notes', '从笔记导入激活记录'));
		this.modalEl.addClass('pass-countdown-modal', 'ap', 'ap-modal');
		let folder = '';
		const intro = this.contentEl.createEl('p');
		const [startField, endField, idField] = FRONTMATTER_FIELDS;
		intro.appendText(tr('Reads notes in the folder whose frontmatter has ', '读取文件夹里属性含 '));
		intro.createEl('code', { text: startField });
		intro.appendText(tr(' (and optionally ', '的笔记（可选 '));
		intro.createEl('code', { text: endField });
		intro.appendText(tr(', ', '、'));
		intro.createEl('code', { text: idField });
		intro.appendText(tr('). Notes already imported are skipped.', '）。已导入的会跳过。'));
		new Setting(this.contentEl)
			.setName(tr('Folder', '文件夹'))
			.addText(text => text.setPlaceholder('Activations').onChange(value => { folder = value.trim(); }));
		new Setting(this.contentEl)
			.addButton(button => button.setButtonText(tr('Import', '导入')).setCta().onClick(async () => {
				if (!folder) return;
				const added = await this.plugin.importFromFolder(folder);
				if (added === null) {
					new Notice(tr(`Folder not found: ${folder}`, `找不到文件夹：${folder}`));
					return;
				}
				new Notice(tr(`Imported ${added} record(s).`, `导入了 ${added} 条记录。`));
				this.close();
			}));
	}

	onClose() { this.contentEl.empty(); }
}

type SettingKey = keyof PassSettings;

/** Signature layer: serif numbers and the optional journal look, as classes on a panel's root. */
function applyLook(el: HTMLElement, settings: PassSettings): void {
	el.toggleClass('ap-signed', settings.serifNumbers);
	el.toggleClass('ap-look-journal', settings.look === 'journal');
}

class PassCountdownSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: PassCountdownPlugin) {
		super(app, plugin);
		this.containerEl.addClass('pc-settings', 'ap', 'ap-settings');
		plugin.register(() => this.hide());
	}

	private stopGroups: (() => void) | null = null;

	/** Marks group edges while the tab is open; started on every display, stopped on hide and unload. */
	private watchGroups(): void {
		if (this.stopGroups) return;
		this.stopGroups = watchSettingGroups(this.containerEl);
	}

	hide(): void {
		this.stopGroups?.();
		this.stopGroups = null;
		super.hide();
	}

	/** Obsidian 1.13+: rendered by Obsidian and indexed by settings search. */
	getSettingDefinitions(): SettingDefinitionItem<SettingKey>[] {
		this.watchGroups();
		return [
			{ name: L.passName(), render: setting => this.renderPassName(setting) },
			{ name: L.totalUses(), control: { type: 'number', key: 'totalUses', min: 1, step: 1, validate: v => (Number.isInteger(v) && v > 0 ? undefined : L.wholeNumber()) } },
			{ name: L.passDays(), desc: L.passDaysDesc(), control: { type: 'number', key: 'passDays', min: 1, step: 'any', validate: v => (v > 0 ? undefined : L.aboveZero()) } },
			{ name: L.deadline(), desc: L.deadlineDesc(), aliases: ['expiry', 'last activation', '截止'], render: setting => this.renderDeadline(setting) },
			{ name: L.deadlineMode(), desc: L.deadlineModeDesc(), control: { type: 'dropdown', key: 'deadlineMode', options: L.deadlineModes() } },
			{
				type: 'group',
				heading: L.price(),
				items: [
					{ name: L.pricePaid(), desc: L.pricePaidDesc(), aliases: ['price', 'cost', '价格', '票价', '回本'], control: { type: 'number', key: 'pricePaid', min: 0, step: 'any' } },
					{ name: L.singlePrice(), desc: L.singlePriceDesc(), aliases: ['break even', 'fare', '单价', '回本'], control: { type: 'number', key: 'singlePrice', min: 0, step: 'any' } },
					{ name: L.currency(), control: { type: 'text', key: 'currency', placeholder: '¥' } }
				]
			},
			{
				type: 'group',
				heading: L.reminders(),
				items: [
					{ name: L.inApp(), desc: L.inAppDesc(), control: { type: 'toggle', key: 'inAppReminders' } },
					{ name: L.leadHours(), desc: L.leadHoursDesc(), control: { type: 'number', key: 'reminderLeadHours', min: 1, step: 1, validate: v => (v > 0 ? undefined : L.aboveZero()) } },
					{ name: L.offsets(), desc: L.offsetsDesc(), aliases: ['ics', 'calendar', '日历'], control: { type: 'text', key: 'reminderOffsets', placeholder: DEFAULT_SETTINGS.reminderOffsets } }
				]
			},
			{
				type: 'group',
				heading: L.look(),
				items: [
					{ name: L.serifNumbers(), desc: L.serifNumbersDesc(), aliases: ['font', 'Didot', '字体', '衬线'], control: { type: 'toggle', key: 'serifNumbers' } },
					{ name: L.lookStyle(), aliases: ['appearance', 'journal', '手账', '外观'], control: { type: 'dropdown', key: 'look', options: L.looks() } }
				]
			},
			{
				type: 'group',
				heading: L.exports(),
				items: [
					{ name: L.icsPath(), desc: L.icsPathDesc(), control: { type: 'text', key: 'icsPath', placeholder: DEFAULT_SETTINGS.icsPath } },
					{ name: L.reportPath(), control: { type: 'text', key: 'reportPath', placeholder: DEFAULT_SETTINGS.reportPath } }
				]
			},
			{ name: L.feedback(), aliases: ['feedback', 'bug', 'issue', '问题', '建议'], render: setting => this.renderFeedback(setting) }
		];
	}

	/** The name gets a wider field than the numbers, so a usual name shows in full. */
	private renderPassName(setting: Setting): void {
		setting.setName(L.passName()).addText(t => {
			t.inputEl.addClass('pc-name-input');
			t.setPlaceholder(DEFAULT_SETTINGS.passName).setValue(this.plugin.data.settings.passName).onChange(v => { void this.setControlValue('passName', v); });
		});
	}

	/** Deadline as a date-and-time picker in local time, stored with the local offset. */
	private renderDeadline(setting: Setting): void {
		const s = this.plugin.data.settings;
		setting.setName(L.deadline()).setDesc(L.deadlineDesc());
		const input = setting.controlEl.createEl('input', { type: 'datetime-local', cls: 'pc-deadline-input' });
		const current = parseDate(s.deadline);
		if (current) input.value = toLocalInput(current);
		input.addEventListener('change', () => {
			const parsed = fromLocalInput(input.value, parseDate(s.deadline));
			this.plugin.startOwnPass();
			applySetting(s, 'deadline', parsed ? toLocalIso(parsed) : '');
			void this.plugin.save();
		});
	}

	/** The last row: report a problem or suggest a feature on GitHub, with only the three versions in the link. */
	private renderFeedback(setting: Setting): void {
		const row = setting.settingEl;
		row.empty();
		row.addClass('pc-feedback');
		const env = { pluginVersion: this.plugin.manifest.version, obsidianVersion: apiVersion, os: platformName(Platform) };
		const link = (label: string, kind: FeedbackKind) => {
			const button = row.createEl('button', { text: label, cls: 'pc-feedback-link', attr: { type: 'button' } });
			button.addEventListener('click', () => { window.open(feedbackUrl('Rexxall/obsidian-pass-countdown', kind, env)); });
		};
		link(L.reportProblem(), 'bug');
		link(L.suggestFeature(), 'feature');
	}

	getControlValue(key: string): unknown {
		return this.plugin.data.settings[key as SettingKey];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (definesPass(key)) this.plugin.startOwnPass();
		applySetting(this.plugin.data.settings, key as SettingKey, value);
		await this.plugin.save();
	}

	/** Fallback for Obsidian versions before 1.13. */
	display(): void {
		this.drawFallback();
	}

	private drawFallback(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.data.settings;
		const set = (key: SettingKey, value: unknown) => {
			const sampleGone = definesPass(key) && this.plugin.startOwnPass();
			applySetting(s, key, value);
			void this.plugin.save();
			if (sampleGone) this.drawFallback();
		};

		new Setting(containerEl).setName(L.passName()).addText(t => {
			t.inputEl.addClass('pc-name-input');
			t.setValue(s.passName).onChange(v => set('passName', v));
		});
		new Setting(containerEl).setName(L.totalUses()).addText(t => {
			t.inputEl.type = 'number';
			t.setValue(String(s.totalUses)).onChange(v => set('totalUses', Number(v)));
		});
		new Setting(containerEl).setName(L.passDays()).setDesc(L.passDaysDesc()).addText(t => {
			t.inputEl.type = 'number';
			t.setValue(String(s.passDays)).onChange(v => set('passDays', Number(v)));
		});
		this.renderDeadline(new Setting(containerEl));
		new Setting(containerEl).setName(L.deadlineMode()).setDesc(L.deadlineModeDesc())
			.addDropdown(d => d.addOptions(L.deadlineModes()).setValue(s.deadlineMode).onChange(v => set('deadlineMode', v)));

		new Setting(containerEl).setName(L.price()).setHeading();
		for (const key of ['pricePaid', 'singlePrice'] as const) {
			new Setting(containerEl).setName(key === 'pricePaid' ? L.pricePaid() : L.singlePrice()).setDesc(key === 'pricePaid' ? L.pricePaidDesc() : L.singlePriceDesc()).addText(t => {
				t.inputEl.type = 'number';
				t.setValue(s[key] ? String(s[key]) : '').onChange(v => set(key, Number(v)));
			});
		}
		new Setting(containerEl).setName(L.currency()).addText(t => t.setPlaceholder('¥').setValue(s.currency).onChange(v => set('currency', v)));

		new Setting(containerEl).setName(L.reminders()).setHeading();
		new Setting(containerEl).setName(L.inApp()).setDesc(L.inAppDesc())
			.addToggle(t => t.setValue(s.inAppReminders).onChange(v => set('inAppReminders', v)));
		new Setting(containerEl).setName(L.leadHours()).setDesc(L.leadHoursDesc()).addText(t => {
			t.inputEl.type = 'number';
			t.setValue(String(s.reminderLeadHours)).onChange(v => set('reminderLeadHours', Number(v)));
		});
		new Setting(containerEl).setName(L.offsets()).setDesc(L.offsetsDesc())
			.addText(t => t.setValue(s.reminderOffsets).onChange(v => set('reminderOffsets', v)));

		new Setting(containerEl).setName(L.look()).setHeading();
		new Setting(containerEl).setName(L.serifNumbers()).setDesc(L.serifNumbersDesc())
			.addToggle(t => t.setValue(s.serifNumbers).onChange(v => set('serifNumbers', v)));
		new Setting(containerEl).setName(L.lookStyle())
			.addDropdown(d => d.addOptions(L.looks()).setValue(s.look).onChange(v => set('look', v)));

		new Setting(containerEl).setName(L.exports()).setHeading();
		new Setting(containerEl).setName(L.icsPath()).setDesc(L.icsPathDesc()).addText(t => t.setValue(s.icsPath).onChange(v => set('icsPath', v)));
		new Setting(containerEl).setName(L.reportPath()).addText(t => t.setValue(s.reportPath).onChange(v => set('reportPath', v)));
		this.renderFeedback(new Setting(containerEl));
		this.watchGroups();
	}
}

/** Setting labels, read each time the tab is drawn so a language change shows on the next open. */
const L = {
	passName: () => tr('Pass name', '名称'),
	feedback: () => tr('Feedback', '反馈'),
	reportProblem: () => tr('Report a problem', '报告问题'),
	suggestFeature: () => tr('Suggest a feature', '功能建议'),
	totalUses: () => tr('Total uses', '总次数'),
	passDays: () => tr('Days per pass', '每张有效天数'),
	passDaysDesc: () => tr('New records only; existing ones keep their end time.', '只影响新记录，已有记录的到期时间不变。'),
	deadline: () => tr('Deadline', '截止时间'),
	deadlineDesc: () => tr('Your local time. Empty means no deadline.', '本机当地时间。留空表示没有截止。'),
	price: () => tr('Price', '票价'),
	pricePaid: () => tr('Price paid', '买这套花了'),
	pricePaidDesc: () => tr('For all uses together. Shows the cost of each use and each day, and what would expire unused.', '全部次数一共的价钱。用来算每次、每天摊多少，以及用不完会作废多少。'),
	singlePrice: () => tr('Price per use without it', '不用这套时每次花'),
	singlePriceDesc: () => tr('A single fare or drop-in visit. Shows at which use the set pays for itself.', '比如单程票价、单次入场费。用来算第几次回本。'),
	currency: () => tr('Currency symbol', '货币符号'),
	deadlineMode: () => tr('The deadline is', '截止时间指的是'),
	deadlineModeDesc: () => tr('Most prepaid codes count as used once activated, so the default is the last moment to activate.', '多数预付码一激活就算用掉，所以默认是“最后可激活时刻”。'),
	deadlineModes: () => ({ activate: tr('The last moment to activate', '最后可激活时刻'), finish: tr('When every pass must have ended', '必须全部用完的时刻') }),
	wholeNumber: () => tr('Enter a whole number above 0.', '请填大于 0 的整数。'),
	aboveZero: () => tr('Enter a number above 0.', '请填大于 0 的数。'),
	reminders: () => tr('Reminders', '提醒'),
	inApp: () => tr('Remind me in Obsidian', '在 Obsidian 里提醒'),
	inAppDesc: () => tr('Show a notice once when the current pass is about to end, and when the latest start that still fits every pass is near.', '当前这张快到期、或快到下一张的最晚激活时间时，各弹一次提示。'),
	leadHours: () => tr('Hours ahead', '提前小时数'),
	leadHoursDesc: () => tr('How early the notice appears.', '提示提前多久出现。'),
	offsets: () => tr('Calendar alerts before the end', '日历提前提醒'),
	offsetsDesc: () => tr('Minutes, comma separated. Used in the .ics export.', '分钟数，用逗号隔开，用于导出的 .ics。'),
	look: () => tr('Look', '外观'),
	serifNumbers: () => tr('Numbers in serif', '数字用衬线'),
	lookStyle: () => tr('Look', '外观'),
	looks: () => ({ standard: tr('Standard', '标准'), journal: tr('Journal', '手账') }),
	serifNumbersDesc: () => tr('The big countdown number in Didot italic; Georgia where Didot is not installed.', '倒计时的大数字用 Didot 斜体；没装 Didot 的系统用 Georgia。'),
	exports: () => tr('Exports', '导出'),
	icsPath: () => tr('Calendar file', '日历文件'),
	icsPathDesc: () => tr('Where the .ics export is saved.', '.ics 保存的位置。'),
	reportPath: () => tr('Report note', '报告笔记')
};

/** Status of the whole pass set, for the panel header and the note card. */
function statePill(stats: PassStats): { cls: string; text: string } {
	if (stats.remaining === 0) return { cls: 'ap-pill', text: tr('All used', '已用完') };
	if (stats.active) return { cls: 'ap-pill is-good', text: tr('Active', '使用中') };
	if (stats.daysToDeadline !== null && stats.daysToDeadline <= 0) return { cls: 'ap-pill is-danger', text: tr('Deadline passed', '已过截止') };
	return { cls: 'ap-pill', text: tr('Not active', '未在使用') };
}

/** The big count left, a meter for it and one line of context; shared by the panel and the note card. */
function leftCard(card: HTMLElement, stats: PassStats) {
	const big = card.createDiv({ cls: 'pc-count' });
	big.createSpan({ cls: 'ap-big pc-big-value ap-sig-num', text: String(stats.remaining) });
	big.createSpan({ cls: 'pc-of', text: tr(`of ${stats.total} left`, `次剩余，共 ${stats.total} 次`) });
	const meter = card.createDiv({ cls: 'ap-meter' });
	meter.createDiv({ cls: 'ap-meter-fill' }).setCssProps({ '--ap-value': `${stats.total ? Math.min(Math.max(stats.remaining / stats.total, 0), 1) * 100 : 0}%` });
	const split = card.createDiv({ cls: 'ap-split' });
	split.createSpan({ text: tr(`${stats.used} used`, `已用 ${stats.used} 次`) });
	const last = split.createSpan();
	if (stats.deadline) appendDate(last, formatDate(stats.deadline), tr('Last activation ', '最晚激活 '));
	else last.setText(tr('No deadline set', '未设截止时间'));
}

function asText(value: unknown): string {
	return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

/** Store a value only when it is valid; empty text falls back to the default. */
function applySetting(s: PassSettings, key: SettingKey, value: unknown) {
	switch (key) {
		case 'totalUses': { const n = Math.floor(Number(value)); if (n > 0) s.totalUses = n; break; }
		case 'passDays': { const n = Number(value); if (n > 0) s.passDays = n; break; }
		case 'reminderLeadHours': { const n = Number(value); if (n > 0) s.reminderLeadHours = n; break; }
		case 'deadline': { const v = asText(value).trim(); if (!v || parseDate(v)) s.deadline = v; break; }
		case 'inAppReminders': s.inAppReminders = value === true; break;
		case 'serifNumbers': s.serifNumbers = value === true; break;
		case 'look': s.look = value === 'journal' ? 'journal' : 'standard'; break;
		case 'deadlineMode': s.deadlineMode = value === 'finish' ? 'finish' : 'activate'; break;
		case 'reminderOffsets': s.reminderOffsets = asText(value); break;
		case 'pricePaid': case 'singlePrice': { const n = Number(value); s[key] = Number.isFinite(n) && n > 0 ? n : 0; break; }
		case 'currency': s.currency = asText(value).trim(); break;
		case 'configured': s.configured = value === true; break;
		case 'passName': case 'icsPath': case 'reportPath': s[key] = asText(value).trim() || DEFAULT_SETTINGS[key]; break;
	}
}

/** "2 more to break even · ¥490 a use · ¥70 a day", or the saving once it has paid off. */
function valueLine(settings: PassSettings, value: PassValue): string {
	const money = (n: number) => formatMoney(n, settings.currency, getLanguage());
	const parts: string[] = [];
	if (value.toBreakEven !== null && !value.neverBreaksEven) {
		parts.push(value.toBreakEven > 0
			? tr(`${value.toBreakEven} more to break even`, `再用 ${value.toBreakEven} 次回本`)
			: tr(`Paid off, ${money(Math.max(value.saved ?? 0, 0))} saved`, `已回本，省了 ${money(Math.max(value.saved ?? 0, 0))}`));
	}
	parts.push(tr(`${money(value.perUse)} a use`, `每次 ${money(value.perUse)}`));
	parts.push(tr(`${money(value.perDay)} a day`, `每天 ${money(value.perDay)}`));
	return parts.join(' · ');
}

/** Punched ticket: one hole per use, punched when used, struck through when it can no longer start; the break-even hole is ringed. */
function valueCard(card: HTMLElement, settings: PassSettings, stats: PassStats, value: PassValue) {
	const money = (n: number) => formatMoney(n, settings.currency, getLanguage());
	const head = card.createDiv({ cls: 'pc-value-head' });
	head.createDiv({ cls: 'ap-eyebrow pc-value-title', text: tr('Ticket', '票面') });
	head.createDiv({ cls: 'pc-value-price ap-num', text: money(settings.pricePaid) });
	const breakEven = value.breakEvenAt !== null && !value.neverBreaksEven ? value.breakEvenAt - 1 : -1;
	// One state per hole only when the holes are drawn; a big pass is a strip and needs no list of thousands.
	if (stats.total <= 64) {
		const states = holeStates(stats, value);
		const holes = card.createDiv({ cls: 'pc-holes', attr: { role: 'img', 'aria-label': tr(`${stats.used} of ${stats.total} used`, `已用 ${stats.used} / ${stats.total}`) } });
		states.forEach((state, i) => holes.createSpan({ cls: `pc-hole is-${state}${i === breakEven ? ' is-break-even' : ''}` }));
	} else {
		// Too many holes for a side panel: the same three states as one strip.
		const strip = card.createDiv({ cls: 'pc-strip', attr: { 'aria-hidden': 'true' } });
		const share = (n: number) => `${(n / stats.total) * 100}%`;
		strip.createDiv({ cls: 'pc-strip-used' }).setCssProps({ '--pc-w': share(stats.used) });
		strip.createDiv({ cls: 'pc-strip-left' }).setCssProps({ '--pc-w': share(stats.total - stats.used - value.expiring) });
		strip.createDiv({ cls: 'pc-strip-expiring' }).setCssProps({ '--pc-w': share(value.expiring) });
		if (breakEven >= 0) strip.createDiv({ cls: 'pc-strip-mark' }).setCssProps({ '--pc-at': share(breakEven + 0.5) });
	}
	card.createDiv({ cls: 'pc-value-line', text: valueLine(settings, value) });
	if (value.neverBreaksEven) card.createDiv({ cls: 'ap-cap', text: value.shortOfDeadline
		? tr('Not enough uses fit before the deadline to beat paying each time.', '截止前用不到回本的次数，比每次单买贵。')
		: tr('Even using all of them costs more than paying each time.', '就算全部用完，也比每次单买贵。') });
	if (value.expiring > 0) card.createDiv({ cls: 'pc-value-warn', text: tr(`At least ${value.expiring} would expire unused, ${money(value.expiringValue)} of the price.`, `截止前至少用不完 ${value.expiring} 次，${money(value.expiringValue)} 会作废。`) });
	else card.createDiv({ cls: 'ap-cap', text: tr(`${money(value.leftValue)} of the price still to use`, `还有 ${money(value.leftValue)} 没用`) });
}

/** First run: ask for the pass in the panel, with a date picker in local time; the price is optional. */
function setupCard(parent: HTMLElement, plugin: PassCountdownPlugin) {
	const s = plugin.data.settings;
	const card = parent.createDiv({ cls: 'ap-card pc-setup' });
	const mark = card.createDiv({ cls: 'pc-setup-mark', attr: { 'aria-hidden': 'true' } });
	setIcon(mark, 'ticket');
	card.createDiv({ cls: 'pc-setup-title', text: tr('What pass are you counting?', '要倒数哪一套票？') });
	const form = card.createDiv({ cls: 'ap-group pc-setup-form' });
	const field = (label: string, input: HTMLInputElement) => {
		const row = form.createEl('label', { cls: 'ap-row pc-setup-row' });
		row.createSpan({ cls: 'ap-row-title', text: label });
		row.appendChild(input);
		return input;
	};
	const make = (type: string, value: string, placeholder = '', attrs: Record<string, string> = {}) => createEl('input', { type, value, placeholder, attr: attrs, cls: 'pc-setup-input' });
	const name = field(tr('Name', '名称'), make('text', '', tr('e.g. 11-ride bus coupons', '比如：公交 11 次回数券')));
	const total = field(tr('Uses', '总次数'), make('number', String(s.totalUses), '', { min: '1', step: '1', inputmode: 'numeric' }));
	const days = field(tr('Days each', '每次有效天数'), make('number', String(s.passDays), '', { min: '1', step: 'any', inputmode: 'decimal' }));
	const deadline = field(tr('Activate by', '最晚激活'), make('datetime-local', ''));
	const price = field(tr('Price paid', '买这套花了'), make('number', '', tr('optional', '可不填'), { min: '0', step: 'any', inputmode: 'decimal' }));
	const single = field(tr('Each use without it', '不用它每次花'), make('number', '', tr('optional', '可不填'), { min: '0', step: 'any', inputmode: 'decimal' }));
	const actions = card.createDiv({ cls: 'ap-actions pc-setup-actions' });
	const start = actions.createEl('button', { text: tr('Start counting', '开始倒数'), cls: 'mod-cta ap-wide' });
	start.onclick = async () => {
		const when = deadline.value ? new Date(deadline.value) : null;
		const uses = Math.floor(Number(total.value));
		const length = Number(days.value);
		if (!(uses > 0) || !(length > 0)) {
			new Notice(tr('Enter the number of uses and days each, both above 0.', '请填大于 0 的总次数和天数。'));
			return;
		}
		start.disabled = true;
		await plugin.setUp({
			passName: name.value.trim() || tr('My pass', '我的票'),
			totalUses: uses,
			passDays: length,
			deadline: when && Number.isFinite(when.getTime()) ? toLocalIso(when) : '',
			pricePaid: Math.max(0, Number(price.value) || 0),
			singlePrice: Math.max(0, Number(single.value) || 0)
		});
	};
	actions.createEl('button', { text: tr('Load a sample', '先看示例'), cls: 'pc-load-sample' }).onclick = () => void plugin.loadSample();
	// Enter in any field starts counting, but not while an input method is still composing (Chinese, Japanese).
	form.addEventListener('keydown', event => {
		if (event.key === 'Enter' && !event.isComposing) start.click();
	});
}

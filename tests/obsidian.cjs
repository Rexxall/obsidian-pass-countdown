// Only the parts used by the folder import and export tests.
module.exports = {
	Plugin: class { constructor(app) { this.app = app; } },
	PluginSettingTab: class {},
	ItemView: class {},
	MarkdownRenderChild: class {},
	Modal: class {},
	Notice: class {},
	TFile: class {},
	Vault: { recurseChildren: (folder, visit) => folder.children.forEach(visit) },
	normalizePath: path => path,
	getLanguage: () => 'en'
};

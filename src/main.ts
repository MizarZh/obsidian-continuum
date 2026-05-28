import {Plugin, TAbstractFile} from "obsidian";
import {ContinuumSettingTab, DEFAULT_SETTINGS} from "./settings";
import {ContinuumSettings} from "./types";
import {CONTINUUM_VIEW_TYPE, ContinuumView} from "./view";

export default class ContinuumPlugin extends Plugin {
	settings: ContinuumSettings;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registerView(
			CONTINUUM_VIEW_TYPE,
			(leaf) => new ContinuumView(leaf, this),
		);

		this.addRibbonIcon("notebook-pen", "Open continuum", () => {
			void this.activateView();
		});

		this.addCommand({
			id: "open-continuum",
			name: "Open memo timeline",
			callback: () => {
				void this.activateView();
			},
		});

		this.addSettingTab(new ContinuumSettingTab(this.app, this));
		this.registerVaultRefreshEvents();
	}

	onunload(): void {}

	async activateView(): Promise<void> {
		const existingLeaves = this.app.workspace.getLeavesOfType(CONTINUUM_VIEW_TYPE);
		const existingLeaf = existingLeaves[0];

		if (existingLeaf) {
			await this.app.workspace.revealLeaf(existingLeaf);
			return;
		}

		const leaf = this.app.workspace.getLeaf("tab");
		await leaf.setViewState({
			type: CONTINUUM_VIEW_TYPE,
			active: true,
		});
		await this.app.workspace.revealLeaf(leaf);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<ContinuumSettings>);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.refreshViews();
	}

	refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(CONTINUUM_VIEW_TYPE)) {
			const view = leaf.view;
			if (view instanceof ContinuumView) {
				view.requestRefresh();
			}
		}
	}

	private registerVaultRefreshEvents(): void {
		const refresh = (file: TAbstractFile): void => {
			if (file.path.endsWith(".md")) {
				this.refreshViews();
			}
		};

		this.registerEvent(this.app.vault.on("create", refresh));
		this.registerEvent(this.app.vault.on("modify", refresh));
		this.registerEvent(this.app.vault.on("delete", refresh));
		this.registerEvent(this.app.vault.on("rename", refresh));
	}
}

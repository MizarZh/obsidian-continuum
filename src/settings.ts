import {AbstractInputSuggest, App, PluginSettingTab, Setting, TFolder} from "obsidian";
import ContinuumPlugin from "./main";
import {ContinuumSettings, StorageMode, WriteMode} from "./types";

export const DEFAULT_SETTINGS: ContinuumSettings = {
	notesFolder: "",
	storageMode: "mixed",
	writeMode: "daily-heading",
	dailyFilenameFormat: "YYYY-MM-DD",
	datetimeFilenameFormat: "YYYY-MM-DDTHH-mm-ss+ZZ-ZZ",
	headingTimePattern: "## HH:mm:ss",
	sortOrder: "newest-first",
	limit: 200,
	stickyComposer: true,
	contentWidth: 760,
	sidebarWidth: 250,
};

export class ContinuumSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly plugin: ContinuumPlugin) {
		super(app, plugin);
	}

	display(): void {
		const {containerEl} = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Memo timeline")
			.setHeading();

		new Setting(containerEl)
			.setName("Notes folder")
			.setDesc("Read and write memos in this vault folder. Leave empty to use the whole vault.")
			.addText((text) => {
				text
					.setPlaceholder("Continuum")
					.setValue(this.plugin.settings.notesFolder)
					.onChange(async (value) => {
						this.plugin.settings.notesFolder = value.trim();
						await this.plugin.saveSettings();
					});

				new FolderSuggest(this.app, text.inputEl);
			});

		new Setting(containerEl)
			.setName("Read format")
			.setDesc("Choose which Markdown layout to scan.")
			.addDropdown((dropdown) => dropdown
				.addOption("mixed", "Mixed")
				.addOption("daily-heading", "Daily file with headings")
				.addOption("datetime-file", "Date-time file")
				.setValue(this.plugin.settings.storageMode)
				.onChange(async (value) => {
					this.plugin.settings.storageMode = value as StorageMode;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Write format")
			.setDesc("Choose where new memos from the composer are saved.")
			.addDropdown((dropdown) => dropdown
				.addOption("daily-heading", "Daily file with headings")
				.addOption("datetime-file", "Date-time file")
				.setValue(this.plugin.settings.writeMode)
				.onChange(async (value) => {
					this.plugin.settings.writeMode = value as WriteMode;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Sort order")
			.setDesc("Control the feed order.")
			.addDropdown((dropdown) => dropdown
				.addOption("newest-first", "Newest first")
				.addOption("oldest-first", "Oldest first")
				.setValue(this.plugin.settings.sortOrder)
				.onChange(async (value) => {
					this.plugin.settings.sortOrder = value === "oldest-first" ? "oldest-first" : "newest-first";
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Memo limit")
			.setDesc("Maximum number of memos to render.")
			.addText((text) => text
				.setPlaceholder("200")
				.setValue(String(this.plugin.settings.limit))
				.onChange(async (value) => {
					const limit = Number(value);
					if (Number.isInteger(limit) && limit > 0) {
						this.plugin.settings.limit = Math.min(limit, 2000);
						await this.plugin.saveSettings();
					}
				}));

		new Setting(containerEl)
			.setName("Pin composer")
			.setDesc("Keep the memo composer fixed at the top while scrolling.")
			.addToggle((toggle) => toggle
				.setValue(this.plugin.settings.stickyComposer)
				.onChange(async (value) => {
					this.plugin.settings.stickyComposer = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Content width")
			.setDesc("Maximum width of the memo column in pixels.")
			.addSlider((slider) => slider
				.setLimits(520, 1200, 20)
				.setDynamicTooltip()
				.setValue(this.plugin.settings.contentWidth)
				.onChange(async (value) => {
					this.plugin.settings.contentWidth = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Sidebar width")
			.setDesc("Width of the calendar and tags column in pixels.")
			.addSlider((slider) => slider
				.setLimits(180, 360, 10)
				.setDynamicTooltip()
				.setValue(this.plugin.settings.sidebarWidth)
				.onChange(async (value) => {
					this.plugin.settings.sidebarWidth = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Daily filename format")
			.setDesc("Currently fixed to yyyy-mm-dd.")
			.addText((text) => text
				.setDisabled(true)
				.setValue(this.plugin.settings.dailyFilenameFormat));

		new Setting(containerEl)
			.setName("Date-time filename format")
			.setDesc("Currently fixed to yyyy-mm-ddThh-mm-ss+zz-zz.")
			.addText((text) => text
				.setDisabled(true)
				.setValue(this.plugin.settings.datetimeFilenameFormat));
	}
}

class FolderSuggest extends AbstractInputSuggest<TFolder> {
	private readonly textInputEl: HTMLInputElement;

	constructor(app: App, inputEl: HTMLInputElement) {
		super(app, inputEl);
		this.textInputEl = inputEl;
	}

	protected getSuggestions(query: string): TFolder[] {
		const normalizedQuery = query.trim().toLowerCase();
		return this.app.vault
			.getAllFolders(true)
			.filter((folder) => {
				const path = folder.isRoot() ? "/" : folder.path;
				return !normalizedQuery || path.toLowerCase().includes(normalizedQuery);
			});
	}

	renderSuggestion(folder: TFolder, el: HTMLElement): void {
		el.setText(folder.isRoot() ? "/" : folder.path);
	}

	selectSuggestion(folder: TFolder): void {
		this.setValue(folder.isRoot() ? "" : folder.path);
		this.textInputEl.trigger("input");
		this.close();
	}
}

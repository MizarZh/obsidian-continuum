import {ItemView, MarkdownRenderer, Notice, TFile, WorkspaceLeaf, debounce, setIcon} from "obsidian";
import ContinuumPlugin from "./main";
import {ContinuumMemo} from "./types";
import {NoteSource} from "./store/note-source";
import {MemoWriter} from "./store/writer";

export const CONTINUUM_VIEW_TYPE = "continuum-view";

export class ContinuumView extends ItemView {
	private feedEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private textareaEl: HTMLTextAreaElement | null = null;
	private readonly debouncedRefresh: () => void;

	constructor(leaf: WorkspaceLeaf, private readonly plugin: ContinuumPlugin) {
		super(leaf);
		this.debouncedRefresh = debounce(() => {
			void this.refresh();
		}, 250, true);
	}

	getViewType(): string {
		return CONTINUUM_VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Continuum";
	}

	getIcon(): string {
		return "notebook-pen";
	}

	async onOpen(): Promise<void> {
		this.renderShell();
		await this.refresh();
	}

	async onClose(): Promise<void> {
		this.contentEl.empty();
	}

	requestRefresh(): void {
		this.debouncedRefresh();
	}

	private renderShell(): void {
		this.contentEl.empty();
		this.contentEl.addClass("continuum-view");

		const composerEl = this.contentEl.createDiv({cls: "continuum-composer"});
		this.textareaEl = composerEl.createEl("textarea", {
			cls: "continuum-composer-input",
			attr: {
				placeholder: "Write a memo...",
				rows: "4",
			},
		});

		this.textareaEl.addEventListener("keydown", (event) => {
			if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
				event.preventDefault();
				void this.submitMemo();
			}
		});

		const actionsEl = composerEl.createDiv({cls: "continuum-composer-actions"});
		this.statusEl = actionsEl.createDiv({cls: "continuum-status", text: "Ready"});
		const buttonGroupEl = actionsEl.createDiv({cls: "continuum-composer-buttons"});

		const refreshButtonEl = buttonGroupEl.createEl("button", {
			cls: "clickable-icon continuum-refresh",
			attr: {
				"aria-label": "Refresh memo list",
				type: "button",
			},
		});
		setIcon(refreshButtonEl, "refresh-cw");
		refreshButtonEl.addEventListener("click", () => {
			void this.refresh();
		});

		buttonGroupEl.createEl("button", {
			cls: "mod-cta continuum-submit",
			text: "Save",
		}).addEventListener("click", () => {
			void this.submitMemo();
		});

		this.feedEl = this.contentEl.createDiv({cls: "continuum-feed"});
	}

	private async submitMemo(): Promise<void> {
		const textarea = this.textareaEl;
		if (!textarea) {
			return;
		}

		const content = textarea.value.trim();
		if (!content) {
			new Notice("Write something before saving.");
			return;
		}

		this.setStatus("Saving...");
		try {
			const writer = new MemoWriter(this.app.vault, this.plugin.settings);
			await writer.createMemo(content);
			textarea.value = "";
			await this.refresh();
			this.setStatus("Saved");
		} catch (error) {
			console.error(error);
			new Notice("Could not save memo. See console for details.");
			this.setStatus("Save failed");
		}
	}

	private async refresh(): Promise<void> {
		const feed = this.feedEl;
		if (!feed) {
			return;
		}

		this.setStatus("Loading...");
		try {
			const source = new NoteSource(this.app.vault, this.plugin.settings);
			const memos = await source.loadMemos();
			await this.renderFeed(memos);
			this.setStatus(`${memos.length} memo${memos.length === 1 ? "" : "s"}`);
		} catch (error) {
			console.error(error);
			feed.empty();
			feed.createDiv({cls: "continuum-empty", text: "Could not load memos."});
			this.setStatus("Load failed");
		}
	}

	private async renderFeed(memos: ContinuumMemo[]): Promise<void> {
		const feed = this.feedEl;
		if (!feed) {
			return;
		}

		feed.empty();
		if (memos.length === 0) {
			feed.createDiv({cls: "continuum-empty", text: "No memos found."});
			return;
		}

		for (const memo of memos) {
			const itemEl = feed.createDiv({cls: "continuum-memo"});
			const metaEl = itemEl.createDiv({cls: "continuum-memo-meta"});
			const timeEl = metaEl.createSpan({cls: "continuum-memo-time", text: `${memo.date} ${memo.time}`});
			timeEl.setAttr("title", memo.filePath);

			const metaActionsEl = metaEl.createDiv({cls: "continuum-memo-meta-actions"});
			metaActionsEl.createSpan({cls: "continuum-memo-source", text: memo.sourceFormat === "daily-heading" ? "Daily" : "File"});

			const openButtonEl = metaActionsEl.createEl("button", {
				cls: "clickable-icon continuum-open-source",
				attr: {
					"aria-label": "Open source note",
					type: "button",
				},
			});
			setIcon(openButtonEl, "arrow-up-right");
			openButtonEl.addEventListener("click", () => {
				void this.openMemoSource(memo);
			});

			const bodyEl = itemEl.createDiv({cls: "continuum-memo-body"});
			const file = this.app.vault.getAbstractFileByPath(memo.filePath);
			const sourcePath = file instanceof TFile ? file.path : "";
			await MarkdownRenderer.render(this.app, memo.content, bodyEl, sourcePath, this);
		}
	}

	private async openMemoSource(memo: ContinuumMemo): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(memo.filePath);
		if (!(file instanceof TFile)) {
			new Notice("Source note not found.");
			return;
		}

		if (memo.sourceFormat === "daily-heading" && memo.heading) {
			await this.app.workspace.openLinkText(`${memo.filePath}#${memo.heading}`, memo.filePath, "tab");
			return;
		}

		const leaf = this.app.workspace.getLeaf("tab");
		await leaf.openFile(file, {active: true});
	}

	private setStatus(text: string): void {
		if (this.statusEl) {
			this.statusEl.setText(text);
		}
	}
}

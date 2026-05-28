import {ItemView, MarkdownRenderer, Notice, TFile, WorkspaceLeaf, debounce} from "obsidian";
import {mount, unmount} from "svelte";
import ContinuumPlugin from "./main";
import {ContinuumMemo} from "./types";
import {NoteSource} from "./store/note-source";
import {MemoWriter} from "./store/writer";
import ContinuumApp from "./ui/ContinuumApp.svelte";
import {confirmModal} from "./ui/confirm-modal";

export const CONTINUUM_VIEW_TYPE = "continuum-view";

export class ContinuumView extends ItemView {
	private appComponent: Record<string, unknown> | null = null;
	private refreshApp: (() => void | Promise<void>) | null = null;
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
	}

	async onClose(): Promise<void> {
		this.refreshApp = null;
		if (this.appComponent) {
			unmount(this.appComponent);
			this.appComponent = null;
		}
		this.contentEl.empty();
	}

	requestRefresh(): void {
		this.debouncedRefresh();
	}

	private renderShell(): void {
		this.contentEl.empty();
		this.contentEl.addClass("continuum-view");
		this.applyLayoutSettings();

		this.appComponent = mount(ContinuumApp, {
			target: this.contentEl,
			props: {
				loadMemos: () => this.loadMemos(),
				createMemo: (content: string, date: Date) => this.createMemo(content, date),
				updateMemo: (memo: ContinuumMemo, content: string) => this.updateMemo(memo, content),
				deleteMemo: (memo: ContinuumMemo) => this.deleteMemo(memo),
				confirmDeleteMemo: (memo: ContinuumMemo) => this.confirmDeleteMemo(memo),
				openMemoSource: (memo: ContinuumMemo) => this.openMemoSource(memo),
				renderMarkdown: (containerEl: HTMLElement, memo: ContinuumMemo) => this.renderMarkdown(containerEl, memo),
				registerRefresh: (refresh: (() => void | Promise<void>) | null) => {
					this.refreshApp = refresh;
				},
			},
		}) as Record<string, unknown>;
	}

	private async refresh(): Promise<void> {
		this.applyLayoutSettings();
		if (this.refreshApp) {
			await this.refreshApp();
		}
	}

	private async loadMemos(): Promise<ContinuumMemo[]> {
		this.contentEl.toggleClass("is-composer-sticky", this.plugin.settings.stickyComposer);
		this.applyLayoutSettings();
		const source = new NoteSource(this.app.vault, this.plugin.settings);
		return source.loadMemos();
	}

	private async createMemo(content: string, date: Date): Promise<void> {
		const writer = new MemoWriter(this.app.vault, this.plugin.settings);
		await writer.createMemo(content, date);
	}

	private async updateMemo(memo: ContinuumMemo, content: string): Promise<void> {
		const writer = new MemoWriter(this.app.vault, this.plugin.settings);
		await writer.updateMemo(memo, content);
	}

	private async deleteMemo(memo: ContinuumMemo): Promise<void> {
		const writer = new MemoWriter(this.app.vault, this.plugin.settings);
		await writer.deleteMemo(memo);
	}

	private async confirmDeleteMemo(memo: ContinuumMemo): Promise<boolean> {
		return confirmModal(this.app, {
			title: "Delete memo",
			message: `Delete the memo from ${memo.date} ${memo.time}?`,
			confirmText: "Delete",
			cancelText: "Cancel",
		});
	}

	private async renderMarkdown(containerEl: HTMLElement, memo: ContinuumMemo): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(memo.filePath);
		const sourcePath = file instanceof TFile ? file.path : "";
		await MarkdownRenderer.render(this.app, memo.content, containerEl, sourcePath, this);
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

	private applyLayoutSettings(): void {
		this.contentEl.toggleClass("is-composer-sticky", this.plugin.settings.stickyComposer);
		this.contentEl.style.setProperty("--continuum-max-width", `${this.plugin.settings.contentWidth}px`);
		this.contentEl.style.setProperty("--continuum-sidebar-width", `${this.plugin.settings.sidebarWidth}px`);
	}
}

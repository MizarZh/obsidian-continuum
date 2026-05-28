import {ItemView, MarkdownRenderer, Notice, TFile, WorkspaceLeaf, debounce, setIcon} from "obsidian";
import ContinuumPlugin from "./main";
import {ContinuumMemo} from "./types";
import {NoteSource} from "./store/note-source";
import {MemoWriter} from "./store/writer";

export const CONTINUUM_VIEW_TYPE = "continuum-view";

export class ContinuumView extends ItemView {
	private sidebarEl: HTMLElement | null = null;
	private calendarEl: HTMLElement | null = null;
	private tagsEl: HTMLElement | null = null;
	private feedEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private textareaEl: HTMLTextAreaElement | null = null;
	private composerTimeEl: HTMLInputElement | null = null;
	private allMemos: ContinuumMemo[] = [];
	private selectedDate: string | null = null;
	private selectedTag: string | null = null;
	private calendarMonth = startOfMonth(new Date());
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
		this.contentEl.toggleClass("is-composer-sticky", this.plugin.settings.stickyComposer);
		this.applyLayoutSettings();

		const layoutEl = this.contentEl.createDiv({cls: "continuum-layout"});
		this.sidebarEl = layoutEl.createDiv({cls: "continuum-sidebar"});
		const mainEl = layoutEl.createDiv({cls: "continuum-main"});

		const composerEl = mainEl.createDiv({cls: "continuum-composer"});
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
		const composerMetaEl = actionsEl.createDiv({cls: "continuum-composer-meta"});
		this.statusEl = composerMetaEl.createDiv({cls: "continuum-status", text: "Ready"});
		this.composerTimeEl = composerMetaEl.createEl("input", {
			cls: "continuum-composer-time",
			type: "time",
			attr: {
				step: "1",
				placeholder: "Now",
				"aria-label": "Memo time",
			},
		});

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

		this.feedEl = mainEl.createDiv({cls: "continuum-feed"});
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
			await writer.createMemo(content, this.getComposerDate());
			textarea.value = "";
			if (this.composerTimeEl) {
				this.composerTimeEl.value = "";
			}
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

		this.contentEl.toggleClass("is-composer-sticky", this.plugin.settings.stickyComposer);
		this.applyLayoutSettings();
		this.setStatus("Loading...");
		try {
			const source = new NoteSource(this.app.vault, this.plugin.settings);
			const memos = await source.loadMemos();
			this.allMemos = memos;
			this.renderSidebar();
			await this.renderFilteredFeed();
		} catch (error) {
			console.error(error);
			feed.empty();
			feed.createDiv({cls: "continuum-empty", text: "Could not load memos."});
			this.setStatus("Load failed");
		}
	}

	private renderSidebar(): void {
		const sidebar = this.sidebarEl;
		if (!sidebar) {
			return;
		}

		sidebar.empty();
		this.calendarEl = sidebar.createDiv({cls: "continuum-calendar"});
		this.tagsEl = sidebar.createDiv({cls: "continuum-tags"});

		this.renderCalendar();
		this.renderTags();
	}

	private renderCalendar(): void {
		const calendar = this.calendarEl;
		if (!calendar) {
			return;
		}

		calendar.empty();
		const dateCounts = getDateCounts(this.allMemos);
		const maxDateCount = Math.max(0, ...dateCounts.values());
		const headerEl = calendar.createDiv({cls: "continuum-sidebar-header"});
		headerEl.createDiv({cls: "continuum-sidebar-title", text: formatMonthTitle(this.calendarMonth)});

		const navEl = headerEl.createDiv({cls: "continuum-sidebar-actions"});
		const previousEl = navEl.createEl("button", {
			cls: "clickable-icon continuum-sidebar-icon",
			attr: {
				"aria-label": "Previous month",
				type: "button",
			},
		});
		setIcon(previousEl, "chevron-left");
		previousEl.addEventListener("click", () => {
			this.calendarMonth = addMonths(this.calendarMonth, -1);
			this.renderCalendar();
		});

		const nextEl = navEl.createEl("button", {
			cls: "clickable-icon continuum-sidebar-icon",
			attr: {
				"aria-label": "Next month",
				type: "button",
			},
		});
		setIcon(nextEl, "chevron-right");
		nextEl.addEventListener("click", () => {
			this.calendarMonth = addMonths(this.calendarMonth, 1);
			this.renderCalendar();
		});

		const weekdaysEl = calendar.createDiv({cls: "continuum-calendar-weekdays"});
		for (const weekday of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
			weekdaysEl.createSpan({text: weekday});
		}

		const gridEl = calendar.createDiv({cls: "continuum-calendar-grid"});
		for (const day of getCalendarDays(this.calendarMonth)) {
			const dateKey = formatDateKey(day);
			const isCurrentMonth = day.getMonth() === this.calendarMonth.getMonth();
			const memoCount = dateCounts.get(dateKey) ?? 0;
			const activityLevel = getActivityLevel(memoCount, maxDateCount);
			const isSelected = this.selectedDate === dateKey;
			const dayEl = gridEl.createEl("button", {
				cls: [
					"continuum-calendar-day",
					isCurrentMonth ? "is-current-month" : "is-outside-month",
					activityLevel > 0 ? "has-memo" : "",
					activityLevel > 0 ? `activity-${activityLevel}` : "",
					isSelected ? "is-selected" : "",
				].filter(Boolean).join(" "),
				text: String(day.getDate()),
				attr: {
					type: "button",
					"aria-label": memoCount > 0 ? `${dateKey}, ${memoCount} memo${memoCount === 1 ? "" : "s"}` : dateKey,
					title: memoCount > 0 ? `${dateKey}, ${memoCount} memo${memoCount === 1 ? "" : "s"}` : dateKey,
				},
			});

			dayEl.addEventListener("click", () => {
				this.selectedDate = this.selectedDate === dateKey ? null : dateKey;
				void this.renderFilteredFeed();
				this.renderCalendar();
			});
		}
	}

	private renderTags(): void {
		const tags = this.tagsEl;
		if (!tags) {
			return;
		}

		tags.empty();
		const headerEl = tags.createDiv({cls: "continuum-sidebar-header"});
		headerEl.createDiv({cls: "continuum-sidebar-title", text: "Tags"});

		const tagCounts = getTagCounts(this.allMemos);
		if (tagCounts.length === 0) {
			tags.createDiv({cls: "continuum-sidebar-empty", text: "No tags"});
			return;
		}

		const listEl = tags.createDiv({cls: "continuum-tag-list"});
		for (const [tag, count] of tagCounts) {
			const tagEl = listEl.createEl("button", {
				cls: `tag continuum-tag${this.selectedTag === tag ? " is-selected" : ""}`,
				attr: {
					type: "button",
				},
			});
			tagEl.createSpan({text: `#${tag}`});
			tagEl.createSpan({cls: "continuum-tag-count", text: String(count)});
			tagEl.addEventListener("click", () => {
				this.selectedTag = this.selectedTag === tag ? null : tag;
				void this.renderFilteredFeed();
				this.renderTags();
			});
		}
	}

	private async renderFilteredFeed(): Promise<void> {
		const filteredMemos = this.allMemos.filter((memo) => {
			if (this.selectedDate && memo.date !== this.selectedDate) {
				return false;
			}

			if (this.selectedTag && !extractTags(memo.content).has(this.selectedTag)) {
				return false;
			}

			return true;
		});

		await this.renderFeed(filteredMemos);
		this.setStatus(`${filteredMemos.length} / ${this.allMemos.length} memo${this.allMemos.length === 1 ? "" : "s"}`);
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

			const editButtonEl = metaActionsEl.createEl("button", {
				cls: "clickable-icon continuum-edit-memo",
				attr: {
					"aria-label": "Edit memo",
					type: "button",
				},
			});
			setIcon(editButtonEl, "pencil");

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
			this.registerRenderedTagClicks(bodyEl);

			editButtonEl.addEventListener("click", () => {
				this.renderMemoEditor(memo, bodyEl);
			});
		}
	}

	private renderMemoEditor(memo: ContinuumMemo, bodyEl: HTMLElement): void {
		bodyEl.empty();
		bodyEl.addClass("is-editing");

		const editorEl = bodyEl.createEl("textarea", {
			cls: "continuum-inline-editor",
			attr: {
				rows: "6",
			},
		});
		editorEl.value = memo.content;

		const actionsEl = bodyEl.createDiv({cls: "continuum-inline-editor-actions"});
		actionsEl.createEl("button", {
			cls: "continuum-inline-cancel",
			text: "Cancel",
		}).addEventListener("click", () => {
			void this.renderFilteredFeed();
		});

		actionsEl.createEl("button", {
			cls: "mod-cta continuum-inline-save",
			text: "Save",
		}).addEventListener("click", () => {
			void this.saveMemoEdit(memo, editorEl.value);
		});

		editorEl.addEventListener("keydown", (event) => {
			if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
				event.preventDefault();
				void this.saveMemoEdit(memo, editorEl.value);
			}
		});

		editorEl.focus();
	}

	private registerRenderedTagClicks(bodyEl: HTMLElement): void {
		bodyEl.querySelectorAll<HTMLElement>(".tag").forEach((tagEl) => {
			tagEl.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();

				const tag = normalizeTagText(tagEl.getText());
				if (!tag) {
					return;
				}

				this.selectedTag = this.selectedTag === tag ? null : tag;
				void this.renderFilteredFeed();
				this.renderTags();
			});
		});
	}

	private async saveMemoEdit(memo: ContinuumMemo, content: string): Promise<void> {
		const body = content.trim();
		if (!body) {
			new Notice("Memo cannot be empty.");
			return;
		}

		this.setStatus("Saving edit...");
		try {
			const writer = new MemoWriter(this.app.vault, this.plugin.settings);
			await writer.updateMemo(memo, body);
			await this.refresh();
			this.setStatus("Saved edit");
		} catch (error) {
			console.error(error);
			new Notice("Could not update memo. See console for details.");
			this.setStatus("Edit failed");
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

	private applyLayoutSettings(): void {
		this.contentEl.style.setProperty("--continuum-max-width", `${this.plugin.settings.contentWidth}px`);
		this.contentEl.style.setProperty("--continuum-sidebar-width", `${this.plugin.settings.sidebarWidth}px`);
	}

	private getComposerDate(): Date {
		const now = new Date();
		const date = this.selectedDate ?? formatDateKey(now);
		const [year, month, day] = date.split("-").map((part) => Number(part));
		if (!year || !month || !day) {
			return now;
		}

		const [hour, minute, second] = this.composerTimeEl?.value
			? parseTimeInput(this.composerTimeEl.value, now)
			: [now.getHours(), now.getMinutes(), now.getSeconds()];
		return new Date(
			year,
			month - 1,
			day,
			hour,
			minute,
			second,
		);
	}
}

function getTagCounts(memos: ContinuumMemo[]): [string, number][] {
	const counts = new Map<string, number>();
	for (const memo of memos) {
		for (const tag of extractTags(memo.content)) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}

	return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function getDateCounts(memos: ContinuumMemo[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const memo of memos) {
		counts.set(memo.date, (counts.get(memo.date) ?? 0) + 1);
	}

	return counts;
}

function getActivityLevel(count: number, maxCount: number): number {
	if (count <= 0 || maxCount <= 0) {
		return 0;
	}

	if (count === maxCount) {
		return 4;
	}

	return Math.max(1, Math.ceil((count / maxCount) * 4));
}

function extractTags(content: string): Set<string> {
	const tags = new Set<string>();
	const tagRegex = /(^|[\s([{"'])#([^\s#.,;:!?，。；：！？)\]}]+)/gu;
	let match = tagRegex.exec(content);
	while (match) {
		const tag = match[2];
		if (tag) {
			tags.add(tag);
		}
		match = tagRegex.exec(content);
	}

	return tags;
}

function normalizeTagText(text: string): string {
	return text.trim().replace(/^#/, "");
}

function startOfMonth(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, amount: number): Date {
	return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function getCalendarDays(month: Date): Date[] {
	const firstDay = startOfMonth(month);
	const mondayOffset = (firstDay.getDay() + 6) % 7;
	const start = new Date(firstDay);
	start.setDate(firstDay.getDate() - mondayOffset);

	const days: Date[] = [];
	for (let index = 0; index < 42; index++) {
		const day = new Date(start);
		day.setDate(start.getDate() + index);
		days.push(day);
	}

	return days;
}

function formatDateKey(date: Date): string {
	return [
		date.getFullYear().toString().padStart(4, "0"),
		(date.getMonth() + 1).toString().padStart(2, "0"),
		date.getDate().toString().padStart(2, "0"),
	].join("-");
}

function formatMonthTitle(date: Date): string {
	return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, "0")}`;
}

function parseTimeInput(value: string, fallback: Date): [number, number, number] {
	const match = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
	if (!match) {
		return [fallback.getHours(), fallback.getMinutes(), fallback.getSeconds()];
	}

	return [
		Number(match[1] ?? fallback.getHours()),
		Number(match[2] ?? fallback.getMinutes()),
		Number(match[3] ?? 0),
	];
}

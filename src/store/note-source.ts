import {normalizePath, TFile, Vault} from "obsidian";
import {ContinuumMemo, ContinuumSettings} from "../types";
import {parseDailyFile, parseDailyFilename, parseDatetimeFile, parseDatetimeFilename} from "./parsers";

export class NoteSource {
	constructor(
		private readonly vault: Vault,
		private readonly settings: ContinuumSettings,
	) {}

	async loadMemos(): Promise<ContinuumMemo[]> {
		const files = this.vault.getMarkdownFiles().filter((file) => this.isIncludedFile(file));
		const memoGroups = await Promise.all(files.map(async (file) => {
			const content = await this.vault.cachedRead(file);
			return this.parseFile(file, content);
		}));

		const memos = memoGroups.flat();
		memos.sort((a, b) => {
			const direction = this.settings.sortOrder === "newest-first" ? -1 : 1;
			return (a.timestamp - b.timestamp) * direction;
		});

		return memos.slice(0, this.settings.limit);
	}

	private parseFile(file: TFile, content: string): ContinuumMemo[] {
		const mode = this.settings.storageMode;
		if (mode === "daily-heading") {
			return parseDailyFile(file, content);
		}

		if (mode === "datetime-file") {
			return parseDatetimeFile(file, content);
		}

		if (parseDatetimeFilename(file.basename)) {
			return parseDatetimeFile(file, content);
		}

		if (parseDailyFilename(file.basename)) {
			return parseDailyFile(file, content);
		}

		return [];
	}

	private isIncludedFile(file: TFile): boolean {
		const folder = normalizePath(this.settings.notesFolder.trim());
		if (!folder || folder === "/") {
			return true;
		}

		return file.path === folder || file.path.startsWith(`${folder}/`);
	}
}

import {normalizePath, TAbstractFile, TFile, Vault} from "obsidian";
import {ContinuumSettings} from "../types";
import {formatDate, formatDatetimeFilename, formatTime} from "./parsers";

export class MemoWriter {
	constructor(
		private readonly vault: Vault,
		private readonly settings: ContinuumSettings,
	) {}

	async createMemo(content: string): Promise<TFile> {
		const body = content.trim();
		if (!body) {
			throw new Error("Cannot create an empty memo.");
		}

		const now = new Date();
		if (this.settings.writeMode === "daily-heading") {
			return this.appendToDailyFile(body, now);
		}

		return this.createDatetimeFile(body, now);
	}

	private async appendToDailyFile(content: string, date: Date): Promise<TFile> {
		const path = this.withNotesFolder(`${formatDate(date)}.md`);
		const existing = this.vault.getAbstractFileByPath(path);
		const heading = `## ${formatTime(date)}`;
		const safeContent = escapeDailyHeadingCollisions(content);

		if (existing instanceof TFile) {
			await this.vault.process(existing, (data) => {
				const prefix = data.trim().length > 0 ? `${data.trimEnd()}\n\n` : "";
				return `${prefix}${heading}\n\n${safeContent}\n`;
			});
			return existing;
		}

		await this.ensureFolder();
		return this.vault.create(path, `${heading}\n\n${safeContent}\n`);
	}

	private async createDatetimeFile(content: string, date: Date): Promise<TFile> {
		await this.ensureFolder();

		const baseName = formatDatetimeFilename(date);
		const path = await this.nextAvailablePath(baseName);
		return this.vault.create(path, `${content}\n`);
	}

	private async nextAvailablePath(baseName: string): Promise<string> {
		let path = this.withNotesFolder(`${baseName}.md`);
		let index = 1;
		while (this.vault.getAbstractFileByPath(path)) {
			path = this.withNotesFolder(`${baseName}-${index}.md`);
			index += 1;
		}

		return path;
	}

	private async ensureFolder(): Promise<void> {
		const folder = normalizePath(this.settings.notesFolder.trim());
		if (!folder || folder === "/") {
			return;
		}

		const existing: TAbstractFile | null = this.vault.getAbstractFileByPath(folder);
		if (!existing) {
			await this.vault.createFolder(folder);
		}
	}

	private withNotesFolder(filename: string): string {
		const folder = normalizePath(this.settings.notesFolder.trim());
		if (!folder || folder === "/") {
			return filename;
		}

		return normalizePath(`${folder}/${filename}`);
	}
}

function escapeDailyHeadingCollisions(content: string): string {
	return content
		.split(/\r?\n/)
		.map((line) => line.match(/^##\s+\d{1,2}:\d{2}(?::\d{2})?\s*$/) ? `\\${line}` : line)
		.join("\n");
}

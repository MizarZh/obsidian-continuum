import {normalizePath, TAbstractFile, TFile, Vault} from "obsidian";
import {ContinuumMemo, ContinuumSettings} from "../types";
import {formatDate, formatDatetimeFilename, formatTime} from "./parsers";

const TIME_HEADING_RE = /^##\s+\d{1,2}:\d{2}(?::\d{2})?\s*$/;

export class MemoWriter {
	constructor(
		private readonly vault: Vault,
		private readonly settings: ContinuumSettings,
	) {}

	async createMemo(content: string, date = new Date()): Promise<TFile> {
		const body = content.trim();
		if (!body) {
			throw new Error("Cannot create an empty memo.");
		}

		if (this.settings.writeMode === "daily-heading") {
			return this.appendToDailyFile(body, date);
		}

		return this.createDatetimeFile(body, date);
	}

	async updateMemo(memo: ContinuumMemo, content: string): Promise<void> {
		const body = content.trim();
		if (!body) {
			throw new Error("Cannot save an empty memo.");
		}

		const file = this.vault.getAbstractFileByPath(memo.filePath);
		if (!(file instanceof TFile)) {
			throw new Error("Source note not found.");
		}

		if (memo.sourceFormat === "datetime-file") {
			await this.vault.modify(file, `${body}\n`);
			return;
		}

		await this.updateDailyMemo(file, memo, body);
	}

	async deleteMemo(memo: ContinuumMemo): Promise<void> {
		const file = this.vault.getAbstractFileByPath(memo.filePath);
		if (!(file instanceof TFile)) {
			throw new Error("Source note not found.");
		}

		if (memo.sourceFormat === "datetime-file") {
			await this.vault.delete(file);
			return;
		}

		await this.deleteDailyMemo(file, memo);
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

	private async updateDailyMemo(file: TFile, memo: ContinuumMemo, content: string): Promise<void> {
		await this.vault.process(file, (data) => {
			const lines = data.split(/\r?\n/);
			const headingLine = this.findHeadingLine(lines, memo);
			if (headingLine < 0) {
				throw new Error("Memo heading not found.");
			}

			const nextHeadingLine = findNextHeadingLine(lines, headingLine + 1);
			const endLine = nextHeadingLine >= 0 ? nextHeadingLine : lines.length;
			const safeContent = escapeDailyHeadingCollisions(content);
			const replacement = ["", ...safeContent.split(/\r?\n/), ""];

			lines.splice(headingLine + 1, endLine - headingLine - 1, ...replacement);
			return lines.join("\n").replace(/\n*$/, "\n");
		});
	}

	private async deleteDailyMemo(file: TFile, memo: ContinuumMemo): Promise<void> {
		await this.vault.process(file, (data) => {
			const lines = data.split(/\r?\n/);
			const headingLine = this.findHeadingLine(lines, memo);
			if (headingLine < 0) {
				throw new Error("Memo heading not found.");
			}

			const nextHeadingLine = findNextHeadingLine(lines, headingLine + 1);
			const endLine = nextHeadingLine >= 0 ? nextHeadingLine : lines.length;
			const deleteCount = endLine - headingLine;

			if (headingLine > 0 && (lines[headingLine - 1] ?? "").trim() === "") {
				lines.splice(headingLine - 1, deleteCount + 1);
			} else {
				lines.splice(headingLine, deleteCount);
			}

			return lines.join("\n").replace(/\n*$/, "\n");
		});
	}

	private findHeadingLine(lines: string[], memo: ContinuumMemo): number {
		if (typeof memo.headingLine === "number" && lines[memo.headingLine]?.trim() === `## ${memo.heading ?? ""}`) {
			return memo.headingLine;
		}

		const heading = `## ${memo.heading ?? memo.time}`;
		return lines.findIndex((line) => line.trim() === heading);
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

function findNextHeadingLine(lines: string[], startLine: number): number {
	for (let index = startLine; index < lines.length; index++) {
		if ((lines[index] ?? "").match(TIME_HEADING_RE)) {
			return index;
		}
	}

	return -1;
}

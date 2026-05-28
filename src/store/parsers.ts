import {TFile} from "obsidian";
import {ContinuumMemo, ParsedDateTime} from "../types";

const DAILY_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})[-:](\d{2})(?:[-:](\d{2}))?$/;
const TIME_HEADING_RE = /^##\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/;

export function parseDailyFile(file: TFile, content: string): ContinuumMemo[] {
	const date = parseDailyFilename(file.basename);
	if (!date) {
		return [];
	}

	const lines = content.split(/\r?\n/);
	const memos: ContinuumMemo[] = [];
	let currentHeading: string | null = null;
	let currentTime = "";
	let currentStartLine = 0;
	let currentLines: string[] = [];

	const flush = (): void => {
		if (!currentHeading) {
			return;
		}

		const body = currentLines.join("\n").trim();
		if (!body) {
			currentLines = [];
			return;
		}

		const parsed = toParsedDateTime(date, currentTime);
		if (!parsed) {
			currentLines = [];
			return;
		}

		memos.push({
			id: `${file.path}#${currentStartLine}`,
			filePath: file.path,
			date: parsed.date,
			time: parsed.time,
			timestamp: parsed.timestamp,
			content: body,
			heading: currentHeading,
			sourceFormat: "daily-heading",
		});
		currentLines = [];
	};

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? "";
		const headingMatch = line.match(TIME_HEADING_RE);
		if (headingMatch) {
			flush();
			const hour = headingMatch[1] ?? "";
			const minute = headingMatch[2] ?? "";
			const second = headingMatch[3] ?? "00";
			currentTime = normalizeTime(hour, minute, second);
			currentHeading = line.replace(/^##\s+/, "").trim();
			currentStartLine = index + 1;
			currentLines = [];
		} else if (currentHeading) {
			currentLines.push(line);
		}
	}

	flush();
	return memos;
}

export function parseDatetimeFile(file: TFile, content: string): ContinuumMemo[] {
	const parsed = parseDatetimeFilename(file.basename);
	if (!parsed) {
		return [];
	}

	const body = content.trim();
	if (!body) {
		return [];
	}

	return [{
		id: file.path,
		filePath: file.path,
		date: parsed.date,
		time: parsed.time,
		timestamp: parsed.timestamp,
		content: body,
		sourceFormat: "datetime-file",
	}];
}

export function parseDailyFilename(basename: string): string | null {
	const match = basename.match(DAILY_FILE_RE);
	if (!match) {
		return null;
	}

	const year = match[1] ?? "";
	const month = match[2] ?? "";
	const day = match[3] ?? "";
	if (!isValidDateParts(year, month, day)) {
		return null;
	}

	return `${year}-${month}-${day}`;
}

export function parseDatetimeFilename(basename: string): ParsedDateTime | null {
	const match = basename.match(DATETIME_FILE_RE);
	if (!match) {
		return null;
	}

	const year = match[1] ?? "";
	const month = match[2] ?? "";
	const day = match[3] ?? "";
	const hour = match[4] ?? "";
	const minute = match[5] ?? "";
	const second = match[6] ?? "00";
	if (!isValidDateParts(year, month, day) || !isValidTimeParts(hour, minute, second)) {
		return null;
	}

	const date = `${year}-${month}-${day}`;
	const time = normalizeTime(hour, minute, second);
	const timestamp = getLocalTimestamp(date, time);
	if (Number.isNaN(timestamp)) {
		return null;
	}

	return {date, time, timestamp};
}

export function formatDate(date: Date): string {
	return [
		date.getFullYear().toString().padStart(4, "0"),
		(date.getMonth() + 1).toString().padStart(2, "0"),
		date.getDate().toString().padStart(2, "0"),
	].join("-");
}

export function formatTime(date: Date, separator = ":"): string {
	return [
		date.getHours().toString().padStart(2, "0"),
		date.getMinutes().toString().padStart(2, "0"),
		date.getSeconds().toString().padStart(2, "0"),
	].join(separator);
}

function toParsedDateTime(date: string, time: string): ParsedDateTime | null {
	const timestamp = getLocalTimestamp(date, time);
	if (Number.isNaN(timestamp)) {
		return null;
	}

	return {date, time, timestamp};
}

function normalizeTime(hour: string, minute: string, second: string): string {
	return [
		hour.padStart(2, "0"),
		minute.padStart(2, "0"),
		second.padStart(2, "0"),
	].join(":");
}

function getLocalTimestamp(date: string, time: string): number {
	return new Date(`${date}T${time}`).getTime();
}

function isValidDateParts(year: string, month: string, day: string): boolean {
	const date = new Date(`${year}-${month}-${day}T00:00:00`);
	return date.getFullYear() === Number(year)
		&& date.getMonth() + 1 === Number(month)
		&& date.getDate() === Number(day);
}

function isValidTimeParts(hour: string, minute: string, second: string): boolean {
	const hourNumber = Number(hour);
	const minuteNumber = Number(minute);
	const secondNumber = Number(second);
	return Number.isInteger(hourNumber)
		&& Number.isInteger(minuteNumber)
		&& Number.isInteger(secondNumber)
		&& hourNumber >= 0
		&& hourNumber <= 23
		&& minuteNumber >= 0
		&& minuteNumber <= 59
		&& secondNumber >= 0
		&& secondNumber <= 59;
}

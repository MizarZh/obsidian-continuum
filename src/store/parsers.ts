import {TFile} from "obsidian";
import {ContinuumMemo, ParsedDateTime} from "../types";

const DAILY_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[ _]|T)(\d{2})[-:](\d{2})(?:[-:](\d{2}))?(?:(Z)|([+-])(\d{2})(?::|-)?(\d{2}))?$/i;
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
	let currentHeadingLine = 0;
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
			id: `${file.path}#${currentHeadingLine + 1}`,
			filePath: file.path,
			date: parsed.date,
			time: parsed.time,
			timestamp: parsed.timestamp,
			content: body,
			heading: currentHeading,
			headingLine: currentHeadingLine,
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
			currentHeadingLine = index;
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
	const isUtc = Boolean(match[7]);
	const offsetSign = match[8] ?? "";
	const offsetHour = match[9] ?? "";
	const offsetMinute = match[10] ?? "";
	if (!isValidDateParts(year, month, day) || !isValidTimeParts(hour, minute, second)) {
		return null;
	}

	const date = `${year}-${month}-${day}`;
	const time = normalizeTime(hour, minute, second);
	const offset = offsetSign ? normalizeOffset(offsetSign, offsetHour, offsetMinute) : "";
	const timestamp = isUtc
		? getUtcTimestamp(year, month, day, hour, minute, second)
		: offset
			? getOffsetTimestamp(year, month, day, hour, minute, second, offsetSign, offsetHour, offsetMinute)
			: getLocalTimestamp(date, time);
	if (Number.isNaN(timestamp)) {
		return null;
	}

	return {date, time: isUtc ? `${time}Z` : `${time}${offset}`, timestamp};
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

export function formatDatetimeFilename(date: Date): string {
	return `${formatDate(date)}T${formatTime(date, "-")}${formatTimezoneOffset(date)}`;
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

function getUtcTimestamp(year: string, month: string, day: string, hour: string, minute: string, second: string): number {
	return Date.UTC(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hour),
		Number(minute),
		Number(second),
	);
}

function getOffsetTimestamp(
	year: string,
	month: string,
	day: string,
	hour: string,
	minute: string,
	second: string,
	offsetSign: string,
	offsetHour: string,
	offsetMinute: string,
): number {
	const offsetMinutes = Number(offsetHour) * 60 + Number(offsetMinute);
	const signedOffsetMinutes = offsetSign === "+" ? offsetMinutes : -offsetMinutes;
	return Date.UTC(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hour),
		Number(minute),
		Number(second),
	) - signedOffsetMinutes * 60 * 1000;
}

function normalizeOffset(sign: string, hour: string, minute: string): string {
	return `${sign}${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

function formatTimezoneOffset(date: Date): string {
	const offsetMinutes = -date.getTimezoneOffset();
	const sign = offsetMinutes >= 0 ? "+" : "-";
	const absoluteMinutes = Math.abs(offsetMinutes);
	const hour = Math.floor(absoluteMinutes / 60).toString().padStart(2, "0");
	const minute = (absoluteMinutes % 60).toString().padStart(2, "0");
	return `${sign}${hour}-${minute}`;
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

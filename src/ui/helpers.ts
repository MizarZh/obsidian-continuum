import {ContinuumMemo} from "../types";

export function getTagCounts(memos: ContinuumMemo[]): [string, number][] {
	const counts = new Map<string, number>();
	for (const memo of memos) {
		for (const tag of extractTags(memo.content)) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}

	return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function getDateCounts(memos: ContinuumMemo[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const memo of memos) {
		counts.set(memo.date, (counts.get(memo.date) ?? 0) + 1);
	}

	return counts;
}

export function getActivityLevel(count: number, maxCount: number): number {
	if (count <= 0 || maxCount <= 0) {
		return 0;
	}

	if (count === maxCount) {
		return 4;
	}

	return Math.max(1, Math.ceil((count / maxCount) * 4));
}

export function extractTags(content: string): Set<string> {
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

export function normalizeTagText(text: string): string {
	return text.trim().replace(/^#/, "");
}

export function startOfMonth(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function addMonths(date: Date, amount: number): Date {
	return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export function getCalendarDays(month: Date): Date[] {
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

export function formatDateKey(date: Date): string {
	return [
		date.getFullYear().toString().padStart(4, "0"),
		(date.getMonth() + 1).toString().padStart(2, "0"),
		date.getDate().toString().padStart(2, "0"),
	].join("-");
}

export function formatMonthTitle(date: Date): string {
	return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, "0")}`;
}

export function parseTimeInput(value: string, fallback: Date): [number, number, number] {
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

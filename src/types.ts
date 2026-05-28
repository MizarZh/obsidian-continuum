export type StorageMode = "daily-heading" | "datetime-file" | "mixed";

export type WriteMode = "daily-heading" | "datetime-file";

export type MemoSourceFormat = "daily-heading" | "datetime-file";

export interface ContinuumSettings {
	notesFolder: string;
	storageMode: StorageMode;
	writeMode: WriteMode;
	dailyFilenameFormat: string;
	datetimeFilenameFormat: string;
	headingTimePattern: string;
	sortOrder: "newest-first" | "oldest-first";
	limit: number;
	stickyComposer: boolean;
	contentWidth: number;
	sidebarWidth: number;
}

export interface ContinuumMemo {
	id: string;
	filePath: string;
	date: string;
	time: string;
	timestamp: number;
	content: string;
	heading?: string;
	headingLine?: number;
	sourceFormat: MemoSourceFormat;
}

export interface ParsedDateTime {
	date: string;
	time: string;
	timestamp: number;
}

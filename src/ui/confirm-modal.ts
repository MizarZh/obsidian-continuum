import {App, ButtonComponent, Modal, Setting} from "obsidian";

export interface ConfirmModalOptions {
	title: string;
	message: string;
	confirmText: string;
	cancelText: string;
}

export class ConfirmModal extends Modal {
	private resolved = false;

	constructor(
		app: App,
		private readonly options: ConfirmModalOptions,
		private readonly onResult: (confirmed: boolean) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.options.title);
		this.contentEl.createEl("p", {
			cls: "continuum-confirm-message",
			text: this.options.message,
		});

		new Setting(this.contentEl)
			.addButton((button: ButtonComponent) => button
				.setButtonText(this.options.cancelText)
				.onClick(() => {
					this.resolve(false);
				}))
			.addButton((button: ButtonComponent) => button
				.setButtonText(this.options.confirmText)
				.setWarning()
				.onClick(() => {
					this.resolve(true);
				}));
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.resolved) {
			this.onResult(false);
		}
	}

	private resolve(confirmed: boolean): void {
		this.resolved = true;
		this.onResult(confirmed);
		this.close();
	}
}

export function confirmModal(app: App, options: ConfirmModalOptions): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmModal(app, options, resolve).open();
	});
}

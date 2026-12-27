/** Changing the number of copies of a card: "−" and "+" buttons, and what they and the commands do. */
import { App, FuzzySuggestModal, Modal, Notice, Setting } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import { errorText } from "../errors";
import { noteName } from "../notes";
import { NoteRow, rowKey, rowLabel } from "../rows";
import { removeRow, Step, stepQuantity } from "../services/changeQuantity";
import { undoableNotice } from "./undo";

/** Whether the question about the last copy is open. Quick clicks must not ask it twice. */
let asking = false;

/** Errors a message was shown for. Steps that were written together fail together. */
const reported = new WeakSet<Error>();

/**
 * Add a copy to a row or take one away. Asks before the row of the last copy
 * is deleted. Resolves to the number of copies that were added or taken away.
 */
export async function stepRow(plugin: PokemonCollectionPlugin, row: NoteRow, by: Step): Promise<number> {
	const label = rowLabel(row.card);
	try {
		if (await stepQuantity(plugin, row, by)) return by;
		if (asking || !(await askToRemove(plugin.app, row))) return 0;
		undoableNotice(plugin, `Removed ${label} from ${noteName(row.file.path)}.`, await removeRow(plugin, row));
		return -1;
	} catch (err) {
		if (err instanceof Error) {
			if (reported.has(err)) return 0;
			reported.add(err);
		}
		console.error("[pokemon-collection] failed to change a quantity", err);
		new Notice(`Could not change the quantity of ${label}: ${errorText(err)}.`, 10000);
		return 0;
	}
}

/** Like {@link stepRow}, for a card with several rows: asks which one. Doesn't resolve if none is picked. */
export function stepOneOf(plugin: PokemonCollectionPlugin, rows: NoteRow[], by: Step): Promise<number> {
	if (rows.length === 1) return stepRow(plugin, rows[0], by);
	return new Promise((resolve) => new RowPickerModal(plugin.app, rows, by, (row) => resolve(stepRow(plugin, row, by))).open());
}

function askToRemove(app: App, row: NoteRow): Promise<boolean> {
	asking = true;
	return new Promise((resolve) => {
		new RemoveRowModal(app, row, (remove) => {
			asking = false;
			resolve(remove);
		}).open();
	});
}

class RemoveRowModal extends Modal {
	private row: NoteRow;
	private onAnswer: (remove: boolean) => void;
	private remove = false;

	constructor(app: App, row: NoteRow, onAnswer: (remove: boolean) => void) {
		super(app);
		this.row = row;
		this.onAnswer = onAnswer;
	}

	onOpen(): void {
		const { contentEl, row } = this;
		contentEl.addClass("pokemon-collection-modal");
		contentEl.createEl("h3", { text: "Remove this row?" });
		contentEl.createEl("p", {
			text: `${rowLabel(row.card)} would have no copies left in ${noteName(row.file.path)}.`,
		});
		new Setting(contentEl)
			.addButton((b) => {
				b.setButtonText("Remove row").onClick(() => {
					this.remove = true;
					this.close();
				});
				b.buttonEl.addClass("mod-warning");
			})
			.addButton((b) => {
				b.setButtonText("Cancel").onClick(() => this.close());
				// Someone who keeps pressing Enter to take copies away must not remove the card with it.
				window.setTimeout(() => b.buttonEl.focus(), 0);
			});
	}

	onClose(): void {
		this.contentEl.empty();
		this.onAnswer(this.remove);
	}
}

/** Picks the row to change, when a gallery tile stands for several. */
class RowPickerModal extends FuzzySuggestModal<NoteRow> {
	private rows: NoteRow[];
	private onChoose: (row: NoteRow) => void;

	constructor(app: App, rows: NoteRow[], by: Step, onChoose: (row: NoteRow) => void) {
		super(app);
		this.rows = rows;
		this.onChoose = onChoose;
		this.setPlaceholder(by > 0 ? "Add a copy to which row?" : "Take a copy from which row?");
	}

	getItems(): NoteRow[] {
		return this.rows;
	}

	getItemText({ file, card }: NoteRow): string {
		const parts = [rowLabel(card), `${card.quantity} ${card.quantity === 1 ? "copy" : "copies"}`];
		// The note only helps to choose when it isn't the same for all of them.
		if (this.rows.some((row) => row.file.path !== file.path)) parts.push(noteName(file.path));
		return parts.join(" · ");
	}

	onChooseItem(row: NoteRow): void {
		this.onChoose(row);
	}
}

/** The number of copies in `rows` between a "−" and a "+" button. */
export function quantityStepper(plugin: PokemonCollectionPlugin, parent: HTMLElement, rows: NoteRow[]): void {
	const { card } = rows[0];
	const name = rows.length > 1 ? card.name : rowLabel(card);
	let copies = rows.reduce((sum, row) => sum + row.card.quantity, 0);
	const root = parent.createDiv({ cls: "pokemon-stepper", attr: { "data-row": rowKey(card) } });
	const button = (cls: string, label: string, by: Step): void => {
		const el = root.createEl("button", { cls, attr: { "aria-label": `${label} one ${name}` } });
		onPress(el, async () => {
			const change = await stepOneOf(plugin, rows, by);
			// A row can have had no copies before it was deleted.
			copies = Math.max(0, copies + change);
			count.setText(String(copies));
		});
	};
	button("is-minus", "Remove", -1);
	const count = root.createSpan({ cls: "pokemon-stepper-count", text: String(copies) });
	button("is-plus", "Add", 1);
}

/**
 * Run `action` when a button is pressed, not when it is let go: a change of
 * the note draws the button again, and a click that is halfway would be lost.
 */
function onPress(button: HTMLElement, action: () => Promise<void>): void {
	let pressed = false;
	// Obsidian takes two quick taps in Reading view as a wish to edit the note.
	button.onpointerdown = (ev) => ev.stopPropagation();
	button.onmousedown = (ev) => {
		// Ctrl opens the context menu on a Mac.
		if (ev.button !== 0 || ev.ctrlKey) return;
		// Keeps the focus where it is, also in the question that "−" can open.
		ev.preventDefault();
		pressed = true;
		void action();
	};
	button.onkeydown = (ev) => {
		if (ev.key !== "Enter" && ev.key !== " ") return;
		ev.preventDefault();
		if (!ev.repeat) void action();
	};
	button.onmouseleave = () => (pressed = false);
	button.onclick = (ev) => {
		ev.stopPropagation();
		// Screen readers can click without a press. Such a click has no detail.
		if (!pressed && ev.detail === 0) void action();
		pressed = false;
	};
}

/**
 * Call this before the buttons in `old` are replaced. Returns a function that
 * focuses the same button in `next`, if one had the focus and its row is there.
 */
export function keepStepperFocus(old: HTMLElement): (next: HTMLElement) => void {
	const button = old.doc.activeElement;
	const stepper = button?.closest<HTMLElement>(".pokemon-stepper");
	if (!button || !stepper || !old.contains(stepper)) return () => undefined;
	const side = Array.from<Element>(stepper.querySelectorAll("button")).indexOf(button);
	return (next) => {
		// The focus may have moved elsewhere in the meantime.
		const { activeElement, body } = next.doc;
		if (activeElement && activeElement !== body) return;
		const same = Array.from(next.querySelectorAll<HTMLElement>(".pokemon-stepper")).find((el) => el.dataset.row === stepper.dataset.row);
		same?.querySelectorAll("button")[side]?.focus({ preventScroll: true });
	};
}

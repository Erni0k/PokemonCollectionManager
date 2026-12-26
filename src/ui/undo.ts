import { Notice } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import { noteName } from "../notes";
import type { CardChange } from "../services/CardChange";
import { undoChange, UndoResult } from "../services/undoChange";
import { noteList } from "./addedMessage";

/** The button of the newest message. Only the last change can be undone, so older messages lose theirs. */
let newestButton: HTMLElement | null = null;

/** Say what a change did, with a button that undoes it. */
export function undoableNotice(
	plugin: PokemonCollectionPlugin,
	text: string,
	change: CardChange | null,
	duration?: number
): void {
	if (!change) {
		new Notice(text, duration);
		return;
	}
	newestButton?.remove();
	const message = createFragment((f) => {
		f.createDiv({ text });
		const button = f.createEl("button", { cls: "pokemon-notice-button", text: "Undo" });
		button.onclick = () => {
			button.remove();
			void undoCards(plugin, change);
		};
		newestButton = button;
	});
	new Notice(message, duration ?? 8000);
}

/** Undo the last change of cards and say how it went. With `change`, only if that is still the last one. */
export async function undoCards(plugin: PokemonCollectionPlugin, change?: CardChange): Promise<void> {
	const result = await undoChange(plugin, change);
	if (!result) {
		new Notice(change ? "This was already undone, or cards were changed again since." : "No card change to undo.");
		return;
	}
	const message = createFragment((f) => undoMessages(result).forEach((text) => f.createDiv({ text })));
	// What was not undone should not go unnoticed.
	new Notice(message, result.kept.length ? 0 : undefined);
}

/** "Undid the last card change in Pokemon/Common." and every note that was not changed back, with the reason. */
export function undoMessages({ restored, deleted, kept, moves }: UndoResult): string[] {
	const messages: string[] = [];
	if (restored.length) messages.push(`Undid the last card change in ${noteList(restored)}.`);
	if (deleted.length) {
		messages.push(`${restored.length ? "Deleted" : "Undid the last card change and deleted"} ${noteList(deleted)}.`);
	}
	for (const reason of new Set(kept.map((note) => note.reason))) {
		const names = kept.filter((note) => note.reason === reason).map((note) => noteName(note.path));
		messages.push(`Could not undo the change in ${names.join(", ")}: ${reason}.`);
	}
	if (moves && kept.length) {
		messages.push(
			restored.length || deleted.length
				? 'Some cards may now be counted twice or be missing. Run "Undo last card change" again to finish.'
				: "Nothing was undone, so that no cards get lost or counted twice."
		);
	}
	return messages;
}

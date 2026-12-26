import { Notice } from "obsidian";
import type PokemonCollectionPlugin from "../main";

/** Say that a note has to be open to add cards, with a button to the setting that changes it. */
export function openNoteFirst(plugin: PokemonCollectionPlugin): void {
	const message = createFragment((f) => {
		f.createDiv({ text: 'Open a note first, or change "Where new cards go" in the settings.' });
		const button = f.createEl("button", { cls: "pokemon-notice-button", text: "Open settings" });
		button.onclick = () => plugin.settingTab.openAtCardLayout();
	});
	new Notice(message, 10000);
}

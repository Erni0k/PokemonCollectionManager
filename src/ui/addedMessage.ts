import type { CardAdd } from "../types";
import { noteName } from "../notes";

/** Notes named in the message before the rest is only counted. */
const MAX_NAMED = 3;

/** "Pokemon/Common", or "5 notes: Pokemon/Common, Pokemon/Rare, Pokemon/Promo and 2 more". */
export function noteList(paths: string[]): string {
	const names = paths.map(noteName);
	if (names.length === 1) return names[0];
	const more = names.length > MAX_NAMED ? ` and ${names.length - MAX_NAMED} more` : "";
	return `${names.length} notes: ${names.slice(0, MAX_NAMED).join(", ")}${more}`;
}

/** "Added 2× Pikachu (reverse, LP) to Pokemon/Common." for the cards added and the notes they went to. */
export function addedMessage(cards: CardAdd[], paths: string[]): string {
	if (cards.length === 1) {
		const { entry, qty } = cards[0];
		const details = [entry.variant];
		if (entry.grade) details.push(entry.grade);
		else if (entry.condition !== "NM") details.push(entry.condition);
		return `Added ${qty}× ${entry.name} (${details.join(", ")}) to ${noteList(paths)}.`;
	}
	const copies = cards.reduce((n, card) => n + card.qty, 0);
	return `Added ${copies} cards to ${noteList(paths)}.`;
}

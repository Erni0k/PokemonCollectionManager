import { Editor, MarkdownView, requireApiVersion, TFile } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import { errorText } from "../errors";
import { countCards } from "./CollectionOrganizer";
import { CardChange, ChangedNote, sameLines } from "./CardChange";

export interface UndoResult {
	/** Notes that have their old text again. */
	restored: string[];
	/** Notes the change had created. */
	deleted: string[];
	/** Notes that could not be put back. They stay as they are. */
	kept: { path: string; reason: string }[];
	/** Whether the change moved cards between notes. */
	moves: boolean;
}

/**
 * Undo the last change of cards, in every note that is still as the change
 * left it. With `change`, only if that is the last one. Notes that were kept
 * can be tried again. Null when there is nothing to undo.
 */
export function undoChange(plugin: PokemonCollectionPlugin, change?: CardChange): Promise<UndoResult | null> {
	const { writer } = plugin;
	return writer.enqueue(async () => {
		const last = writer.lastChange;
		return last && (!change || change === last) ? undoNotes(plugin, last) : null;
	});
}

async function undoNotes(plugin: PokemonCollectionPlugin, change: CardChange): Promise<UndoResult> {
	const { moves, notes } = change;
	const kept: UndoResult["kept"] = [];
	/** Run a step for a note; if it fails, the note is kept. */
	const attempt = async ({ file }: ChangedNote, step: () => Promise<void>): Promise<boolean> => {
		try {
			await step();
			return true;
		} catch (err) {
			console.error("[pokemon-collection] could not undo a change", err);
			kept.push({ path: file.path, reason: errorText(err) });
			return false;
		}
	};

	const unchanged: ChangedNote[] = [];
	for (const note of notes.values()) {
		if (await attempt(note, () => requireUnchanged(plugin, note))) unchanged.push(note);
	}
	if (moves && kept.length) return { restored: [], deleted: [], kept, moves };

	let undone: ChangedNote[] = [];
	for (const note of undoOrder(plugin, unchanged)) {
		if (await attempt(note, () => putBack(plugin, note))) undone.push(note);
		else if (moves && !undone.some(isCreated)) {
			undone = await redo(plugin, undone);
			break;
		}
	}
	for (const { file } of undone) notes.delete(file);
	const pathsOf = (list: ChangedNote[]): string[] => list.map((n) => n.file.path);
	return {
		restored: pathsOf(undone.filter((n) => !isCreated(n))),
		deleted: pathsOf(undone.filter(isCreated)),
		kept,
		moves,
	};
}

const isCreated = (note: ChangedNote): boolean => note.before === null;

/**
 * Notes that get cards back go first and created notes last, so that moved
 * cards are in two notes rather than in none if the undo stops halfway.
 */
function undoOrder({ markdown }: PokemonCollectionPlugin, notes: ChangedNote[]): ChangedNote[] {
	const cardsIn = (text: string): number => countCards(markdown.parseEntries(text));
	const existing = notes
		.filter((note) => !isCreated(note))
		.map((note) => ({ note, gain: cardsIn(note.before ?? "") - cardsIn(note.after) }))
		.sort((a, b) => b.gain - a.gain)
		.map(({ note }) => note);
	return [...existing, ...notes.filter(isCreated)];
}

/** Give a note its old text, or delete it if the change created it. Throws if that fails or the note was edited. */
async function putBack(plugin: PokemonCollectionPlugin, note: ChangedNote): Promise<void> {
	if (note.before !== null) return replaceText(plugin, note.file, note.after, note.before);
	await requireUnchanged(plugin, note);
	await trash(plugin, note.file);
}

/** Put the change back into notes it was undone in. Returns those where that failed. */
async function redo(plugin: PokemonCollectionPlugin, undone: ChangedNote[]): Promise<ChangedNote[]> {
	const failed: ChangedNote[] = [];
	// The other way around, for the same reason as in undoOrder.
	for (const note of [...undone].reverse()) {
		try {
			await replaceText(plugin, note.file, note.before ?? "", note.after);
		} catch (err) {
			console.error("[pokemon-collection] could not keep a change", err);
			failed.push(note);
		}
	}
	return failed;
}

/** Throws, with the reason, unless a note is as the change left it, on disk and in every editor. */
async function requireUnchanged(plugin: PokemonCollectionPlugin, { file, after, mixed }: ChangedNote): Promise<void> {
	const { vault } = plugin.app;
	if (vault.getAbstractFileByPath(file.path) !== file) throw new Error("deleted since");
	requireText(plugin, file, await vault.read(file), after);
	if (mixed) throw new Error("edited during the change");
}

/** Write `to` to a note that says `from`; throws if it says anything else. */
function replaceText(plugin: PokemonCollectionPlugin, file: TFile, from: string, to: string): Promise<void> {
	return plugin.writer.modify(file, (content) => {
		requireText(plugin, file, content, from);
		return to;
	});
}

/** Throws unless a note's `content` and the text in its editors, saved or not, are `expected`. */
function requireText(plugin: PokemonCollectionPlugin, file: TFile, content: string, expected: string): void {
	const texts = [content, ...editorsOf(plugin, file).map((editor) => editor.getValue())];
	if (!texts.every((text) => sameLines(text, expected))) throw new Error("edited since");
}

function editorsOf({ app }: PokemonCollectionPlugin, file: TFile): Editor[] {
	return app.workspace
		.getLeavesOfType("markdown")
		.flatMap(({ view }) =>
			view instanceof MarkdownView && view.file === file && view.getMode() === "source" ? [view.editor] : []
		);
}

/** Delete a note the way the user set up in Obsidian. */
async function trash({ app }: PokemonCollectionPlugin, file: TFile): Promise<void> {
	if (requireApiVersion("1.6.6")) await app.fileManager.trashFile(file);
	else await app.vault.trash(file, true);
	// Obsidian doesn't throw when the system trash refuses the file.
	if (app.vault.getAbstractFileByPath(file.path) === file) throw new Error("could not be deleted");
}

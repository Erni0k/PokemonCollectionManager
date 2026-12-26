import { Notice, TFile } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import { errorText } from "../errors";
import { createNote, findNote, safeNoteName } from "../notes";
import type { ListType } from "../services/CollectionService";
import type { ListNote } from "../services/NoteWriter";
import { defaultListName, NotePickerModal } from "./ListModals";

function listNotePath({ settings }: PokemonCollectionPlugin, name: string): string {
	return [settings.collectionFolder.trim(), `${name}.md`].filter(Boolean).join("/");
}

const emptyList = (plugin: PokemonCollectionPlugin, type: ListType, name: string): string =>
	`---\npokemon-list: ${type}\n---\n\n# ${name}\n\n${plugin.markdown.renderSection([])}\n`;

/** Create a list note with frontmatter and an empty table (or return the existing one). */
export async function createListNote(
	plugin: PokemonCollectionPlugin,
	type: ListType,
	name: string
): Promise<TFile | null> {
	const { vault } = plugin.app;
	const safe = safeNoteName(name);
	if (!safe) return null;
	const path = listNotePath(plugin, safe);
	const existing = findNote(vault, path);
	if (existing) {
		new Notice(`${safe} already exists — opening it.`);
		return existing;
	}
	return createNote(vault, path, emptyList(plugin, type, safe));
}

/** Call `write` with the note of a list type: the only one, one still to be created if there is none, or the one the user picks. */
export async function withListNote(
	plugin: PokemonCollectionPlugin,
	type: ListType,
	prompt: string,
	write: (note: ListNote) => Promise<void>
): Promise<void> {
	const { app, collection, writer } = plugin;
	const notes = collection.getCandidateFiles().filter((f) => collection.listTypeOf(f) === type);
	if (notes.length > 1) {
		new NotePickerModal(app, notes, prompt, (file) => void write(file)).open();
		return;
	}
	if (notes.length) return write(notes[0]);

	const name = defaultListName(type);
	const path = listNotePath(plugin, name);
	const file = findNote(app.vault, path);
	try {
		// The type of a note created a moment ago may not be in the metadata cache yet.
		if (file && collection.listTypeIn(await writer.read(file)) !== type) {
			new Notice(`${file.basename} is not a ${type} note. Rename it, or create a ${type} note first.`, 10000);
			return;
		}
	} catch (err) {
		console.error("[pokemon-collection] failed to open a list note", err);
		new Notice(`Could not open ${name}: ${errorText(err)}.`, 10000);
		return;
	}
	await write(file ?? { path, initialText: emptyList(plugin, type, name) });
}

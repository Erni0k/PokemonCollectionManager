import { App, Editor, MarkdownView, Notice, TFile } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import type { CardAdd, CollectionEntry } from "../types";
import { errorText } from "../errors";
import { createNote, findNote, noteName } from "../notes";
import { START_MARKER } from "../parser/MarkdownParser";
import { CardChange, ChangeOptions } from "./CardChange";

/** Number of the line the card table starts on; -1 without one. */
function tableLine(text: string): number {
	const lines = text.split("\n");
	const marker = lines.findIndex((l) => l.includes(START_MARKER));
	return marker < 0 ? -1 : lines.findIndex((l, i) => i > marker && l.trimStart().startsWith("|"));
}

/** Replace only the part of an editor's text that differs from `value`, since Obsidian redraws everything that is replaced. */
function replaceChanged(editor: Editor, value: string): void {
	const old = editor.getValue();
	const shorter = Math.min(old.length, value.length);
	let start = 0;
	while (start < shorter && old[start] === value[start]) start++;
	let end = 0;
	while (end < shorter - start && old[old.length - 1 - end] === value[value.length - 1 - end]) end++;
	const changed = value.slice(start, value.length - end);
	editor.replaceRange(changed, editor.offsetToPos(start), editor.offsetToPos(old.length - end));
}

/** Change an editor's text to `value` while keeping the cursor position stable. */
export function setEditorValue(editor: Editor, value: string): void {
	// An editor has "\n" at the end of every line, whatever the file has.
	value = value.replace(/\r\n?/g, "\n");
	const cursor = editor.getCursor();
	const before = tableLine(editor.getValue());
	const after = tableLine(value);
	replaceChanged(editor, value);
	// The table can move down by the empty line that versions before 1.4.3 didn't write.
	const moved = before >= 0 && after >= 0 && cursor.line >= before ? after - before : 0;
	const line = Math.min(cursor.line + moved, editor.lineCount() - 1);
	// Obsidian pads the columns of a table while you edit a cell, so the line can get shorter.
	editor.setCursor(line, Math.min(cursor.ch, editor.getLine(line).length));
}

/** The views `file` is being edited in. */
export function editingViews({ workspace }: App, file: TFile): MarkdownView[] {
	return workspace
		.getLeavesOfType("markdown")
		.flatMap(({ view }) =>
			view instanceof MarkdownView && view.file === file && view.getMode() === "source" ? [view] : []
		);
}

export interface InsertOptions {
	/** Refuse to write to a wishlist or trade list. */
	ownedOnly?: boolean;
	/** What a note says before it gets its first cards, if it has to be created. */
	initialText?: string;
}

/** A note to write cards to: one in the vault, or one that the first cards create from `initialText`. */
export interface ListNote {
	path: string;
	initialText?: string;
}

/** Cards that were written, and where. */
export interface WrittenCards {
	cards: CardAdd[];
	paths: string[];
	/** What to undo; null if nothing was written. */
	change: CardChange | null;
}

/** Reads and writes notes. Call the modify methods inside {@link enqueue}, so writes never interleave. */
export class NoteWriter {
	private plugin: PokemonCollectionPlugin;
	/** Serializes note writes so rapid adds (continuous / bulk) never interleave. */
	private queue: Promise<unknown> = Promise.resolve();
	/** The change being written. */
	private current: CardChange | null = null;
	/** The last change of cards. Only in memory. */
	private last: CardChange | null = null;

	constructor(plugin: PokemonCollectionPlugin) {
		this.plugin = plugin;
	}

	/** Run a note write after any write already in progress. */
	enqueue<T>(task: () => Promise<T>): Promise<T> {
		const next = this.queue.then(task, task);
		this.queue = next.catch(() => undefined);
		return next;
	}

	/** The change that can be undone. Notes it was undone in are no longer part of it. */
	get lastChange(): CardChange | null {
		return this.last?.notes.size ? this.last : null;
	}

	/**
	 * Like {@link enqueue}, for a change of cards that can be undone: every
	 * note `task` writes to is part of it, also when it fails halfway.
	 */
	change<T>(
		task: () => Promise<T>,
		options: ChangeOptions = {}
	): Promise<{ result: T; change: CardChange | null }> {
		return this.enqueue(async () => {
			const change = new CardChange(options);
			this.current = change;
			let result: T;
			try {
				result = await task();
			} finally {
				this.current = null;
				if (change.notes.size && !this.last?.extend(change)) this.last = change;
			}
			return { result, change: change.notes.size ? this.last : null };
		});
	}

	/**
	 * The active view, if `file` is being edited in it. If not, text that other
	 * panes haven't saved yet is saved first: their editors can be behind the
	 * file, and Obsidian would mix that text with what is written to it.
	 */
	private async editingView(file: TFile): Promise<MarkdownView | null> {
		const { app } = this.plugin;
		const views = editingViews(app, file);
		const active = app.workspace.getActiveViewOfType(MarkdownView);
		if (active && views.includes(active)) return active;
		for (const view of views) await view.save();
		return null;
	}

	/** A note's current content, including edits that aren't saved yet. */
	async read(file: TFile): Promise<string> {
		return (await this.editingView(file))?.editor.getValue() ?? this.plugin.app.vault.read(file);
	}

	/**
	 * Rewrite a note's content: through the live editor when the note is being
	 * edited in the active pane (keeps the cursor and unsaved buffer), else on
	 * disk. Resolves once the new content is saved.
	 */
	async modify(file: TFile, fn: (content: string) => string): Promise<void> {
		const view = await this.editingView(file);
		if (!view) {
			let before = "";
			const after = await this.plugin.app.vault.process(file, (content) => {
				before = content;
				return fn(content);
			});
			if (after !== before) this.current?.record(file, before, after);
			return;
		}
		const before = view.editor.getValue();
		const after = fn(before);
		if (after === before) return;
		setEditorValue(view.editor, after);
		try {
			await view.save();
		} catch (err) {
			// A failed write must leave the note as it was, not with a change that is saved later.
			if (view.file === file && view.editor.getValue() === after) setEditorValue(view.editor, before);
			throw err;
		}
		this.current?.record(file, before, after);
	}

	/**
	 * Like {@link modify}, for the note at `path`. If it is missing, it is
	 * created from `initialText`, unless `fn` has nothing to change there.
	 * Returns the note's path as it is in the vault.
	 */
	async modifyOrCreate(path: string, fn: (content: string) => string, initialText = ""): Promise<string> {
		const { vault } = this.plugin.app;
		const note = findNote(vault, path);
		if (!note) {
			const content = fn(initialText);
			if (content === initialText) return path;
			const created = await createNote(vault, path, content);
			this.current?.record(created, null, content);
			return created.path;
		}
		await this.modify(note, fn);
		return note.path;
	}

	/** Insert cards into their notes, as one change. Returns the cards and notes that were written. */
	async insertByNote(byNote: Map<string, CardAdd[]>, options: InsertOptions = {}): Promise<WrittenCards> {
		const { result, change } = await this.change(async () => {
			const written: Omit<WrittenCards, "change"> = { cards: [], paths: [] };
			for (const [path, cards] of byNote) {
				const note = await this.insertCards(path, cards, options);
				if (note === null) continue;
				written.cards.push(...cards);
				if (!written.paths.includes(note)) written.paths.push(note);
			}
			return written;
		});
		return { ...result, change };
	}

	/**
	 * Insert cards into the note at `path` (created if missing) in a single
	 * write. Returns the note's path, or null after a notice if it failed.
	 */
	private async insertCards(
		path: string,
		cards: CardAdd[],
		{ ownedOnly = false, initialText }: InsertOptions
	): Promise<string | null> {
		try {
			return await this.modifyOrCreate(path, (content) => {
				if (ownedOnly) this.plugin.collection.requireList(content, "collection");
				return cards.reduce((c, card) => this.withEntry(c, card.entry, card.qty), content);
			}, initialText);
		} catch (err) {
			console.error("[pokemon-collection] failed to insert cards", err);
			const what = cards.length === 1 ? cards[0].entry.name : "cards";
			new Notice(
				`Could not add ${what} to ${noteName(path)}: ${errorText(err)}`,
				10000
			);
			return null;
		}
	}

	/** Return `content` with the card upserted into its collection section. */
	withEntry(content: string, entry: CollectionEntry, addQty: number): string {
		const md = this.plugin.markdown;
		return md.putEntries(
			content,
			md.autoSort(md.upsert(md.parseEntries(content), entry, addQty))
		);
	}
}

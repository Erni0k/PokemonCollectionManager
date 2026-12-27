import type { TFile } from "obsidian";

/** Whether two texts are the same. An editor has "\n" at the end of every line, whatever the file has. */
export const sameLines = (a: string, b: string): boolean => a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");

/** A note a change wrote to. */
export interface ChangedNote {
	file: TFile;
	/** Its text before the change; null if the change created it. */
	before: string | null;
	/** Its text as the change left it. */
	after: string;
	/** Someone else wrote to it halfway through the change, so `before` misses what they wrote. */
	mixed: boolean;
}

export interface ChangeOptions {
	/** Cards go from one note to another. Undoing only some of the notes would lose or double cards. */
	moves?: boolean;
	/** Changes in a row with the same series are undone together, e.g. clicks on the "+" of one card. */
	series?: string;
}

/** How long after a change the next one of its series still belongs to it. A later one is a new decision. */
const SERIES_PAUSE_MS = 10_000;

/** What one action wrote to notes, so that it can be undone. */
export class CardChange {
	readonly notes = new Map<TFile, ChangedNote>();
	readonly moves: boolean;
	readonly series?: string;
	private lastWrite = 0;

	constructor({ moves = false, series }: ChangeOptions) {
		this.moves = moves;
		this.series = series;
	}

	record(file: TFile, before: string | null, after: string): void {
		this.lastWrite = Date.now();
		const earlier = this.notes.get(file);
		this.notes.set(file, {
			file,
			before: earlier ? earlier.before : before,
			after,
			mixed: earlier !== undefined && (earlier.mixed || !this.leftAs(file, before)),
		});
	}

	/** Whether this change left `file` with the text `before`. */
	private leftAs(file: TFile, before: string | null): boolean {
		const note = this.notes.get(file);
		return note !== undefined && before !== null && sameLines(note.after, before);
	}

	/** Take in the `next` change. Returns false if it is of another series, came too late or a note was edited in between. */
	extend(next: CardChange): boolean {
		if (this.series === undefined || this.series !== next.series) return false;
		if (next.lastWrite - this.lastWrite > SERIES_PAUSE_MS) return false;
		const notes = [...next.notes.values()];
		if (notes.some(({ file, before, mixed }) => mixed || !this.leftAs(file, before))) return false;
		for (const { file, before, after } of notes) this.record(file, before, after);
		return true;
	}
}

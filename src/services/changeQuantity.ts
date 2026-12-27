import type PokemonCollectionPlugin from "../main";
import { findRow, NoteRow, rowKey, TABLE_CHANGED } from "../rows";
import type { CardChange } from "./CardChange";

/** One copy more or less. */
export type Step = 1 | -1;

/** Steps for one row that wait for the same write. */
interface Batch {
	steps: Step[];
	/** Whether each step was made. */
	made: Promise<boolean[]>;
}

/** Batches that are not being written yet, by row. */
const waiting = new Map<string, Batch>();

/** Changes with the same series are undone together. */
const seriesOf = ({ file, index, card }: NoteRow): string => JSON.stringify([file.path, index, rowKey(card)]);

/**
 * Add a copy to a row or take one away. Resolves to false, without a change, if
 * no copy would be left. Obsidian draws the table again after every write,
 * which takes a while in a long one, so steps that wait are written together.
 */
export async function stepQuantity(plugin: PokemonCollectionPlugin, row: NoteRow, step: Step): Promise<boolean> {
	const series = seriesOf(row);
	let batch = waiting.get(series);
	if (!batch) {
		const steps: Step[] = [];
		batch = { steps, made: makeSteps(plugin, row, steps) };
		waiting.set(series, batch);
	}
	const at = batch.steps.push(step) - 1;
	return (await batch.made)[at];
}

async function makeSteps(plugin: PokemonCollectionPlugin, row: NoteRow, steps: Step[]): Promise<boolean[]> {
	let made: boolean[] = [];
	await changeRow(plugin, row, (copies) => {
		made = steps.map((step) => {
			if (copies + step < 1) return false;
			copies += step;
			return true;
		});
		return copies;
	});
	return made;
}

/** Delete a row with one copy or none. Throws if it has got more since. */
export function removeRow(plugin: PokemonCollectionPlugin, row: NoteRow): Promise<CardChange | null> {
	return changeRow(plugin, row, (copies) => {
		if (copies > 1) throw new Error(TABLE_CHANGED);
		return null;
	});
}

/** Give a row the number of copies that `fn` returns, or delete it for null. */
async function changeRow(
	{ markdown: md, writer }: PokemonCollectionPlugin,
	row: NoteRow,
	fn: (copies: number) => number | null
): Promise<CardChange | null> {
	const series = seriesOf(row);
	const write = (content: string): string => {
		const rows = md.cardLines(content);
		const { line, card } = rows[findRow(rows.map((r) => r.card), row)];
		const copies = fn(card.quantity);
		return copies === card.quantity ? content : md.withQuantity(content, line, copies);
	};
	const { change } = await writer.change(() => {
		waiting.delete(series);
		return writer.modify(row.file, write);
	}, { series });
	return change;
}

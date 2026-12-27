import type { TFile } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import type { CollectionEntry } from "../types";
import { cleanLocation } from "../location";
import { findRow, PickedRow } from "../rows";

/** Which cards of a note get a location: one row, those without a location, or all. */
export type LocationTarget = PickedRow | "empty" | "all";

/** Set the location of cards in a note, or clear it if `location` is empty. Returns how many cards it was set for. */
export async function setLocation(
	{ markdown: md, writer }: PokemonCollectionPlugin,
	file: TFile,
	location: string,
	target: LocationTarget
): Promise<number> {
	const place = cleanLocation(location);
	let changed = 0;
	await writer.change(() =>
		writer.modify(file, (content) => {
			const entries = md.parseEntries(content);
			const targets = new Set(targetRows(entries, target));
			changed = targets.size;
			const next = entries.map((e) => (targets.has(e) ? { ...e, location: place } : e));
			return md.replaceSection(content, md.autoSort(next)) ?? content;
		})
	);
	return changed;
}

function targetRows(entries: CollectionEntry[], target: LocationTarget): CollectionEntry[] {
	if (target === "all") return entries;
	if (target === "empty") return entries.filter((e) => !e.location);
	return [entries[findRow(entries, target)]];
}

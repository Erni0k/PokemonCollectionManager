import { MarkdownPostProcessorContext, Notice, TFile } from "obsidian";
import type PokemonCollectionPlugin from "../main";
import type { SortDirection, SortField } from "../parser/MarkdownParser";
import { errorText } from "../errors";
import { isStale, timeAgo } from "../currency";
import { keepStepperFocus, quantityStepper } from "./quantity";

/** Map a header label (lowercased) to a sortable field. */
const FIELD_BY_HEADER: Record<string, SortField> = {
	card: "name",
	set: "setName",
	number: "number",
	variant: "variant",
	lang: "language",
	cond: "condition",
	condition: "condition",
	grade: "grade",
	qty: "quantity",
	price: "price",
	location: "location",
};

/** Fields that feel more natural descending on first click. */
const DESC_FIRST: ReadonlySet<SortField> = new Set([
	"price",
	"quantity",
	"number",
	"grade",
]);

/** Remembered sort per note path, so repeat clicks toggle direction. */
const sortState = new Map<string, { field: SortField; dir: SortDirection }>();

/**
 * Makes collection-table headers clickable in Reading view: clicking a column
 * sorts the underlying Markdown section (persisted to the note) and re-renders.
 * Quantities get "−" and "+" buttons. Live Preview draws tables without calling
 * post processors, so it has neither.
 */
export function registerTableSort(plugin: PokemonCollectionPlugin): void {
	plugin.registerMarkdownPostProcessor(
		(el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
			el.querySelectorAll("table").forEach((table) => {
				enhanceTable(plugin, table, ctx);
			});
		}
	);
}

function enhanceTable(
	plugin: PokemonCollectionPlugin,
	table: HTMLTableElement,
	ctx: MarkdownPostProcessorContext
): void {
	const { sourcePath } = ctx;
	const headers = Array.from(
		table.querySelectorAll<HTMLElement>("thead th")
	);
	if (!headers.length) return;

	const labels = headers.map((h) => (h.textContent ?? "").trim().toLowerCase());
	// Only act on our collection table (needs these identifying columns).
	const isCollection =
		labels.includes("card") &&
		labels.includes("variant") &&
		labels.includes("qty") &&
		labels.includes("price");
	if (!isCollection) return;

	const current = sortState.get(sourcePath);

	headers.forEach((th, i) => {
		const field = FIELD_BY_HEADER[labels[i]];
		if (!field) return;

		th.addClass("pokemon-sortable");
		if (current?.field === field) {
			th.createSpan({
				cls: "pokemon-sort-arrow",
				text: current.dir === "desc" ? " ▾" : " ▴",
			});
		}
		th.onClickEvent((ev) => {
			ev.preventDefault();
			void applySort(plugin, sourcePath, field);
		});
	});

	void annotatePrices(plugin, table, sourcePath, labels);
	addSteppers(plugin, table, ctx, labels.indexOf("qty"));
	keepPlace(plugin, table, sourcePath);
}

/** "−" and "+" next to every quantity. */
function addSteppers(
	plugin: PokemonCollectionPlugin,
	table: HTMLTableElement,
	ctx: MarkdownPostProcessorContext,
	qtyIdx: number
): void {
	const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
	// The text this table was drawn from. The note can have changed since.
	const drawn = ctx.getSectionInfo(table);
	if (!drawn || !(file instanceof TFile)) return;
	const cards = new Map(plugin.markdown.cardLines(drawn.text).map(({ line, card }, index) => [line, { file, index, card }]));
	// After the header and the line below it.
	const firstLine = drawn.lineStart + 2;
	table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((tr, i) => {
		const row = cards.get(firstLine + i);
		const cell = tr.cells[qtyIdx];
		// A cell that shows anything other than the number was written by hand and stays.
		if (!row || cell?.textContent?.trim() !== String(row.card.quantity)) return;
		cell.empty();
		quantityStepper(plugin, cell, [row]);
	});
}

/**
 * Obsidian replaces the table when its note changes. A wide table keeps how far
 * it was scrolled, so that the button that was pressed stays under the pointer,
 * and the focus goes back to the button that had it.
 */
function keepPlace({ app }: PokemonCollectionPlugin, table: HTMLTableElement, sourcePath: string): void {
	const earlier: { pane: HTMLElement; old: HTMLElement; scrolled: number; giveFocus: (next: HTMLElement) => void }[] = [];
	app.workspace.iterateAllLeaves(({ view: { containerEl: pane } }) => {
		for (const old of Array.from(pane.querySelectorAll<HTMLElement>("table[data-pokemon-note]"))) {
			if (old.dataset.pokemonNote !== sourcePath) continue;
			earlier.push({ pane, old, scrolled: old.parentElement?.scrollLeft ?? 0, giveFocus: keepStepperFocus(old) });
		}
	});
	table.dataset.pokemonNote = sourcePath;
	queueMicrotask(() => {
		const replaced = earlier.find(({ pane, old }) => !old.isConnected && pane.contains(table));
		if (!replaced) return;
		if (table.parentElement) table.parentElement.scrollLeft = replaced.scrolled;
		replaced.giveFocus(table);
	});
}

/**
 * Price-cell tooltips in Reading view: "Cardmarket price · updated 3 days
 * ago". Stale prices (older than the setting) and prices in another currency
 * than the active source are highlighted. Rows are matched to the note's
 * parsed entries by position, checked against the card name.
 */
async function annotatePrices(
	plugin: PokemonCollectionPlugin,
	table: HTMLTableElement,
	sourcePath: string,
	labels: string[]
): Promise<void> {
	const priceIdx = labels.indexOf("price");
	const cardIdx = labels.indexOf("card");
	const file = plugin.app.vault.getAbstractFileByPath(sourcePath);
	if (priceIdx < 0 || !(file instanceof TFile)) return;
	const entries = plugin.markdown.parseEntries(await plugin.app.vault.cachedRead(file));
	const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>("tbody tr"));
	const days = plugin.settings.stalePriceDays;
	const cur = plugin.price.currency;

	rows.forEach((row, i) => {
		const e = entries[i];
		const cell = row.cells[priceIdx];
		if (!e || !cell || e.price === undefined) return;
		const shown = (row.cells[cardIdx]?.textContent ?? "").trim();
		if (shown && e.name && shown !== e.name) return; // table and note out of sync
		const parts: string[] = [];
		let flag = false;
		if (e.grade) {
			parts.push(`Manual price (graded ${e.grade})`);
		} else {
			const updated = plugin.cache.getMeta(plugin.markdown.printingKey(e))?.lastPriceUpdate;
			parts.push(`${plugin.price.sourceLabel} price`, updated ? `updated ${timeAgo(updated)}` : "never updated");
			if (isStale(updated, days)) flag = true;
		}
		if ((e.currency ?? cur) !== cur) {
			parts.push(`in ${e.currency} — run "Update all collection prices" to re-price in ${cur}`);
			flag = true;
		}
		cell.title = parts.join(" · ");
		cell.toggleClass("pokemon-price-stale", flag);
	});
}

async function applySort(
	plugin: PokemonCollectionPlugin,
	path: string,
	field: SortField
): Promise<void> {
	try {
		const file = plugin.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) return;

		const content = await plugin.app.vault.read(file);
		if (!plugin.markdown.hasSection(content)) return;

		const prev = sortState.get(path);
		const dir: SortDirection =
			prev && prev.field === field
				? prev.dir === "asc"
					? "desc"
					: "asc"
				: DESC_FIRST.has(field)
					? "desc"
					: "asc";

		const md = plugin.markdown;
		const sortText = (text: string): string =>
			md.replaceSection(text, md.sortEntries(md.parseEntries(text), field, dir)) ?? text;
		if (sortText(content) !== content) {
			await plugin.app.vault.process(file, sortText);
		}
		sortState.set(path, { field, dir });
	} catch (err) {
		console.error("[pokemon-collection] header sort failed", err);
		new Notice(`Could not sort the table: ${errorText(err)}`);
	}
}

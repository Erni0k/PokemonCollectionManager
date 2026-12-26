import { Component, MarkdownView } from "obsidian";
import type PokemonCollectionPlugin from "../main";

export const ADD_CARD_ICON = "copy-plus";

const BUTTON_CLASS = "pokemon-add-card";

const buttonOf = (view: MarkdownView): Element | null => view.containerEl.querySelector(`.${BUTTON_CLASS}`);

/**
 * Keeps an "Add card" button in the header of every open note with a card
 * table. It adds to that note, whatever "Where new cards go" is set to.
 */
export class AddCardButtons extends Component {
	private plugin: PokemonCollectionPlugin;

	constructor(plugin: PokemonCollectionPlugin) {
		super();
		this.plugin = plugin;
	}

	onload(): void {
		const { metadataCache, workspace } = this.plugin.app;
		const updateAll = (): void => this.updateAll();
		workspace.onLayoutReady(updateAll);
		this.registerEvent(workspace.on("layout-change", updateAll));
		this.registerEvent(workspace.on("active-leaf-change", updateAll));
		this.registerEvent(workspace.on("file-open", updateAll));
		this.registerEvent(
			metadataCache.on("changed", (file, content) => {
				for (const view of this.openNotes()) if (view.file === file) this.update(view, content);
			})
		);
	}

	onunload(): void {
		for (const view of this.openNotes()) buttonOf(view)?.remove();
	}

	private openNotes(): MarkdownView[] {
		return this.plugin.app.workspace
			.getLeavesOfType("markdown")
			.flatMap(({ view }) => (view instanceof MarkdownView ? [view] : []));
	}

	private updateAll(): void {
		for (const view of this.openNotes()) this.update(view, view.getViewData());
	}

	private update(view: MarkdownView, content: string): void {
		const button = buttonOf(view);
		if (!this.plugin.markdown.hasSection(content)) button?.remove();
		else if (!button) this.addButton(view);
	}

	private addButton(view: MarkdownView): void {
		const button = view.addAction(ADD_CARD_ICON, "Add card to this note", () => {
			if (view.file) this.plugin.commands.addCard(view.file);
		});
		button.addClass(BUTTON_CLASS);
		button.createSpan({ text: "Add card" });
	}
}

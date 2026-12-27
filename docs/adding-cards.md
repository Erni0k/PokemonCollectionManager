# Adding cards

**English** · [Polski](pl/adding-cards.md)

There are five ways to add cards. By default all of them write to the **active note**, so open the note you want to add to first; the plugin can also [pick the note for you](#which-note-cards-go-to), and then you can [add cards from anywhere](#adding-cards-from-anywhere). They work in both Editing and Reading view.

| Method | Best for |
| --- | --- |
| [Search](#search) | Everyday use: find a card by name, set or number |
| [Set code + number](#set-code--number) | The fastest entry when you have the card in hand |
| [Cardmarket link](#from-a-cardmarket-link) | Cards you found or bought on Cardmarket |
| [Bulk add](#bulk-add) | Many cards at once from a typed or pasted list, in any mix of languages |
| [Manual card](#manual-cards) | Cards TCGdex doesn't know |

## Search

<picture><source media="(prefers-color-scheme: dark)" srcset="images/add-dark.webp"><img src="images/add-light.webp" alt="The Add card window with search results for Charizard ex" width="420"></picture>

Run **Add card**, or click its icon in the ribbon or the **Add card** button at the top of a [note with cards](#from-a-note-with-cards). The search window has four fields:

- **Card name** — any part of the name (`pika`, `Charizard ex`).
- **Card number** — the collector number (`58`, `062`, `TG05`). Leading zeros don't matter.
- **Set** — a set name or code. As you type, matching sets are suggested; picking one limits the search to that set.
- **Language** — which TCGdex language to search, e.g. `JA` for Japanese cards. Set names are translated per language, so the set suggestions follow this choice.

Results appear as you type. Press **Enter** or click **Search** for a full search. Each result shows the card name, set code and number — and the card image when *Enable image previews* is on. Click a result to continue to the [variant step](#variant-condition-grade-and-price).

The window stays open after each card is added (a counter shows how many you added). The set and language are kept, the name and number are cleared, and you can type the next card straight away. Click **Done** to close it.

## Set code + number

Type the set code and the collector number into the **Card number** (or name) field, exactly as printed at the bottom of the card:

```
DRI 062
DRI062
dri-062
sv10-062
```

Both the short set code (`DRI`) and the TCGdex set id (`sv10`) are accepted. Localized codes work too — for example the French code `RVD` finds *Destined Rivals*.

When a single card matches, the variant step opens immediately. If a code is unknown, the plugin looks it up on TCGdex in the background. To make every code resolve instantly and offline, run **Rebuild Pokémon set index** once (see [Commands](commands.md)).

## From a Cardmarket link

Run **Add card from Cardmarket link** and paste a single-card URL such as:

```
https://www.cardmarket.com/en/Pokemon/Products/Singles/Destined-Rivals/Pikachu-DRI062
```

The plugin reads the card name, set and number from the link and opens the search window pre-filled, so you only need to pick the variant. Links with promo codes (`…/Trick-or-Trade-2023/Pikachu-BOO23PAL-062`) and search links (`…/Search?searchString=…`) are supported as well.

## Bulk add

Run **Bulk add cards from list** and enter one card per line:

```
CODE NUMBER [xQTY] [variant] [condition] [grade] [language]
```

Examples:

```
DRI 062
DRI 062 x2 reverse LP
PAF 091 holo PSA10
sv10-021 3x
swsh12.5 GG01 holo
sv7 055 JA
# lines starting with # are ignored
```

- **Quantity** can be written as `x2`, `2x` or `×2`.
- **Variant** is free text (`reverse`, `holo`, `holo 1st`, `Reverse Holo` …) and is matched to the card's real printings. If the card has no such printing, the text is kept as a custom variant and you get a warning.
- **Condition** is one of `NM`, `LP`, `MP`, `HP`, `DMG` (default `NM`).
- **Grade** is a grading company and number, e.g. `PSA10`, `CGC 9.5`, `BGS 9`.
- **Language** is a TCGdex language code such as `JA`, `FR` or `ZH-TW` (default: your *Preferred language*). Set ids differ per language — Japanese `SV7` (*Stellar Miracle*) is not an English set — so mark non-English cards with their language. You can mix languages in one list.
- **Location** is not part of a line. With *Location column in table* on, one [Location](#location) field applies to all cards in the list.

If a set code isn't found in the line's language, the error tells you which language does have it (e.g. *it exists in JA (ステラミラクル): add JA to the line*), or suggests the zero-padded English id (`sv7` → `sv07`).

Click **Add all**. Recognised cards are inserted together, in one write per note. Lines that could not be resolved stay in the box with the reason, so you can fix and resubmit them.

## Manual cards

Some cards are not in TCGdex (certain promo bundles, regional printings, misprints). Use **Add card manually** — or the **Add manually** button in the search window — and enter the name, set, number, variant, condition, grade, language, quantity and price yourself.

Manual cards are tracked, counted and shown on the dashboard like any other card, but they have no image and no automatic price; their price is the one you enter.

## Variant, condition, grade and price

After you pick a card, the second window shows the card's set, number, rarity and a link to its Cardmarket page.

| Field | Notes |
| --- | --- |
| **Variant** | Only printings the card really has, from TCGdex: e.g. *Normal*, *Reverse Holo*, *Holo*, *Holo (1st Edition)*, *Holo (Shadowless)*, stamped or jumbo versions. A holo-only card never offers *Normal*. Choose **Custom…** for anything else (*Full Art*, *Alt Art*, *Error*). |
| **Condition** | `NM` Near Mint, `LP` Lightly Played, `MP` Moderately Played, `HP` Heavily Played, `DMG` Damaged. The price is adjusted with the [condition multiplier](prices.md#condition-pricing). |
| **Grade** | Leave empty for raw cards. For slabs enter e.g. `PSA 10`, `CGC 9.5`. Graded cards are never priced automatically. |
| **Language** | The label written to the Lang column (e.g. `EN`, `JA`). |
| **Quantity** | Defaults to the *Default quantity* setting. |
| **Price** | Filled in per variant and condition from the price source; edit it freely. |
| **Location** | Where you keep the card. Only shown with *Location column in table* on. |

### Location

With [*Location column in table*](settings.md#tables) on, the windows that add cards have a **Location** field, e.g. `Binder 2, p. 5`. As you type, it suggests the places already used in your collection. Separate several places with a semicolon (`Binder 2; Box 1`); suggestions then complete the last one. If the card already has a row, the new place is added to the ones it has. → [Locations](collection-table.md#locations)

### How duplicates are handled

A row is identified by **card + variant + condition + grade + language**. Adding the same combination again increases that row's quantity (and refreshes its price). A different variant, condition, grade or language gets its own row — so a Near Mint and a Lightly Played copy, or an English and a German copy, of the same card are tracked separately.

## Undoing a change

The message shown after cards are added has an **Undo** button. The message disappears after a few seconds; after that, run **Undo last card change**.

- One change can be undone: the last one. It is undone as a whole, also when a bulk add or a CSV import wrote to several notes.
- Each note gets back the exact text it had before. A note that the change created is deleted the way *Deleted files* is set in Obsidian: to the system trash, to the `.trash` folder or permanently. Before Obsidian 1.6.6, it always goes to the system trash. Folders are kept.
- A note is only put back if nothing in it has changed since. If you edited it, sorted its table or updated its prices, it stays as it is and a message names it. The other notes are still undone.
- The command also undoes **Move card to collection**, **Organize collection**, **Set location**, [changed quantities](collection-table.md#changing-quantities), and cards written to a trade note. When cards moved from one note to another, all the notes are put back or none of them, so no cards get lost or counted twice.
- The last change is forgotten when Obsidian closes or the plugin is turned off. The price history is never changed.

## Which note cards go to

The **Where new cards go** setting decides which note new cards are added to. It applies to all five ways of adding cards.

| Option | A Common card from *Destined Rivals* goes to |
| --- | --- |
| **Open note** (default) | The note you have open |
| **By rarity** | `Pokemon/Common.md` |
| **By set** | `Pokemon/Destined Rivals.md` |
| **By set and rarity** | `Pokemon/Destined Rivals/Common.md` |
| **Custom path** | Your own path, e.g. `Cards/{set} - {rarity}` → `Pokemon/Cards/Destined Rivals - Common.md` |

With every option except *Open note*:

- You don't need to have a note open. If the open note is a [wishlist or trade list](lists.md), the card is added to that list instead.
- Cards are never sorted into a wishlist or trade list that isn't open. If a card belongs in a note that is one, it is not added and a message tells you why.
- Notes and folders are created inside the *Collection folder* when they don't exist yet. Characters that file names can't contain are left out.
- Different spellings and translations of a rarity share one note: *Rare Holo*, *Holo Rare* and the German *Holografisch Selten* all go to *Holo Rare*. Set names are used as they appear in the table, so the same set in another language gets its own note.
- *Unsorted* takes the place of a missing rarity or set. Manual cards have no rarity, so sorting by rarity puts them in *Unsorted*.

Changing the setting affects new cards only. To move the cards you already have, use **Organize collection**.

### Adding cards from anywhere

To add a card without opening a note first:

1. In the settings, set **Where new cards go** to anything but *Open note*, for example *By set*.
2. Click the **Add card** icon in the ribbon, or run **Add card**. It works from any note, from the Decks view and with nothing open. If a wishlist or trade list is open, the card goes there instead.
3. Pick the card. It goes to its note, which is created if needed, and a message says which one.

For one-key access, assign a hotkey to **Add card** in **Settings → Hotkeys**.

With *Open note* the icon adds to the note you have open. If none is open, a message says so, and its **Open settings** button takes you to the setting.

### From a note with cards

Every note with a card table has an **Add card** button at the top, in Reading and Editing view. It always adds to that note, whatever the setting is, even if it is a wishlist or trade list. On a phone or in a narrow pane only its icon is shown. On a computer the button is hidden when *Show tab title bar* is off in Obsidian's appearance settings.

### Organizing cards you already have

**Organize collection** moves the cards in your collection notes into the notes the setting picks for them. If the setting is *Open note*, the window asks how to sort them this time.

The window first shows how many cards will move, from which note to which. Nothing changes until you click the **Move … cards** button.

- Only collection notes inside the *Collection folder* are used. [Wishlists and trade lists](lists.md) are never touched, and if a card belongs in a note that is one, the card stays where it is.
- Each row keeps its variant, condition, grade, language, quantity, price and location. If the same row is already in the other note, the quantities are added up, the price of the moved row is used and the locations of both are kept. Copies in different languages keep their own rows.
- A rarity the plugin doesn't know yet is looked up on TCGdex in the language of the row. If that fails, the card goes to *Unsorted*; run the command again when you are online to sort it.
- Emptied notes are kept, and so is all text outside the table.
- Cards are saved in the new note before they are removed from the old one. If Obsidian closes halfway, some cards can end up in both notes, but none are lost. Delete the extra rows from the old note before you run the command again, or they will be counted twice.

When it is done, the window shows the number of cards in your collection before and after, and any note that could not be written.

## Languages

TCGdex has data in 16 languages: `en`, `fr`, `de`, `es`, `it`, `pt`, `pt-br`, `nl`, `pl`, `ru`, `ja`, `ko`, `zh-cn`, `zh-tw`, `id`, `th`. The availability of cards, images and prices varies by language — English data is the most complete.

How to pick the language when adding:

- **Search window** — the **Language** dropdown.
- **Bulk add** — a language code at the end of a line, e.g. `sv7 055 JA`; lines without one use your *Preferred language*.

Asian releases have their own sets and set ids, which are not the same as the English ones even when the code looks similar: Japanese `SV7` is *Stellar Miracle*, while the English `sv07` is *Stellar Crown*, and Japanese `SV10` and English `sv10` are different sets too. Always add a card in the language it was printed in.

Cardmarket links open the card's product when TCGdex knows it. Otherwise they are built from the English version of a card, because Cardmarket uses English names. For cards that only exist in Japanese or another language, the plugin links to a Cardmarket search for the Pokémon's English name instead, or shows no link when no English name can be found (for example some Japanese trainer cards).

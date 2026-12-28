# Glassdeep: brief for translators

A casual mobile game about a mining town and one endless mine under it. The player drags a finger through dark rock, coal and ore pour down the tunnel into hoppers, the furnace melts them, a lift takes the ingots up, and the town grows. Realistic, warm, a little gruff.

Sources: `en.json` (main) and `ru.json` (use both to understand the meaning). One file per language, `src/i18n/<lang>.json`, same keys, same order.

## Rules

- Keep placeholders exactly: `{n}`, `{what}`, `{map}`, `{a}`, `{b}`, `{all}`, `{email}`.
- Address the player informally (du / tu / ty / ти / sen …), only pt-BR uses "você".
- All `say_*` lines are spoken by the foreman: a friendly bearded miner, short spoken sentences, "we" when he means the crew. Not a system message.
- Length matters, the text sits on buttons and plates. `say_*` and `help_*`: up to 80 characters. Everything else: about the English length, at most +40 %. The checker prints what is too long. Shorten by rephrasing, never by cutting a word with a dot.
- No machine-like literal translation: each string is what a good local game would say. Use the typographic quotes of the language. No em dashes.
- Uzbek: Latin script (oʻ, gʻ with U+02BB). Azerbaijani: Latin. Kazakh and Belarusian: Cyrillic.
- "Glassdeep" is a brand and stays in English.

## Terms (one word for one thing everywhere)

| EN | meaning |
|---|---|
| section | a 25 m stretch of the mine, NOT a level |
| hopper | open iron bin at the bottom that ore pours into |
| firebox | the hopper for coal, feeds the furnace |
| sand / glass | quartz sand is melted into glass; glass is cast into ingots like metal |
| ingot | bar of glass, iron, copper; also what buildings cost |
| hatch | iron trapdoor in the rock, opens and closes with a tap |
| splitter | device that sends ore left and right in turns |
| slab, black layer | rock that a pickaxe cannot dig, only dynamite breaks it |
| Collapse (`ui_fall`) | button: the section caves in and fills up again so it can be dug anew |
| prop | timber mine support; the player puts it into a tunnel to block it. NOT a stage prop |
| charge | the player's own dynamite stick |
| tough pickaxe | tool: this section's pickaxe lasts half as long again |
| Pickaxe strength (`ui_pick`) | how much digging is left |
| drift (`ui_drift`, `board_drift`, `job_drift`) | a horizontal mine tunnel; "daily drift" is a bonus section that is new every day and the same for everyone |
| till | cash box of a house, where its coins pile up |
| board | the foreman's notice board with the daily reward and jobs |
| jobs | small daily tasks |
| order (`tag_order`) | what the train wants; after "Order: smelt" come icons with numbers |
| headframe | the tower with a wheel above a mine shaft |
| canteen, forge, water tower, power station, station | buildings of the town; station = railway station |
| `b_store` / `shop` | `b_store` is a grocer's in the town; `shop` is where the player spends real money. Use different words |
| `shop_noads`, `shop_videos` | what No Ads gives: no ads between sections; videos for a reward stay |
| `good_*` | things sold in the shop |
| `kit_*` | names of four museum sets |
| finds | things found in the rock; `ui_find` "Found" is followed by the name |
| `tag_opens` | small line under a building's name: "opens at 100 m" |

## Store page

`docs/store/<lang>.json`, same fields as `docs/store/en.json`. Limits in characters: `name` 30 (starts with "Glassdeep: "), `subtitle` 30, `short` 80, `promo` 170, `keywords` 100 (comma-separated, no spaces after commas, words people really search for; no words already in the name), `full` 4000. Keep the paragraphs, capitals in headings and "•" bullets of `full`.

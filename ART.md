# Glassdeep — картинки

Все картинки игры: 3 ключевых кадра и 36 листов. Готовые файлы — в `art-src/` под именами из заголовков. `npm run art` режет их и раскладывает по `public/art/`. Тип, сетка и имена под заголовком листа — источник для `art-src/manifest.json`.

## Как работать

1. **ChatGPT.** Новый чат, первым сообщением — «Бриф стиля». Все листы делай в этом же чате.
2. **Krea или Bing.** Они не помнят чат. Добавляй «Короткий стиль» в начало каждого промпта, а в Krea ещё прикладывай выбранный ключевой кадр как style reference.
3. **Сначала только ключевые кадры 1–3.** Сделай по 2–3 варианта и выбери один стиль. Пока он не выбран, остальные листы не генерируй.
4. Потом листы по очереди волн: волны 1 хватит для уровня, волны 2 — для города.
5. Если объектов не столько, сколько просили, они слиплись или обрезаны — переделывай лист, а не исправляй руками.

**Четыре вида листов. Это важно для стекла.**

| Тип | Фон | Для чего |
| --- | --- | --- |
| `sprites` | Чисто белый | Обычные предметы, скрипт вырежет |
| `add` | Чисто чёрный | Прозрачное стекло и свет: игра накладывает их со сложением, чёрное исчезает |
| `cutblack` | Чисто чёрный | Светлые непрозрачные предметы: скрипт вырежет по внешнему контуру |
| `single` | Картинка целиком | Фоны и текстуры |

**Голубой `#BFF6FF` — только для окон зданий.** По нему скрипт находит окна и красит их в цвет игрока. На других объектах его быть не должно.

## Бриф стиля

Первое сообщение в чате ChatGPT:

```text
You are the lead artist of a premium casual mobile puzzle game (portrait 9:16) about glowing glass and colored sand by the sea. Use one consistent style for every image in this chat: polished stylized 3D render, like key art of a top-grossing casual game. Soft rounded toy-like shapes with real volume, smooth clean surfaces, NO black or dark outlines, no flat vector look, no sketchy hand-drawn look. Rich materials: thick glossy glass with bright reflections and inner glow, matte warm sandstone, pale driftwood, polished brass. Lighting: golden sunset from the top-left, warm highlights, soft violet shadows, gentle bloom.
Palette: warm sand #F2C98A, terracotta #D9825B, deep teal sea #1F7A8C, dusk violet #5B4B8A, brass #D9A441, cream #FFF4DE.
Six sand and glass colors, always the same: red #F0524F, yellow #FFC933, blue #3E8BFF, orange #FF8A2B, green #3CC76A, purple #A259FF.
Never draw text, letters, numbers, logos or watermarks.
For sprite sheets: every object complete, fully separate, with wide empty space around it, same scale and same viewing angle, in a clean grid in exactly the order I list. Use exactly the background color I ask for, perfectly flat, with no gradient, floor or scenery.
The result must look like a real polished game, never like an app, a website or a children's drawing.
Reply only with the image.
```

## Короткий стиль

Добавлять в начало каждого промпта в Krea и Bing:

```text
Polished stylized 3D render, premium casual mobile game asset, soft rounded toy-like shapes, no outlines, glossy glass, matte warm sandstone, brass details, golden sunset light from the top-left, soft violet shadows, no text, no letters, no logos.
```

---

## Ключевые кадры

### 1. key_level.png · 1024×1536 · reference

Экран уровня. По нему выбираем стиль.

```text
Key art: portrait 2:3 mockup of the puzzle level screen, front view of a big sand dune cut open like an ant farm. Top: a narrow strip of sunset sky and calm sea, with a thin game bar over it (round brass button on the left, an empty cream plaque in the center). Main area, about 70% of the height: a cross-section of warm layered sandstone with a few smooth grey-violet boulders embedded in it. In its upper part three rounded pockets are filled with fine bright sand: red, yellow and blue. Smooth curved tunnels, freshly dug by a finger, run steeply down from the pockets; bright sand streams flow through them with tiny glittering grains. At the bottom, three thick clear glass vessels stand in niches: a vase half full of red sand, a jar almost full of yellow sand, a round flask just starting to fill with blue sand. Under them a warm orange furnace glow. Bottom bar: a long horizontal energy bar made of brass and glass with a small shovel at its left end, and three round empty booster buttons. Everything readable, uncluttered, beautiful. No text.
```

### 2. key_town.png · 1024×1536 · reference

Город, главный экран.

```text
Same style as the previous image. Key art: portrait 2:3 mockup of the home screen, a small seaside town of glassmakers at dusk seen from above at a 3/4 angle, one continuous painted world without any visible grid, tiles or cards. A curved bay with calm teal water reflecting lights, a sandy beach, a short wooden pier with a small boat. Around it: a glassblower's workshop with a glowing furnace chimney, a fisherman's cottage, a lantern shop, a small glass greenhouse. The windows of the buildings glow in different colors: red, yellow, blue, purple. Cobblestone paths, string lights, a few round coastal pines. The outer land is still dark wild dunes and rocks, waiting to be lit. Top bar: three empty cream-and-brass plaques with icons only (a glass gem, a gold coin, a glowing light bulb). Bottom center: a big glossy amber glass play button, empty. Next to it a cute otter glassblower in a leather apron with brass goggles on the forehead, waving. Small round brass buttons at the sides. No text.
```

### 3. key_melt.png · 1024×1536 · reference

Момент плавки: главный кадр для рекламы.

```text
Same style as the previous images. Key art: portrait 2:3, the reward moment of the level. The background is dark and out of focus. In the center a beautiful purple glass vase has just been formed from molten sand: its lower half is still glowing orange-hot, the upper half is already clear, thick, glossy glass with bright reflections. Sparks, soft light rays and a few glittering sand grains float around it. Warm furnace light from below. Magical, satisfying, premium. No text.
```

---

## Волна 1 — уровень

### 4. bg_level.png · 1024×1536 · single · ui

```text
Same style as the chosen key art. Portrait 2:3 background of the level screen: the top 15% shows a sunset sky with soft clouds and a calm teal sea on the horizon; below it, a plain smooth warm sandstone surface with very soft large color variation fills the rest, darker toward the left and right edges and toward the bottom. No objects, no tunnels, no vessels, no buttons. Calm, low contrast, so game elements stay readable on top. No text.
```

### 5. tex_soil.png · 1024×1024 · single · tiles

```text
Same style. Seamless tileable square texture, flat front view: compact warm sandstone soil of a dune in cross-section, fine horizontal wavy layers in close shades of sand and terracotta, a few tiny shells and pebbles. Even lighting, no big details, no shadows at the borders, all four edges must tile perfectly.
```

### 6. tex_tunnel.png · 1024×1024 · single · tiles

```text
Same style. Seamless tileable square texture, flat front view: the back wall inside a dug tunnel, dark violet-brown compact sand, soft and slightly blurred, low contrast, much darker than the soil texture so bright colored sand stands out on it. Even lighting, all four edges must tile perfectly.
```

### 7. stones.png · 1536×1024 · sprites 3×2 · level

Имена: `stone_round`, `stone_wide`, `stone_tall`, `stone_wedge_l`, `stone_wedge_r`, `stone_small`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate smooth grey-violet boulders, strict front view, matte with soft highlights, clean rounded silhouettes, no ground shadow: 1) round boulder, 2) wide flat boulder with a domed top, 3) tall narrow boulder, 4) wedge with a steep slope going down to the left, 5) wedge with a steep slope going down to the right, 6) small round stone.
```

### 8. moulds.png · 1536×1024 · add 3×2 · level

Имена: `mould_tumbler`, `mould_vase`, `mould_jar`, `mould_flask`, `mould_lantern`, `mould_bowl`. По этому листу строятся маски полости, поэтому нужен строгий вид спереди.

```text
Same style. Sprite sheet on a flat pure black background, 3×2 grid, 6 separate EMPTY vessels made of thick colorless transparent glass, strict front view with no perspective (orthographic), perfectly symmetrical, each with a wide open top. Only the glass walls, rims and bright reflections are visible, the inside is pure black. Shoulders and walls are steep, no flat horizontal shoulders. 1) simple tumbler, 2) tall elegant vase, 3) wide jar, 4) round flask with a short wide neck, 5) lantern body, 6) deep bowl. No lids, no contents, no shadows, no colored tint.
```

### 9. glassware.png · 1536×1024 · cutblack 3×2 · goods

Имена: `glass_tumbler`, `glass_vase`, `glass_jar`, `glass_flask`, `glass_lantern`, `glass_bowl`. Стекло нейтральное: 6 цветов даёт игра.

```text
Same style. Sprite sheet on a flat pure black background, 3×2 grid: the same 6 vessels as in the previous image, in the same order, now as finished precious glass art pieces. Thick, mostly opaque milky white-silver glass with soft swirls, bright rim light and strong glossy reflections, elegant decorative ribs; the black background must not show through the glass. Only white, silver and light grey tones, no color, because the game will tint them. Front view. No shadows.
```

### 10. devices_1.png · 1536×1024 · sprites 3×2 · level

Имена: `gate_closed`, `gate_open`, `seesaw`, `mixer`, `fan`, `spring_shell`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate small mechanisms for a sand puzzle, strict front view, brass and pale driftwood, no light-blue color: 1) horizontal brass sliding gate, closed, with a round handle, 2) the same gate slid open, 3) small wooden seesaw paddle on a brass pivot, tilted, 4) deep brass mixing bowl with a small stirring wheel and a hole in the bottom, 5) big spiral seashell used as a wind fan, opening facing right, 6) round brass funnel. No shadows.
```

### 11. devices_2.png · 1536×1024 · sprites 3×2 · level

Имена: `shell_in`, `shell_out`, `heater_off`, `heater_on`, `hot_stone`, `glass_plug`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate objects, strict front view, no light-blue color: 1) large pink seashell with its opening facing up, 2) the same pink seashell with its opening facing down, 3) small brass brazier with dark coals, 4) the same brazier with bright glowing coals, 5) dark volcanic stone with glowing orange cracks, 6) small lump of rough melted amber glass. No shadows, no smoke.
```

### 12. furnace.png · 1536×1024 · sprites 1×1 · level

Имя: `furnace`. Стоит под формами на всю ширину поля.

```text
Same style. One single object on a flat pure white background: a long low glassmaker's furnace seen strictly from the front, warm terracotta bricks with brass bands, a row of four small arched openings with an orange fire glow inside, flat top surface where glass vessels can stand. Very wide and low proportions, about 5:1, centered. No shadow, no vessels, no smoke.
```

### 13. fx.png · 1536×1024 · add 3×2 · fx

Имена: `fx_spark`, `fx_glow`, `fx_rays`, `fx_flare`, `fx_ember`, `fx_dust`

```text
Same style. Sprite sheet on a flat pure black background, 3×2 grid, 6 separate soft light effects in white and pale gold only: 1) four-point sparkle, 2) round soft glow, 3) circle of soft light rays, 4) horizontal lens flare, 5) small glowing ember, 6) small cloud of glittering dust. No objects.
```

### 14. ui_1.png · 1536×1024 · sprites 3×3 · ui

Имена: `btn_amber`, `btn_green`, `btn_cream`, `btn_round`, `btn_close`, `panel_wood`, `window_cream`, `ribbon`, `plaque`

```text
Same style. Sprite sheet on a flat pure white background, 3×3 grid, 9 separate empty game UI elements, strict front view, glossy, with bevels and highlights, no icons, no light-blue color: 1) wide rounded button of amber glass in a brass frame, 2) the same button in green glass, 3) the same button in cream enamel, 4) round brass button with a cream face, 5) small round red glass button with a white X, 6) square panel of pale driftwood with brass corners, 7) square cream paper window with a thin brass frame, 8) wide purple silk ribbon banner, empty, 9) wide low cream plaque with rounded brass ends. All surfaces empty and even, so they can be stretched. No shadows.
```

### 15. ui_2.png · 1536×1024 · sprites 3×2 · ui

Имена: `bar_shovel_empty`, `bar_shovel_fill`, `bar_empty`, `bar_fill`, `slot`, `hand`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate game UI elements, strict front view, no light-blue color: 1) long horizontal empty tube with a dark inside and brass end caps, 2) long horizontal glossy amber glass bar with rounded ends that fits inside the tube, 3) long thin dark violet rounded bar, 4) long thin glossy green rounded bar, 5) empty round booster slot with a dark center and a brass rim, 6) cartoon white glove hand pointing with the index finger to the top-left. No shadows.
```

### 16. icons_1.png · 1024×1024 · sprites 3×3 · icons

Имена: `coin`, `glass`, `light`, `star_on`, `star_off`, `shovel`, `lock`, `gear`, `chest`

```text
Same style. Icon sheet on a flat pure white background, 3×3 grid, 9 separate chunky glossy icons, bold and readable at 48 pixels, same size, slightly tilted 3/4 view, no light-blue color: 1) thick gold coin with an embossed wave, 2) faceted purple glass gem, 3) glowing yellow light bulb with a brass base, 4) puffy golden star, 5) the same star in dull grey-violet, 6) small brass shovel with a wooden handle, 7) brass padlock, 8) brass gear, 9) closed wooden treasure chest with brass bands. No shadows.
```

### 17. icons_2.png · 1024×1024 · sprites 3×3 · icons

Имена: `chest_open`, `cork`, `sieve`, `big_shovel`, `shop`, `quests`, `gift`, `video`, `noads`

```text
Same style. Icon sheet on a flat pure white background, 3×3 grid, 9 separate chunky glossy icons, bold and readable at 48 pixels, same size, slightly tilted 3/4 view, no light-blue color: 1) open wooden treasure chest full of gold coins, 2) big bottle cork, 3) round brass sieve with a mesh, 4) large golden shovel with a sparkle, 5) small shop stall with a striped awning, 6) rolled paper scroll with a red ribbon, 7) red gift box with a yellow bow, 8) purple video screen with a white play triangle, 9) the same video screen crossed out by a red bar. No shadows.
```

### 18. icons_3.png · 1024×1024 · sprites 3×3 · icons

Имена: `back`, `restart`, `check`, `undo`, `hammer`, `crate`, `calendar`, `collection`, `palette`

```text
Same style. Icon sheet on a flat pure white background, 3×3 grid, 9 separate chunky glossy icons, bold and readable at 48 pixels, same size, no light-blue color: 1) thick brass arrow pointing left, 2) circular brass restart arrow, 3) thick green check mark, 4) curved orange undo arrow, 5) wooden mallet, 6) closed wooden storage crate, 7) blank calendar page with a red top and a golden star, 8) small display shelf with three colored glass vases, 9) painter's palette with six drops of glass: red, yellow, blue, orange, green, purple. No shadows.
```

### 19. color_marks.png · 1536×1024 · sprites 3×2 · icons

Имена: `mark_red`, `mark_yellow`, `mark_blue`, `mark_orange`, `mark_green`, `mark_purple`. Значки цвета для дальтоников.

```text
Same style. Icon sheet on a flat pure white background, 3×2 grid, 6 separate round glossy glass badges with a thin brass rim, front view, each with one simple bold cream symbol inside: 1) red badge with a flame, 2) yellow badge with a sun, 3) blue badge with a water drop, 4) orange badge with a seashell, 5) green badge with a leaf, 6) purple badge with a crescent moon. Same size, no shadows.
```

---

## Волна 2 — город

### 20. tex_grass.png · 1024×1024 · single · tiles

```text
Same style. Seamless tileable square texture, seen from directly above: short soft coastal grass at dusk, muted green with a warm tint, tiny pale flowers, very low contrast, no large details, all four edges must tile perfectly.
```

### 21. tex_beach.png · 1024×1024 · single · tiles

```text
Same style. Seamless tileable square texture, seen from directly above: fine warm beach sand at dusk with very soft wind ripples and a few tiny shells, low contrast, all four edges must tile perfectly.
```

### 22. tex_water.png и tex_path.png · 1024×1024 · single · tiles

Две картинки, два промпта.

```text
Same style. Seamless tileable square texture, seen from directly above: calm deep teal sea water at dusk with soft gentle ripples and faint warm reflections, low contrast, no foam, no shore, all four edges must tile perfectly.
```

```text
Same style. Seamless tileable square texture, seen from directly above: a path of small rounded warm-grey cobblestones with sand between them, even, low contrast, all four edges must tile perfectly.
```

### 23. otter.png · 1536×1024 · sprites 3×2 · hero

Имена: `wave`, `point`, `happy`, `sad`, `think`, `sleep`

```text
Same style. Character sheet on a flat pure white background, 3×2 grid: the SAME cute chubby brown otter glassblower in 6 poses, full body, identical design in every pose: leather apron, brass goggles on the forehead, small red neckerchief, big friendly eyes. No light-blue color. 1) waving hello, 2) pointing to the left with one paw, 3) jumping with joy, 4) sad with drooping ears, 5) thinking with a paw on the chin, 6) curled up asleep. No shadows, no text.
```

### Общее для всех построек

Листы 24–27: по 4 здания, чтобы хватало деталей. Перед каждым прикладывай `key_town.png`.

### 24. buildings_1.png · 1024×1024 · sprites 2×2 · buildings

Имена: `workshop`, `cottage`, `lantern_shop`, `cafe`

```text
Same style as the town key art. Sprite sheet on a flat pure white background, 2×2 grid, 4 separate complete buildings, all in the same 3/4 view from above, facing down-left, same scale, each standing on a tiny patch of sandy ground, warm terracotta, cream plaster, driftwood and brass. IMPORTANT: every window pane is filled with one flat even pale cyan color #BFF6FF without reflections, and this pale cyan appears nowhere else. 1) glassblower's workshop with a big round furnace chimney and glass vases by the door, 2) small fisherman's cottage with nets and a round window, 3) lantern shop with many hanging lanterns and a big display window, 4) cozy seaside cafe with a striped awning and two small tables. No people, no text, no signs with letters, no cast shadows on the white.
```

### 25. buildings_2.png · 1024×1024 · sprites 2×2 · buildings

Имена: `greenhouse`, `flower_shop`, `boathouse`, `tea_house`

```text
Same style as the town key art. Sprite sheet on a flat pure white background, 2×2 grid, 4 separate complete buildings, all in the same 3/4 view from above, facing down-left, same scale as the previous buildings, each on a tiny patch of sandy ground. IMPORTANT: every window pane is filled with one flat even pale cyan color #BFF6FF without reflections, and this pale cyan appears nowhere else. 1) glass greenhouse with a brass frame and a domed roof, 2) flower shop covered with climbing flowers, buckets of flowers in front, 3) wooden boathouse with a small boat inside, 4) two-storey tea house with curved roofs and round windows. No people, no text, no cast shadows on the white.
```

### 26. buildings_3.png · 1024×1024 · sprites 2×2 · buildings

Имена: `clock_tower`, `aquarium`, `music_hall`, `observatory`

```text
Same style as the town key art. Sprite sheet on a flat pure white background, 2×2 grid, 4 separate complete buildings, all in the same 3/4 view from above, facing down-left, same scale as the previous buildings, each on a tiny patch of sandy ground. IMPORTANT: every window pane is filled with one flat even pale cyan color #BFF6FF without reflections, and this pale cyan appears nowhere else. 1) slender clock tower with a blank round clock face without numbers or hands, 2) round aquarium building with a big curved window, 3) small elegant music hall shaped like a seashell with tall windows, 4) observatory with a brass dome and a telescope. No people, no text, no cast shadows on the white.
```

### 27. buildings_4.png · 1024×1024 · sprites 2×2 · buildings

Имена: `carousel`, `ferry`, `lighthouse`, `order_stand`

```text
Same style as the town key art. Sprite sheet on a flat pure white background, 2×2 grid, 4 separate complete buildings, all in the same 3/4 view from above, facing down-left, same scale as the previous buildings. IMPORTANT: every window pane and lamp glass is filled with one flat even pale cyan color #BFF6FF without reflections, and this pale cyan appears nowhere else. 1) small carousel pavilion with seahorse figures, 2) ferry station with a short wooden pier, 3) tall majestic lighthouse with a big lamp room, the most beautiful building of the set, 4) small wooden order stand with an empty board and a brass bell. No people, no text, no cast shadows on the white.
```

### 28. wild.png · 1536×1024 · sprites 4×2 · map

Имена: `dune_big`, `dune_small`, `rocks_big`, `rocks_small`, `dry_grass`, `driftwood`, `pine`, `palm`

```text
Same style. Sprite sheet on a flat pure white background, 4×2 grid, 8 separate wild seaside objects in the same 3/4 view from above as the buildings, no light-blue color: 1) big sand dune, 2) small sand dune, 3) group of large grey-violet rocks, 4) small group of rocks, 5) clump of dry dune grass, 6) piece of driftwood, 7) round coastal pine tree, 8) short leaning palm tree. No cast shadows on the white, no text.
```

### 29. decor_1.png · 1536×1024 · sprites 3×2 · decor

Имена: `lamp`, `bench`, `flower_pot`, `glass_fish`, `barrel`, `string_lights`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate town decorations in the same 3/4 view from above as the buildings, no light-blue color: 1) brass street lamp with an amber glass shade, 2) driftwood bench, 3) terracotta pot with pink flowers, 4) orange glass fish sculpture on a small stone base, 5) wooden barrel with colored glass balls, 6) two short poles with a string of colorful glass lights between them. No cast shadows on the white, no text.
```

### 30. decor_2.png · 1536×1024 · sprites 3×2 · decor

Имена: `fountain`, `glass_tree`, `hammock`, `anchor`, `sandcastle`, `arch`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate town decorations in the same 3/4 view from above as the buildings, no light-blue color: 1) small round stone fountain with green glass details, 2) decorative tree with leaves of red and purple glass, 3) hammock between two posts, 4) old anchor decorated with flowers, 5) detailed sandcastle with small flags, 6) garden arch with yellow stained glass. No cast shadows on the white, no text.
```

### 31. decor_3.png · 1536×1024 · sprites 3×2 · decor

Имена: `gazebo`, `glass_whale`, `balloon`, `piano`, `campfire`, `wind_chimes`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate premium town decorations in the same 3/4 view from above as the buildings, no light-blue color: 1) elegant gazebo with a purple glass dome, 2) large deep-blue glass whale sculpture, 3) striped hot-air balloon tied to the ground, 4) open-air grand piano made of amber glass, 5) cozy campfire with log seats, 6) tall stand with colorful glass wind chimes. No cast shadows on the white, no text.
```

### 32. guests.png · 1536×1024 · sprites 3×2 · guests

Имена: `captain`, `florist`, `astronomer`, `child`, `musician`, `grandma`. Гости с заказами.

```text
Same style. Character sheet on a flat pure white background, 3×2 grid, 6 separate friendly animal characters as head-and-shoulders busts, front 3/4 view, warm smiles, same size, no light-blue color: 1) old walrus sea captain with a cap, 2) rabbit florist with flowers in her hair, 3) owl astronomer with round glasses, 4) small excited fox child, 5) elegant heron musician with a bow tie, 6) kind hedgehog grandmother with a shawl. No shadows, no text.
```

### 33. boats.png · 1536×1024 · sprites 2×2 · map

Имена: `boat_right`, `boat_left`, `rowboat`, `pier`

```text
Same style. Sprite sheet on a flat pure white background, 2×2 grid, 4 separate objects in the same 3/4 view from above as the buildings, no water drawn, no light-blue color: 1) small cozy wooden sailboat with a cream sail, bow pointing right, 2) the same sailboat, bow pointing left, 3) small empty rowboat, 4) short straight wooden pier. No cast shadows on the white, no text.
```

### 34. chests.png · 1536×1024 · sprites 3×2 · rewards

Имена: `chest_wood`, `chest_brass`, `chest_glass`, `chest_wood_open`, `chest_brass_open`, `chest_glass_open`

```text
Same style. Sprite sheet on a flat pure white background, 3×2 grid, 6 separate treasure chests, front 3/4 view, same size, no light-blue color. Top row closed: 1) wooden chest with rope details, 2) brass chest with seashell ornaments, 3) luxurious purple glass chest with a gold frame. Bottom row, the same three chests open with a warm golden glow inside: 4) wooden, 5) brass, 6) purple glass. No shadows, no text.
```

---

## Волна 3 — магазин приложений

### 35. splash.png · 1024×1536 · single · store

```text
Same style as the chosen key art. Portrait 2:3 loading screen: a glowing seaside town of glassmakers at dusk around a calm bay, windows shining in many colors, a lighthouse with a warm beam. In the foreground the otter glassblower holds up a shining purple glass vase and looks at it with wonder. The top third is calm sky, empty for a logo. No text.
```

### 36. app_icon.png · 1024×1024 · single · store

```text
Mobile app icon, square, full-bleed, no rounded corners, no transparency, same style: one big glossy round glass flask in the center, half filled with layered bright sand (purple, orange, yellow), sand still pouring in from the top in a glittering stream, warm sunset gradient background, strong glow. Bold, simple, readable at 48 pixels. No text.
```

### 37. store_bg.png · 1024×1536 · single · store

```text
Same style. Portrait 2:3 background for app store screenshots: warm sunset gradient from amber to dusk violet, soft bokeh lights, a few glittering sand grains, gentle dunes at the very bottom. Calm and plain in the middle and at the top. No objects, no text.
```

### 38. feature.png · 1536×1024 · single · store

Баннер Google Play, обрезается до 1024×500: важное — в средней трети.

```text
Same style. Wide 3:2 banner. All important content sits in the middle horizontal band, about half of the height; above and below it only sky and sand. In the band: on the left, streams of red, yellow and blue sand pour through curved tunnels into glass vessels; on the right, the glowing glass town by the sea with a lighthouse; in the center, the otter glassblower with a shining glass vase. No text.
```

### 39. logo_plate.png · 1536×1024 · sprites 1×1 · ui

Имя: `logo_plate`. Надпись поверх рисует игра.

```text
Same style. One single object on a flat pure white background: an empty decorative plate for a game logo, wide rounded shape of amber and purple glass in a brass frame, a small pile of glittering sand at the bottom, a tiny lighthouse on top. The center is smooth and empty for lettering. No text, no letters, no shadow, no light-blue color.
```

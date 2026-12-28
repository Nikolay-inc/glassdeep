# Glassdeep — картинки

Промпты для Bing Image Creator. Стиль вписан в каждый, потому что Bing не помнит прошлые картинки. Все короче 480 символов.

## Для владельца

1. Скопируй промпт, выбери указанный формат, скачай лучший вариант. Папки и имена не важны.
2. Напиши Claude Code: «новые картинки». Он сам найдёт их в Загрузках, проверит, вырежет и подключит, а потом даст следующие промпты.
3. Не меняй первые слова промпта: Bing делает из них имя файла, по нему Claude Code узнаёт картинку.
4. Работай одной моделью Bing до конца, иначе стиль поплывёт.

## Для Claude Code

Правила приёма — в PLAN.md, раздел «Приём картинок». Типы:

| Тип | Что делать |
| --- | --- |
| `white` | Вырезать с белого фона, убрать тень под предметом и белое внутри колец и рам |
| `green` | Вырезать с белого фона, зелёное внутри сделать прозрачным. Из зелёного построить маску полости: она задаёт стенки бункера в физике |
| `texture` | Сделать бесшовной, выровнять яркость, построить карты нормалей и высот |
| `full` | Картинка целиком. `ref_*` — в `docs/art-ref/`, в игру не входят |

Если в строке указаны имена через запятую или `1..6`, лист нарезается слева направо, сверху вниз. У домов окна бледно-голубые: по этому цвету строится маска `.win.png`, голубое вне окон в неё не попадает.

## Волна 1. Стиль и первый участок (этап 1)

Сначала три образца: по ним сверяется всё остальное.

- [x] **ref_dig** · `full` · 2:3 · образец: копание

```text
Mine tunnel cross-section for a puzzle game: dark brown rock cut open from the side, a miner's lantern lights freshly dug curved tunnels, shiny black coal and rusty iron ore pour down in streams of chunky lumps, wooden supports, dust in the light beam. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Dark around the light, dramatic, no people, no text.
```

- [x] **ref_smelter** · `full` · 2:3 · образец: плавильня

```text
Underground smelter for a mining game: brick and riveted iron furnace in a dark rock cave, two iron hoppers above it full of coal and ore, glowing yellow molten metal pours into a mould, sparks, a minecart with a hot ingot on rails, lanterns on wooden beams. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Front view, no people, no text.
```

- [x] **ref_town** · `full` · 2:3 · образец: город

```text
Mining town at dusk seen from the side: tall wooden and iron headframe with a big wheel, brick smelter with smoking chimneys, wooden miner houses with glowing windows, railway, pine trees and mountains behind. Below the street the ground is cut open and a mine shaft goes down. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. No people, no text.
```

- [x] **tex_clay** · `texture` · 1:1 · порода зоны 1

```text
Clay earth wall texture: reddish brown compact soil with small stones, thin roots and faint horizontal layers. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [x] **tex_rock** · `texture` · 1:1 · порода зоны 2

```text
Brown rock wall texture: rough layered brown stone with cracks and chipped edges, slightly damp. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [x] **tex_wall** · `texture` · 1:1 · задняя стена ходов

```text
Mined tunnel wall texture: dark grey-brown rock with pickaxe marks and small chips, dusty. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [x] **lumps_coal** · `white` · 3:2 · куски угля · нарезать: lump_coal_1..6

```text
Coal lumps, six separate pieces: jet black, sharp glossy facets, different shapes. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [x] **lumps_iron** · `white` · 3:2 · куски железной руды · нарезать: lump_iron_1..6

```text
Iron ore lumps, six separate pieces: heavy rusty red-brown stone with dark metallic grey veins, different shapes. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [x] **lumps_quartz** · `white` · 3:2 · куски кварцевого песка · нарезать: lump_quartz_1..6

```text
Quartz sandstone lumps, six separate pieces: pale cream crumbly stone with sparkling grains, different rounded shapes. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **pile_coal** · `texture` · 1:1 · россыпь угля

```text
Coal pile texture: small crushed black coal pieces packed tightly together, tiny glossy highlights. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **pile_iron** · `texture` · 1:1 · россыпь железной руды

```text
Iron ore pile texture: small crushed rusty red-brown ore pieces packed tightly together, tiny metallic glints. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **pile_quartz** · `texture` · 1:1 · россыпь песка

```text
Quartz sand pile texture: pale cream coarse sand with small sparkling crystals, packed tightly. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [x] **hopper** · `green` · 1:1 · бункер, внутри зелёное для вырезания

```text
Iron ore hopper: big riveted rusty iron bin, very wide open top, walls narrow toward a small bottom, thick frame. The whole front is cut away, and the inside is one flat pure bright green color. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **firebox** · `green` · 1:1 · топка для угля, внутри зелёное

```text
Coal firebox hopper: heavy black cast iron bin with brass bolts, very wide open top, walls narrow toward the bottom, thick frame. The whole front is cut away, and the inside is one flat pure bright green color. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **furnace** · `white` · 3:2 · печь, очень низкая и длинная

```text
Long low mine furnace: dark sooty bricks, riveted iron bands, four small round openings with orange fire inside, completely flat empty top, very wide and low, perfectly horizontal like a 2D side-scroller sprite. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **minecart** · `white` · 1:1 · вагонетка

```text
Empty mine cart: rusty riveted iron tub on four spoked wheels, worn wooden edge. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **mould** · `white` · 3:2 · форма для слитка

```text
Casting mould for a metal ingot: low heavy iron tray with an empty rectangular hollow, scorched edges. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **lantern** · `white` · 1:1 · лампа на стену

```text
Old miner oil lantern hanging on a short iron hook, brass and glass, lit with a small warm flame. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **support** · `white` · 1:1 · деревянная крепь

```text
Mine tunnel support frame: two thick rough wooden posts and one wooden beam on top, iron brackets, empty between the posts. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **boulders** · `white` · 3:2 · валуны, которые не копаются · нарезать: boulder_1..6

```text
Granite boulders, six separate pieces: hard grey rock with cracks and mica sparkle: round, wide, tall, triangular, small, large. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

## Волна 2. Поверхность и панель (пункт 1.9)

- [x] **sky** · `full` · 2:3 · небо и терриконы Донбасса, вертикальная

```text
Vertical dusk background of the Donbas steppe: huge cone-shaped coal mine spoil tips, bare steep slopes of dark grey and burnt red shale with rain gullies, the biggest peak in the middle of the image. Dark flat steppe with low tree belts and a few poplars in the lower third, light mist. Deep blue to orange sky with first stars. Realistic cinematic 3D game art. Empty, calm, no mountains, no snow, no pine trees, no buildings, no people, no text
```

- [x] **headframe** · `white` · 2:3 · старый копёр

```text
Old wooden mine headframe tower: thick timber legs, iron braces, one big spoked cable wheel on top, open inside. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [x] **b_smelter** · `white` · 1:1 · плавильня в городе

```text
Small brick smelter building with two tall sooty chimneys, iron roof, big closed iron door. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [x] **b_house** · `white` · 1:1 · дом шахтёра

```text
Small wooden miner house: weathered planks, patched metal roof, stone chimney, porch with a lantern. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [x] **foreman** · `white` · 2:3 · бригадир

```text
Mine foreman character, full body: sturdy friendly man with a short grey beard, helmet with a headlamp, suspenders, rolled sleeves, leather gloves, one hand waving. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **lift** · `white` · 2:3 · клеть

```text
Mine shaft elevator cage: open iron frame with mesh sides, wooden floor, ring for a cable on top, empty. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **hatch** · `white` · 1:1 · люк

```text
Round heavy iron mine hatch, closed, thick ring with bolts, small wheel handle in the middle, scratched yellow paint. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **ui** · `white` · 3:2 · панель и кнопки · нарезать: ui_button, ui_button_red, ui_round, ui_panel, ui_plate, ui_tube

```text
Game interface pieces, six separate empty shapes: 1 wide iron button with brass rim, 2 same button in red, 3 round button, 4 square riveted panel, 5 wide low plate, 6 long horizontal glass tube with brass ends. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **icons_1** · `white` · 3:2 · иконки панели · нарезать: ic_pickaxe, ic_collapse, ic_mine, ic_coin, ic_depth, ic_lock

```text
Mining game icons, six separate chunky objects: 1 pickaxe, 2 falling rocks, 3 mine entrance with rails, 4 gold coin with a pickaxe on it, 5 brass depth gauge without numbers, 6 iron padlock. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **ingots** · `white` · 3:2 · слитки и стекло · нарезать: ingot_glass, ingot_iron, ingot_copper, ingot_steel, ingot_gold, ingot_coal

```text
Metal ingots and goods, six separate objects: 1 stack of clear glass panes, 2 dark iron bar, 3 orange copper bar, 4 bright steel bar, 5 gold bar, 6 small sack of coal. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

## Волна 3. Глубина (этап 3)

- [ ] **tex_granite** · `texture` · 1:1 · порода зоны 3

```text
Granite rock wall texture: cold grey stone with dark cracks, thin copper-green veins and tiny mica sparkles. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **lumps_copper** · `white` · 3:2 · куски медной руды · нарезать: lump_copper_1..6

```text
Copper ore lumps, six separate pieces: orange-brown metal with bright green and turquoise crust, different shapes. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **pile_copper** · `texture` · 1:1 · россыпь медной руды

```text
Copper ore pile texture: small crushed orange-brown and turquoise-green ore pieces packed tightly together. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **devices** · `white` · 3:2 · устройства · нарезать: gate_closed, gate_open, splitter, dynamite, detonator, chute

```text
Mine devices, six separate objects: 1 closed iron slide gate, 2 open iron slide gate, 3 iron triangle flow splitter, 4 bundle of dynamite sticks with a fuse, 5 detonator box with a plunger, 6 short iron chute. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **girder** · `white` · 3:2 · стальная балка полка, на ней стоит люк

```text
One long horizontal steel girder, riveted old I-beam with ribs, dark iron with orange rust, straight, full length visible. Realistic detailed 3D game asset, warm light from the top left. Strict front view, no perspective, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **finds_gems** · `white` · 3:2 · находки: самоцветы · нарезать: gem_1..6

```text
Raw gemstones in rock, six separate pieces: ruby, sapphire, emerald, amethyst, topaz, diamond, each in a small piece of dark stone. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **finds_fossils** · `white` · 3:2 · находки: окаменелости · нарезать: fossil_1..6

```text
Fossils, six separate pieces: ammonite, trilobite, fish skeleton in stone, dinosaur tooth, fern print, amber with an insect. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **finds_things** · `white` · 3:2 · находки: старые вещи · нарезать: thing_1..6

```text
Old lost miner things, six separate objects: rusty pocket watch, broken lantern, old helmet, tin mug, iron key, small locked chest. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **finds_relics** · `white` · 3:2 · находки: древности степи · нарезать: relic_1..6

```text
Ancient steppe relics, six separate objects: golden Scythian comb with animals, round bronze mirror with a handle, small clay amphora, old silver coin, bronze arrowhead, small stone idol statue. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

## Волна 4. Город (этап 4)

- [ ] **b_canteen** · `white` · 1:1 · столовая

```text
Miners canteen building: brick and wood, wide porch, long bench, smoking kitchen chimney. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_workshop** · `white` · 1:1 · мастерская

```text
Mine workshop building: big wooden doors, iron roof, tools and wheels leaning on the wall. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_store** · `white` · 1:1 · лавка

```text
General store building: wooden false front, striped awning, crates and barrels by the door, blank sign. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_station** · `white` · 1:1 · вокзал

```text
Small railway station building: brick walls, wooden platform roof, round clock without numbers. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_forge** · `white` · 1:1 · кузница

```text
Blacksmith forge building: stone walls, open front with an anvil, big chimney, orange glow inside. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_watertower** · `white` · 1:1 · водонапорная башня

```text
Water tower: large round wooden tank with iron hoops on tall iron legs, ladder, small hut below. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_bank** · `white` · 1:1 · банк

```text
Small town bank building: solid grey stone, two columns, heavy iron door, blank sign. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_school** · `white` · 1:1 · школа

```text
Small mining town school: white painted planks, bell tower on the roof, wide steps. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_museum** · `white` · 1:1 · музей

```text
Small museum building: dark brick, tall arched windows, green copper roof, stone steps. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_power** · `white` · 1:1 · электростанция

```text
Old coal power station: dark brick hall, three tall chimneys, pipes, round tanks, power lines. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **b_headframe** · `white` · 2:3 · большой копёр

```text
Huge steel mine headframe tower: riveted girders, two giant cable wheels on top, lamps, small engine house at the base. Realistic detailed 3D game asset. Strict side view, whole building visible, all windows are flat plain pale cyan, plain pure white background, no ground, no shadow, no text.
```

- [ ] **props** · `white` · 3:2 · мелочи города · нарезать: prop_lamp, prop_barrels, prop_logs, prop_fence, prop_bush, prop_poplar

```text
Mining town props, six separate objects: 1 iron street lamp, 2 barrels and crates, 3 pile of logs, 4 wooden fence piece, 5 round acacia bush, 6 tall narrow poplar tree. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **train** · `white` · 3:2 · поезд для заказов

```text
Small old black steam locomotive with one open cargo wagon, brass details, side view. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

- [ ] **guests** · `white` · 3:2 · заказчики, портреты · нарезать: guest_1..6

```text
Portraits of six friendly town people, head and shoulders: banker with a hat, woman train driver, old geologist, young mechanic girl, cook, teacher with glasses. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

## Волна 5. Магазин приложений (этап 10)

- [ ] **app_icon** · `full` · 1:1 · иконка

```text
App icon of a mining game: a glowing miner's lantern lights a pickaxe stuck in dark rock with shining gold and blue crystals, strong warm light, bold and simple. Realistic cinematic 3D game art. Full square image, no rounded corners, no text
```

- [ ] **splash** · `full` · 2:3 · заставка

```text
Game loading screen: a miner with a headlamp stands at the edge of a huge deep mine and looks down, glowing lanterns, ore veins sparkle in the walls, the small lit town is far above. Realistic cinematic 3D game art, epic, warm and blue light. Calm empty top third, no text
```

## Волна 6. Зоны 4 и 5 (этап 11)

- [ ] **tex_slate** · `texture` · 1:1 · порода зоны 4

```text
Wet slate rock wall texture: dark blue-grey thin layers with water drops and shine. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **tex_basalt** · `texture` · 1:1 · порода зоны 5

```text
Volcanic basalt wall texture: black cracked stone with thin faint glowing orange lava lines. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **lumps_gold** · `white` · 3:2 · куски золотой руды · нарезать: lump_gold_1..6

```text
Gold ore lumps, six separate pieces: dark quartz stone with bright gold veins and nuggets, different shapes. Realistic detailed 3D game asset, warm light from the top left. 3x2 grid, wide gaps, strict front view, plain pure white background, no ground, no shadow, no text.
```

- [ ] **pile_gold** · `texture` · 1:1 · россыпь золотой руды

```text
Gold ore pile texture: small crushed dark quartz pieces with bright gold flakes packed tightly together. Realistic 3D game material, flat front view, even light, low contrast, no big details, fills the whole image, seamless edges, no text.
```

- [ ] **pump** · `white` · 1:1 · насос

```text
Old mine water pump: green painted iron machine with a big wheel, pipes and a pressure gauge without numbers. Realistic cinematic 3D game art, highly detailed worn materials, warm lantern light from the top left. Strict front view, no perspective, whole object visible, centered, plain pure white background, no ground, no shadow, no text.
```

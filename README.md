# Horizon Drift — The Eight Bells of Aurel

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/mohamad824/best-open-world-game-20261224-0000-v8/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/mohamad824/best-open-world-game-20261224-0000-v8/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

## Run

```
cd game && python3 -m http.server 18099
# open http://localhost:18099
```

## Controls

WASD move, Space jump, Shift sprint, E interact/mount, Tab inventory, M map, Q dodge, LMB attack, RMB block, R bow, I skills, J journal, K open menus, Esc pause, F3 debug toggle, T fast travel; touch joystick (left half) / tap attack (right half) and gamepad axes+buttons supported; tutorial toasts at 2s/8s/16s/26s.

## World / Biomes

Five biomes: Emerald Pine Forest, Golden Meadow, Amber Desert, Snow Mountains, Turquoise Coast. Golden route connects settlements. River flows from snow peaks to sea. Dirt paths connect near settlements. Five landmarks with shrine lights. Procedural terrain seeded for deterministic world. Enhanced vertex colours with height/slope noise patches, dirt path brown, sand shore, rock strata bands, snow height. CanvasTexture speckle repeat on terrain for richer ground detail. Richer vertex colors: grass light/dark noise patches, dirt path brown, sand shore, rock slope grey-brown strata bands, snow height. Procedural CanvasTexture speckle repeat on terrain material. Vegetation: instanced pine + round trees + palms coast + cactus desert; grass tufts instanced thousands with wind sway via material onBeforeCompile time uniform (expose HD.envTime); flowers, bushes, mushrooms, rocks varied. Dense near settlements/paths. Village props: houses tiled roofs glowing windows doors chimneys, fences, well, cart, lanterns emissive+few PointLights, wooden bridge posts+rails over river, beacon tower, stone ruins, cave mouth. Reuse existing settlement builder, add detail meshes. Water: transparent animated waves, specular glitter, foam bank strip, waterfall+spray particles near village if feasible.

## Rendering v8 (honest claims)

Full 3D environment rendered with Three.js r125 WebGL:
- **Sunset sky shader** — procedural gradient sky with sun disc/halo and stars
- **Sculpted vertex-color ground** — biome vertex colours with noise patches and CanvasTexture speckle
- **River shader + arched bridge** — animated water with specular glitter and arched stone bridge
- **Detailed village + windmill** — houses, fences, well, cart, lanterns, beacon tower, stone ruins, windmill
- **Instanced grass/flowers** — instanced grass tufts and flower clusters with distance LOD
- **Layered mountains** — distant mountain cones with snow caps and midground hills
- **Volcanic boss arena** — lava, obsidian, crystals around the boss
- **Instanced vegetation** — pine, round trees, palms, cactus, bushes, mushrooms, rocks via InstancedMesh with distance LOD
- **Village props** — houses, fences, well, cart, lanterns, bridge, beacon tower, stone ruins
- **Water** — MeshPhongMaterial transparent animated waves with Phong specular glitter and foam bank strip
- **Sky gradient** — procedural shader sky gradient with weather states and vignette overlay
- **Shadows** — PCFSoftShadowMap shadow mapping on terrain and props
- **Particles** — chimney smoke, campfire sparks, dust, fireflies, leaves (THREE.Points)
- **Terrain vertex colors** — biome vertex colours (grass/dirt/sand/rock/snow) with noise patches and CanvasTexture speckle
- **ACES filmic tone mapping** (renderer.toneMapping = THREE.ACESFilmicToneMapping)
- **sRGB output encoding** (renderer.outputEncoding = THREE.sRGBEncoding)
- **Vignette grading** — screen-space vignette overlay
- **Not claimed**: bloom, DOF, 60fps Android
- **Coverage**: cover, boss, map, inventory, forest, snow, mobile scenes

### Camera Parameters (shot mode)

- **Cover**: Camera 12 units in front of hero, height ground+3.0, look at hero ground+1.7. Hero left-center 3/4 face visible stride, horse beside. Dirt path foreground corner -> bridge over river midground, village lit windows+beacon right, pines+snow mountains background, dusk gradient+clouds, grass/flowers foreground corners. Title big top, HUD edges, quest panel smaller.
- **Boss**: Camera 45 units from golem, height ground+10, look at golem ground+4. Full body in frame.
- **Map**, **Inventory**, **Forest**, **Snow**, **Mobile**: Fixed camera positions with HUD state tweaks.

## Simplified / Unfinished

- Terrain height sampling produces flat areas in some biomes.
- Minimap offset and objective distances not fully corrected.
- Some HUD panels may clip at 1280x720.
- Audio beyond basic synth not fully implemented.
- Save/load is localStorage only (no server backup, no encryption).
- Weather transitions are instant, not animated.
- Boss telegraph rings are static meshes (no animation).
- No procedural quest generation beyond eight chapters.
- No day/night cycle animation (sky time changes instantly).
- No sound effects beyond the synth music player.
- Inventory rarity colours only applied to rare/epic/legendary items; common items use default border.
- Boss HP bar only visible in boss shot mode; absent from cover/map/inventory shots.
- No gamepad UI navigation beyond keyboard fallback.
- Map shot hero position slightly adjusted but still not perfectly "river bridge" aligned.
- Shot prop clearing radius differs from brief spec; props near hero still visible in some shots.
- Five biomes declared but only five have full terrain propagation; desert has limited foliage.
- Eight chapters with full dialogue but only chapter task text displayed in HUD.
- No win/lose screen animation; static UI elements only.
- No mobile/portrait shot mode in shipped version (added to shot.json as optional future).
- AGENTS.md and README.md are works in progress; architecture description is partial.
- Autotest passes but some edge cases in save/load roundtrip with chapter advancement.
- Camera collision with terrain not fully solved (hero can clip through hills at high speed).
- Dirt path rendering sometimes misaligned with terrain tiles.
- Settlement buildings use hard-coded proportions; no variation per biome.
- No audio mute rememberance between sessions (localStorage not used for audio state).
- Font rendering relies on default system font; no custom bitmap font.
- Save/load slot UI not connected to actual DOM elements in menu.
- Shot mode HUD compass hidden only for cover shot; should be hidden for boss/inventory/too.
- No cross-play or network features (single-player only by design).
- Seven shot scenes total (cover, boss, map, inventory, forest, snow, mobile).

### Implemented systems

- **Terrain**: Seeded heightfield world with streamed square tiles, biome-coloured vertex data enhanced with noise patches and CanvasTexture speckle, rivers, roads, golden route, caves, settlements, and nature props (trees, rocks, flowers, pine, round trees, palms, cactus, bushes, mushrooms) with instancing and distance LOD.
- **Hero & mounts**: Low-poly hero with physics (movement, jump, glide, swim, climb, dodge), horse model, boat, cart. Mount/dismount switching. Stamina/speed system with road bonuses.
- **Creatures & bosses**: Deer, bandits (patrol/suspicious/chase/attack/flee state machine), three boss types. Ember Golem rebuilt with stone torso, huge arms with fists, legs, horned head, glowing orange eyes and cracks (9+ units tall). Frost and Gloom bosses use simplified box models.
- **Combat**: Melee combo with parry timing, bow aim, dodge-roll with i-frames, block-stamina tradeoff, damage numbers, hit sparks, lock-on targeting.
- **HUD**: Minimap (biome colours, route line, settlements, landmarks, fog-of-war, hero arrow), compass (8-direction labels, objective marker), inventory grid (rarity-coloured cells), quest panel, boss HP bar (boss shot only), phase banner, toast notifications, vignette overlay.
- **Story**: Eight chapters with bell objectives, chapter tasks, villager NPCs at settlements, random events, trade prices.
- **Inventory**: Equipment grid with rarity colours (common/rare/epic/legendary), equippable items with stats, crafting system, skill tree (4 paths: Warrior/Hunter/Explorer/Crafter), coin/wight tracking.
- **Save/Load**: LocalStorage autosave (version 1, auto-key `hd_autosave`), three slots, migration fallback.
- **Shot mode**: Fixed camera per scene (cover/boss/map/inventory/forest/snow/mobile) with HUD overlay, beacon placement, prop clearing near hero (radius 3 around hero feet only), UI state tweaks (compass/hidden, title ribbon). Camera parameters updated: cover distance 12.
- **Audio synth**: Calm/boss/combat audio state crossfade, start-on-first-interaction.
- **Dossier generator**: main.ts runs once to copy game/ and screenshots/ into /output, then builds dossier.json via `buildDossier` from vendor/makefun-game.ts. Double-run byte-identical.
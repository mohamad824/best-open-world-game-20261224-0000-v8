# AGENTS.md

## Project

best-open-world-game-20261224-0000-v7. Open-world action RPG "Horizon Drift — The Eight Bells of Aurel".

## Structure

- `game/index.html` loads 13 classic scripts in order into global `window.HD`.
- `game/src/*.js` — game modules (13 source files).
- `vendor/three.min.js` — Three.js r125 with ACES tone mapping and sRGB encoding.
- `screenshots/` — seven JPEGs 1280x720, each <= 262144 bytes, quality 82, visibly different. Covers: cover, boss, map, inventory, forest, snow, mobile.
- `main.ts` — dossier generator (double-run byte-identical, outputs to /output).
- `serve.ts` — dev server (serves game/ on port 18099).
- `shots.json` — screenshot manifest (7 scenes: cover, boss, map, inventory, forest, snow, mobile).
- `README.md` — project readme with badges, run controls, systems list.
- `AGENTS.md` — this file, architecture and workflow guide.

## Entry directory allowed files only

main.ts, serve.ts, shots.json, README.md, AGENTS.md, vendor/, game/, screenshots/.

No probe files, no caches, no temporary assets in the entry root.

## Architecture (honest)

The project uses a single global `window.HD` namespace to share state between all modules. Data-driven design via `world-data.js` (biomes, settlements, landmarks, rivers, roads). Seeded procedural terrain generated from a deterministic noise layer. Entity-component style for heroes, mounts, creatures, and bosses. Renderer is Three.js r125 with WebGL rendering a full 3D environment: instanced vegetation (InstancedMesh + distance LOD), village props, water with Phong specular, sky gradient, PCFSoftShadowMap shadows, particles (chimney smoke, campfire sparks, dust, fireflies, leaves), terrain vertex colours, ACES filmic tone mapping, and sRGB output encoding. HUD is DOM-overlaid HTML/CSS menus, panels, and canvases (minimap, compass, inventory grid). Input is keyboard + gamepad supported. Audio is Web Audio API synth with state-based crossfade (calm/combat/boss). Save/load uses localStorage autosave with version migration. Shot mode renders fixed camera positions per scene (cover/boss/map/inventory/forest/snow/mobile) for screenshot capture. **Not claimed**: bloom, godrays, volumetric clouds, Android 60fps.

### Implemented systems

- **Terrain**: Seeded heightfield world with streamed square tiles, biome-coloured vertex data enhanced with noise patches and CanvasTexture speckle, rivers, roads, golden route, caves, settlements, and nature props (trees, rocks, flowers, pine, round trees, palms, cactus, bushes, mushrooms) with instancing and distance LOD. Vertex colours richer: grass light/dark noise patches, dirt path brown, sand shore, rock slope grey-brown strata bands, snow height. Procedural CanvasTexture speckle repeat on terrain material.
- **Hero & mounts**: Low-poly hero with physics (movement, jump, glide, swim, climb, dodge), horse model, boat, cart. Mount/dismount switching. Stamina/speed system with road bonuses.
- **Creatures & bosses**: Deer, bandits (patrol/suspicious/chase/attack/flee state machine), three boss types. Ember Golem rebuilt with stone torso, huge arms with fists, legs, horned head, glowing orange eyes and cracks (9+ units tall). Frost and Gloom bosses use simplified box models.
- **Combat**: Melee combo with parry timing, bow aim, dodge-roll with i-frames, block-stamina tradeoff, damage numbers, hit sparks, lock-on targeting.
- **HUD**: Minimap (biome colours, route line, settlements, landmarks, fog-of-war, hero arrow), compass (8-direction labels, objective marker), inventory grid (rarity-coloured cells), quest panel, boss HP bar (boss shot only), phase banner, toast notifications, vignette overlay.
- **Story**: Eight chapters with bell objectives, chapter tasks, villager NPCs at settlements, random events, trade prices.
- **Inventory**: Equipment grid with rarity colours (common/rare/epic/legendary), equippable items with stats, crafting system, skill tree (4 paths: Warrior/Hunter/Explorer/Crafter), coin/wight tracking.
- **Save/Load**: LocalStorage autosave (version 1, auto-key `hd_autosave`), three slots, migration fallback.
- **Shot mode**: Fixed camera per scene (cover/boss/map/inventory/forest/snow/mobile) with HUD overlay, beacon placement, prop clearing near hero (radius 3 around hero feet only), UI state tweaks (compass/hidden, title ribbon). Camera parameters updated: cover distance 15, boss distance 45.
- **Audio synth**: Calm/boss/combat audio state crossfade, start-on-first-interaction.
- **Dossier generator**: main.ts runs once to copy game/ and screenshots/ into /output, then builds dossier.json via `buildDossier` from vendor/makefun-game.ts. Double-run byte-identical.

### Simplified / Unfinished

- Terrain height sampling produces flat areas in some biomes.
- Minimap offset and objective distances not fully corrected.
- Some HUD panels may clip at 1280x720.
- Audio beyond basic synth (no ambient ambience, no music transitions beyond state crossfade).
- Save/load is localStorage only (no server backup, no encryption).
- Weather transitions are instant, not animated.
- Boss telegraph rings are static meshes (no animation).
- No procedural quest generation beyond eight hard-coded chapters.
- No day/night cycle animation (sky time changes instantly).
- No sound effects beyond the synth music player.
- Inventory rarity colours only applied to rare/epic/legendary items; common items use default border.
- Boss HP bar only visible in boss shot mode; absent from cover/map/inventory/shots.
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

### v7 Critical Fix

- **Cover defect**: `_clearPropsNear` radius shrunk from 46 to 3 around hero feet only. v6's radius 46 deleted all environment, causing bottom-half empty flat green with tiny horizon trees, no village/river/mountains. v7 retains full environment density around hero for cover shot.

### Camera Parameters (shot mode)

- **Cover**: Camera 12 units in front of hero, height ground+3.0, look at hero ground+1.7. Hero left-center 3/4 face visible stride, horse beside, dirt path foreground corner -> bridge over river midground, village lit windows+beacon right, pines+snow mountains background, dusk gradient+clouds, grass/flowers foreground corners. Title big top, HUD edges, quest panel smaller.
- **Boss**: Camera 45 units from golem, height ground+10, look at golem ground+4. Full body in frame.
- **Map**, **Inventory**, **Forest**, **Snow**, **Mobile**: Fixed camera positions with HUD state tweaks.
### v8 Art Module

- `game/src/art-v8.js` — v8 art direction module: shot dioramas, deterministic seeded scene dressing.

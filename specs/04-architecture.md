# Architecture

## Language
Everything in the project is in English: folder and file names, code, comments, specs, README and commit
messages. The only Portuguese left is what the player reads: subtitles (a requirement from the vision spec),
menus and action prompts.

## Layout

    src/
      main.ts                  the intro and the menu, which stand on their own; builds the game behind them
      game.ts                  only wires the parts of the game together
      core/                    knows nothing about the apartment
        create-renderer.ts, game-loading.ts, game-loop.ts, interaction.ts, settings.ts,
        adaptive-resolution.ts, frame-limit.ts, pause.ts (stands still; `later` is a setTimeout that waits with it)
      input/                   input, stick, pointer (the mouse: given to the view, or back to click on something)
      player/
        carol.ts               movement and collision
        carol-animation.ts, follow-camera.ts
        carol-body.ts          the pieces of her model and their materials
        skeleton.ts            which bones the poses set; hands and face have their own say
        posture.ts             how she holds herself: shoulders hanging, a soft back
        flinch.ts              what fear does to her body: a start, and then tense
        palm.ts                which way a hand faces, and how it lies on her thigh
        pyjamas.ts             what she wears in the opening film, and the skin it leaves bare
        burden.ts, carrying.ts what she holds (arms, left hand, right hand, wrist cord) and how she holds it
        pendulum.ts            a weight on a cord: what hangs from her wrist
      world/
        create-world.ts        assembles every place and connects them
        shared/                builder, location, light-pool, materials, assets, art, random, kit (still pieces gathered into one mesh for each material),
                               pictures (each file once in the card), room-visibility, merge-static, prepare-graphics, stars, surfaces,
                               layers (what mirrors leave out), undergrowth (grass and stones thinned with distance)
        props/                 used by more than one place: light-switch, swing-door, wall-mirror,
                               sign, picture-frame, painting, ceiling-lamp, pleated-curtain, window-sky,
                               flashlight, luggage
        locations/             one folder per place
          apartment/
            bedroom/           bedroom, bedroom-door, bedroom-window, computer-desk, wallpaper,
                               gaming-chair, oil-lamp
            hallway/           hallway
            bathroom/          bathroom, bathtub, toilet, washbasin
            kitchen/           kitchen, counter, fridge, dining-table
            living-room/       living-room, television
          building/
            corridor/          corridor, apartment-door, front-door
            elevator/          elevator, elevator-cabin
            rooftop/           rooftop, rooftop-materials, pool, seating, flowers, night-sky
            garage/            garage, carol-car, car-paint, trunk
          road/, forest/, cabin/   created when we build them
      film/                    the opening: film, actor, camera, lens, stage, crew, opening
        scenes/                one file for each scene
        props/                 claw-hands, bedding, things
      audio/                   film-sounds, sound-effects, voice
      ui/                      hud, loading-screen, floor-panel, performance-meter, keep-awake (the screen stays lit, but not while paused)
        menu/                  intro, blood, panels, settings-panel, pause-menu, return (back from the game to the menu)
        styles/                base, hud, intro, menu, planks (buttons), title, panels, loading, turn-phone (load order matters)
      story/                   lines.json, song.json (the words of the song on the menu and when they are sung)

## Classes
- A place is a class that extends `Location`: it builds itself in the constructor, fills `interactables`
  and overrides `update` if something moves.
- A thing with state or behaviour is a class (`LightSwitch`, `SwingDoor`, `WallMirror`, `Sign`,
  `ComputerDesk`, `OilLamp`, `Television`, `ElevatorCabin`, `Car`, `Pool`).
- Something that is only built and never changes is a `create...` function (`createFridge`).
- `Builder` is the shared toolbox: shapes, walls, colliders, models and lights.

## Naming rules
| What | Rule | Example |
|---|---|---|
| Files and folders | kebab-case, saying what it is | `living-room.ts` |
| Types and classes | PascalCase | `Interactable` |
| Functions | camelCase, starting with a verb | `createFridge`, `playDing` |
| Variables | camelCase, no abbreviations | `elevator`, not `lift2` |
| Fixed constants | UPPER_CASE | `WALK_SPEED` |
| Booleans | read as a question | `isOpen` |

## Performance rules
- A new indoor room must be registered with its area and doorways (see `apartment-rooms.ts`) and built
  through `builder.build(name, ...)`, or it is always drawn.
- Still things sharing a material are merged once loaded. Anything that moves, hides or swaps material needs
  `userData.isDynamic = true`.
- A place far from the start is built only when Carol goes there.
- On touch devices, shadows and mirrors are redrawn every other frame.

## Water, skies and buildings (changed 2026-12-26)
- Windows and shops have no photos behind them: `outside/rooms.ts` follows the ray of the eye into a room worked
  out for each pane, with its walls, lamp, furniture and curtains. One material for each kind of room.
- `outside/weathering.ts` stains walls by where they stand, so that the repeating picture does not show.
- `shared/clouds.ts` holds the clouds of both skies: a picture of noise, lit by the moon.
- `forest/lake.ts` keeps how far each spot is from the shore, for the bottom, the calm and the mud at the edge.

## Roads, pavements and greenery (changed 2026-12-26)
- `outside/asphalt.ts` is the only asphalt and road paint, for the streets, the avenue and the forest road. It is laid by
  place in the world, so pieces meet without a seam. The roads are newly made: no cracks, patches, stains or puddles.
- Widths come from `outside/layout.ts`; the forest road's from `EDGE` in `forest/forest.ts`.
- The pavements stay at zero and the roads lie `DROP` below them (`outside/road-height.ts`). Whatever stands on the road
  must be placed at `-DROP`; feet, wheels and cameras ask `groundHeight` in `shared/ground.ts`.
- `outside/greenery/` has the trees, the plants (`Bed` joins a whole bed in one piece) and the planting of the median.
- `shared/timber.ts` cuts old planks and beams (the pier, the fence); `shared/cobweb.ts` hangs old webs in corners (the cabin, the old station).
- Mirrors and the lake use the shaders of the screen (`shared/reflection.ts`), which halves what has to be compiled. A shader that codes a colour for the
  screen by itself (`linearToOutputTexel`) must leave it alone when `toneMappingExposure` is below zero, as `forest-sky.ts` does.
- `shared/sway.ts` (wind) and `shared/cut-out.ts` (leaf pictures) serve the city and the forest alike.
- `shared/sway.ts` has one wind for the whole world, with gusts that travel; each material says how it gives with `kind`.
- `shared/passage.ts` holds Carol's body and the way she came, for the graphics card: boughs turn aside round the trunk and
  swing back behind her, grass is trodden down. `sway` applies it by `kind`; nothing is kept per plant.
  `audio/foliage-sounds.ts` works out the same touch on the processor, for the rustle: change the measures in both.
- `forest/forest-floor.ts` is the only ground of the woods, laid by place in the world, with what lies on it; put things on
  the drawn ground with `heightOn`. `forest/grass.ts` and `forest/stones.ts` are the only grass and stones there.
  Wherever trees stand the ground is green grass: drawn by the shader of the floor, with blades standing on it near her (`createLawn`).
  Only the ruts of the trail and the verge of the asphalt are worn to earth (`wear`); sand is left at the water's edge alone.
  Her steps are heard on that grass and on the boards of the pier and the cabin (`underfoot`, `audio/steps.ts`), each as the foot of the clip comes down (`tread`).
- `forest/pines.ts` is the only bark, needles and crown of the woods, near and far; `forest/tall-pines.ts` stands the tall
  ones round the cabin, clear of its roof.

## The film's lens (added 2026-12-26)
`film/lens.ts` draws to a target marked `isXRRenderTarget`, so three.js uses the same shaders as for the screen and nothing
is compiled twice. What is see-through writes no depth: give it a depth-only copy, as the glass has, or it blurs.

## Dependency rules
- `core` does not import `world`.
- A location does not build another one: `create-world.ts` puts them together.
- Each location folder has a main file with the folder's name.
- A file used by one location stays in its folder; used by two or more, it moves to `props/` or `shared/`.
- No `index.ts` files that only re-export.
- A file going past about 200 lines is a sign to split it.

## Road, forest and cabin
Outdoor places will be loaded only when the story gets there, so they do not slow down the apartment.

## Reflections and far places
`spareReflection` (`shared/reflection.ts`) is used by every mirror and by the lake: it draws only what shows. A wide
sheet such as the lake is split into 8 m pieces, and nothing is drawn while none of them is in view. What `leftOut`
in `create-world.ts` leaves out of the drawing also stops having its place worked out each frame.

## Mouths that speak
Mouths follow how loud the line is (`carolVoice`, `attendantVoice` in `audio/voice.ts`; `speak` in `player/mouth.ts`). The attendant
in town and Carol have bones in their faces. The man at the old station was made with his lips shut: `player/mouth.ts` tells how such a
mouth is cut and shaped, and `player/other-mouth.ts` fits it to his face, on a small piece of skin of its own.

## Doors of the cabin and the view indoors
Both doors are a `CabinDoor` (`forest/cabin-door.ts`): offered all across the doorway, on both sides, and she steps clear of the leaf first.
The one upstairs leads out onto the upper veranda (`forest/balcony.ts`). What is on another floor is never offered (`STOREY` in `core/interaction.ts`).
Close to a wall the camera cuts off less of what is near the lens (`clearShare` in `player/follow-camera.ts`), or it would show what is
behind the wall. A sloping roof needs invisible boxes that count as walls, or the view goes through it.
On foot the view follows her height gently (`CLIMB`), so that steps do not shake it. Whatever holds the camera back must answer the same in every frame:
against a wall a ball cast along it does not, a line does.
In the car the view stays where the player leaves it and turns with the car; it never goes back by itself. `C` changes the view and starts it straight ahead.
From outside the car the camera obeys the mouse at once and stops with it; only ducking under a roof and coming in by a wall are eased.

## Shadows, shine and reflections
- Shadows (`shared/shadows.ts`): one lamp of the `LightPool`, the nearest that `throwsShadows`, the beam of the flashlight or headlights, and the moon.
  They take turns, at most one drawn in a frame (`drawInTurn`). Things to throw them: `castShadow`; leaves only by the moon (`throwByMoon`).
- The moon (`shared/moonlight.ts`) is one lamp, at her bedroom window or over the woods: a lamp more would cost everywhere.
- What the camera stops at and she does not, such as the floor upstairs in the cabin: `builder.viewStop`.
- Shine (`shared/materials.ts`): `<name>_fin.jpg` holds how smooth each spot of a photographic texture is (green) and how shut in its crevices are (red).
- Reflections (`shared/surroundings.ts`): metal and glass mirror the place she is in, taken again as she goes, one of six ways in a frame.
- Mirrors and the lake (`shared/reflection.ts`) are drawn before the frame, never within it (`drawWithReflections`): within it, every material is looked up again.
- Dark corners and the dark under furniture (`shared/contact.ts`): `shadeCorners` for a room, `groundIt` for a thing on the floor.
- Phones have none of these but the last.

## Checking a change
`npm run build`, then a walkthrough that walks, opens doors, turns lights on and changes floors.

## Later
- Keep that walkthrough in the project (`npm test`).
- Automatic formatter.
- Free memory (`dispose`) for what leaves the scene, once there are scene changes.

## Sources
There is no official 2026 standard for TypeScript and Three.js games. The rules above combine community advice
with what was already decided in this project.
- Folders by subject and kebab-case names: https://jeremiedrazic.github.io/decksmith/adr/0011-file-folder-conventions.html
- TypeScript naming (Google style guide): https://google.github.io/styleguide/tsguide.html
- Freeing memory in Three.js (official manual): https://threejs.org/manual/en/cleanup.html

## Gas stations and sound indoors (changed 2026-12-27)
- `outside/gas-station/` is the modern one in the city, `forest/old-station/` the old one; both gather their pieces with
  `shared/kit.ts`. `gas-station/atlas.ts` draws the brands and signs, `outside/magazines.ts` the covers, also for the newsstand;
  `gas-station/attendant.ts` dresses the attendant (a Microsoft Rocketbox avatar) in her apron and cap.
- `audio/indoors.ts` says how much of the outside is heard inside a building, by its walls and open doorway. A new building
  that can be entered needs a `Room` there. Its size comes from `SHOP` in `outside/layout.ts` or `old-station/size.ts`.
- `audio/indoor-sounds.ts` makes what is heard only inside, the fridges in the city and the old boards creaking; it does not
  pass through those walls.

## The car radio (added 2026-12-27)
- `audio/radio.ts` plays it: tuned in after Carol's line past the city station, quieter under speech, silent while the engine is off
  and going on where it stopped. `garage/carol-car.ts` says when; it is off for good once she gets out in the woods.

## What is hidden costs nothing (added 2026-12-27)
- `shared/skip-hidden.ts`: three works out the place of every object in every frame, hidden or not. Once the world is built, hidden ones
  are left out, about 1 ms a frame less at home. The place of a hidden thing is stale: use `getWorldPosition`, not `matrixWorld`.

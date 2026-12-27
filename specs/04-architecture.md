# Architecture

## Language
Everything in the project is in English: folder and file names, code, comments, specs, README and commit
messages. The only Portuguese left is what the player reads: subtitles (a requirement from the vision spec),
menus and action prompts.

## Layout

    src/
      main.ts                  only wires the parts together
      core/                    knows nothing about the apartment
        create-renderer.ts, game-loading.ts, game-loop.ts, interaction.ts, settings.ts,
        adaptive-resolution.ts, frame-limit.ts
      input/input.ts
      player/
        carol.ts               movement and collision
        carol-animation.ts, follow-camera.ts
        burden.ts, carrying.ts what she holds (arms, left hand, right hand) and how she holds it
        pendulum.ts            a weight on a cord: what hangs from her wrist
      world/
        create-world.ts        assembles every place and connects them
        shared/                builder, location, light-pool, materials, assets, art, random,
                               room-visibility, merge-static, prepare-graphics, stars, surfaces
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
      audio/                   film-sounds, rain, sound-effects, voice
      ui/                      hud, loading-screen, floor-panel, performance-meter
        menu/                  cover, panels, settings-panel
        styles/                base, hud, menu, title, panels, loading (load order matters)
      story/                   lines.json and, later, the script steps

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
  place in the world, so pieces meet without a seam.
- Widths come from `outside/layout.ts`; the forest road's from `EDGE` in `forest/forest.ts`.
- The pavements stay at zero and the roads lie `DROP` below them (`outside/road-height.ts`). Whatever stands on the road
  must be placed at `-DROP`; feet, wheels and cameras ask `groundHeight` in `shared/ground.ts`.
- `outside/greenery/` has the trees, the plants (`Bed` joins a whole bed in one piece) and the planting of the median.
- `shared/sway.ts` (wind) and `shared/cut-out.ts` (leaf pictures) serve the city and the forest alike.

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
`spareReflection` (`shared/reflection.ts`) is used by every mirror and by the lake: it draws only what shows. What `leftOut`
in `create-world.ts` leaves out of the drawing also stops having its place worked out each frame.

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

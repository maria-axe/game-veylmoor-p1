# Architecture

## Language
Everything in the project is in English: folder and file names, code, comments, specs, README and commit messages.
The only Portuguese left is what the player reads: subtitles (a requirement from the vision spec) and menu texts.

## What is getting in the way today
- `world/apartment.ts` (about 430 lines) mixes four rooms, lights, switches and the TV.
- `world/room.ts` is the bedroom, but its name does not say so. It also builds the apartment, which builds the building.
- `world/building.ts` mixes the corridor, the front door, the elevator and the floor logic.
- `main.ts` mixes startup, loading screen, game loop and interaction.
- `audio/click.ts` also plays the elevator ding and motor.
- `areas.ts` does not say which areas.
- The layout planned in `01-tecnica.md` (`core`, `story`) was not followed.

## Proposed layout

    src/
      main.ts                  only wires the parts together
      core/                    knows nothing about the apartment
        game-loop.ts
        game-loading.ts
        interaction.ts         Interactable type and target picking
        settings.ts
      input/input.ts
      player/
        carol.ts               movement and collision
        carol-animation.ts
        follow-camera.ts
      world/
        create-world.ts        builds everything, in order
        shared/                builder, materials, assets, art, light-pool
        props/                 things used by more than one place: light-switch, mirror, door
        locations/             one folder per place
          apartment/
            bedroom/           bedroom.ts, computer-desk.ts, gaming-chair.ts, window-sky.ts
            hallway/           hallway.ts
            bathroom/          bathroom.ts, bathtub.ts, toilet.ts, washbasin.ts
            kitchen/           kitchen.ts, counter.ts, fridge.ts, dining-table.ts
            living-room/       living-room.ts, tv.ts, entrance.ts
          building/
            corridor/          corridor.ts, apartment-doors.ts
            elevator/          elevator.ts, floor-controls.ts
            rooftop/           rooftop.ts, pool.ts, seating.ts, flowers.ts, night-sky.ts
            garage/            garage.ts, car.ts
          road/                road.ts
          forest/              forest.ts, trees.ts
          cabin/               cabin.ts
      audio/                   rain, sound-effects, voice
      ui/                      hud, loading-screen, floor-panel
        menu/                  cover, panels, settings-panel
      story/                   lines.json and, later, the script steps

## Naming rules
| What | Rule | Example |
|---|---|---|
| Files and folders | kebab-case, saying what it is | `living-room.ts` |
| Types and classes | PascalCase | `Interactable` |
| Functions | camelCase, starting with a verb | `buildKitchen`, `playDing` |
| Variables | camelCase, no abbreviations | `elevator`, not `lift2` |
| Fixed constants | UPPER_CASE | `WALK_SPEED` |
| Booleans | read as a question | `isDoorOpen` |

## Dependency rules
- `core` does not import `world`.
- A location does not build another one: `create-world.ts` puts them together.
- Every location has the same shape: it receives the tools and returns `{ interactables, update }`.
- Each location folder has a main file with the folder's name, which places the room and calls the files beside it.
- A file used only by one location stays in its folder; used by two or more, it moves to `props/` or `shared/`.
- No `index.ts` files that only re-export.
- A file going past about 200 lines is a sign to split it.

## Road, forest and cabin
They do not exist yet; their folders are created when we build them. Outdoor places are loaded only when the
story gets there, so they do not slow down the apartment.

## How to migrate without breaking
1. Save the current state in Git.
2. Move, rename and translate, without changing behaviour. The other specs are renamed and translated too.
3. Split the large files, one part at a time.
4. After each part: `npm run build` and a test that walks, opens doors and changes floors.

## Later
- Keep that movement test in the project (`npm test`).
- Automatic formatter.
- Free memory (`dispose`) for what leaves the scene, once there are scene changes.

## Sources
There is no official 2026 standard for TypeScript and Three.js games. The rules above combine community advice
with what was already decided in this project.
- Folders by subject and kebab-case names: https://jeremiedrazic.github.io/decksmith/adr/0011-file-folder-conventions.html
- TypeScript naming (Google style guide): https://google.github.io/styleguide/tsguide.html
- Freeing memory in Three.js (official manual): https://threejs.org/manual/en/cleanup.html

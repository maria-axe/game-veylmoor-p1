# Architecture

## Language
Everything in the project is in English: folder and file names, code, comments, specs, README and commit
messages. The only Portuguese left is what the player reads: subtitles (a requirement from the vision spec),
menus and action prompts.

## Layout

    src/
      main.ts                  only wires the parts together
      core/                    knows nothing about the apartment
        create-renderer.ts, game-loading.ts, game-loop.ts, interaction.ts, settings.ts
      input/input.ts
      player/
        carol.ts               movement and collision
        carol-animation.ts, follow-camera.ts
      world/
        create-world.ts        assembles every place and connects them
        shared/                builder, location, light-pool, materials, assets, art, random,
                               room-visibility, merge-static, prepare-graphics
        props/                 used by more than one place: light-switch, swing-door, wall-mirror,
                               sign, picture-frame, ceiling-lamp, pleated-curtain, window-sky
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
            garage/            garage, car
          road/, forest/, cabin/   created when we build them
      audio/                   rain, sound-effects, voice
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

## Dependency rules
- `core` does not import `world`.
- A location does not build another one: `create-world.ts` puts them together.
- Each location folder has a main file with the folder's name.
- A file used by one location stays in its folder; used by two or more, it moves to `props/` or `shared/`.
- No `index.ts` files that only re-export.
- A file going past about 200 lines is a sign to split it.

## Road, forest and cabin
Outdoor places will be loaded only when the story gets there, so they do not slow down the apartment.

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

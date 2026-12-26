# Scene 1: the opening film

A new game opens with a film of about two and a half minutes. The player does nothing in it; `Continuar` skips it.
It has to flow like a film: she goes on acting while the camera moves and cuts, never standing about as in a game.

## Script
1. **Dream** (`dream`): she walks up to a sinister cabin, close by, in the dark and the mist, with the wind, crickets
   and an owl. The crickets stop, and the door opens slowly, creaking. It is black inside. Something calls her twice; she asks who it is. By the door, dark clawed hands pull her in.
2. **False waking** (`bedroom`): she wakes frightened, says it was only a nightmare and that she needs a glass of water,
   and tells herself to stop being silly: that is what horror films before bed do.
3. **Kitchen** (`kitchen`): still dreaming, she drinks a glass of water. Something falls in the living room.
4. **Television** (`television`): a book on the floor. She puts it back, and the television turns on, hissing. A cabin
   grows sharper on it, and the voice calls her through it.
   Then her grandmother is glimpsed in the picture, for less than half a second each time and nearer each time, and gone
   again. She says she is sorry. Her face fills the screen for a moment, and Carol screams.
5. **Waking** (`awake`): she wakes frightened, this time for real. The game begins by the bed.

The drink and the book, from walking up to it, are seen through her eyes; everything else from outside.

## How it is made
- `film/film.ts` runs the scenes. A scene has cues (what happens, and when) and shots (where it is seen from).
- `film/actor.ts` moves Carol; `film/camera.ts` has the kinds of shot: `glide`, `along`, `watch` and `through` (her eyes).
- `film/lens.ts` is the lens: soft where out of focus, a little glow round lamps, graded colours. Not on phones.
- `player/carol-face.ts` moves her face: fear, scream, speech and blinking are shapes of it. `player/face-paint.ts` draws
  her eyes and lips over the skin, so the eyes stay round as the lids move. Keep it natural: small moves, never a mask.
- Her mouth moves only for lines marked `isAloud` in `story/lines.json`: what she says to somebody, not what she thinks.
- `player/expressions.ts` has the quieter expressions: smile, doubt, worry, stern. A line of hers brings its own (`mood` in
  `story/lines.json`), in the film and in the game; where nobody speaks the scene chooses (`Actor.express`).
- `player/hairline.ts` grows the fine hair of her forehead and the locks that fall over her ears.
- `player/rise.ts` is her getting up from the bed: her feet stay where they are, and the rest is worked out from them.
- What she holds is led by the thing, not the hand (`Actor.grasp`): the book has its way, and the hand stays on it.
- `film/stage.ts` is what the film may touch of the world; `film/crew.ts` the things and lights it brings.
- While developing, `?film=kitchen@6` starts six seconds into that scene.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | No actions | No prompt, objective or control shows until the film ends |
| R2 | Voices | In English, each with its subtitle in Portuguese |
| R3 | Hand-over | It ends with her standing by the bed, doors shut, television off, controls back |
| R4 | Saved games | `Continuar` goes straight to the saved place |
| R5 | Walls | Neither she nor the camera goes through a wall or a closed door |

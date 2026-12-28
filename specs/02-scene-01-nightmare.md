# Scene 1: the opening film

A new game opens with a film of almost three minutes. The player does nothing in it; `Continuar` skips it.
It has to flow like a film: she goes on acting while the camera moves and cuts, never standing about as in a game.

## Script
1. **Dream** (`dream`): she walks up to a sinister cabin, close by, in the dark and the mist, with the wind, crickets
   and an owl. The crickets stop, and the door opens slowly, creaking. It is black inside. Her grandmother's voice calls her twice; she asks who it is. By the door, dark clawed hands take her by the waist and pull her in:
   hips first, head and arms thrown back, her feet dragging behind.
2. **False waking** (`bedroom`): she wakes frightened, says it was only a nightmare and that she needs a glass of water,
   and tells herself to stop being silly: that is what horror films before bed do. She raises her hand to the door and opens it by the knob
   (only in the dream; in the game doors open without her hand).
3. **Kitchen** (`kitchen`): still dreaming, she takes a glass from the drying rack by the sink and drinks. Something falls in the living room.
4. **Television** (`television`): a book on the floor. She puts it back, and the television turns on, hissing. A cabin
   grows sharper on it, and her grandmother's voice calls her through it. The set dies: dark and silence. She looks round the room, nobody;
   she looks back, and her grandmother stands right before her face. Cut to black. Standing there, she says nothing (changed 2026-12-27).
5. **Waking** (`awake`): she wakes frightened, this time for real. The game begins by the bed.

The drink and the book, from walking up to it, are seen through her eyes; everything else from outside.

## How it is made
- `film/film.ts` runs the scenes. A scene has cues (what happens, and when) and shots (where it is seen from).
- `film/actor.ts` moves Carol; `film/camera.ts` has the kinds of shot: `glide`, `along`, `watch` and `through` (her eyes).
- `film/lens.ts` is the lens: soft where out of focus, a little glow round lamps, graded colours. Not on phones.
- `player/carol-face.ts` moves her face: her jaw and eyes are bones; fear, scream, the lips and the lids are shapes worked out as
  the model loads, the same for the skin and for the brows and lashes on it. Keep it natural: small moves, never a mask.
- Her mouth moves only for lines marked `isAloud` in `story/lines.json`: what she says to somebody, not what she thinks.
- `player/expressions.ts` has the quieter expressions: smile, doubt, worry, stern. A line of hers brings its own (`mood` in
  `story/lines.json`), in the film and in the game; where nobody speaks the scene chooses (`Actor.express`).
- `player/seized.ts` tells how she is pulled away in a few poses: the trunk left behind, a foot out to brace, both skidding,
  and at the second pull her feet trailing.
- Walking slowly she takes shorter steps, not the same ones slowed down (`setPace`), and her weight goes from side to side.
- Through her eyes only her right arm is drawn (`player/own-eyes.ts`). The book is tipped up by its spine: her fingers go in
  under it as far as there is room, and the thumb stays on top. Its place is beyond the end of the row, which `bookRow` never passes.
- `player/face-relief.ts` lights each shape of the face as it bends.
- The one who calls Carol, in the dream and through the television, is "her grandmother", always with the same voice (changed 2026-12-27).
- In the dream of the cabin she is in her own clothes. From the false waking on, in her flat, she wears pyjamas (`player/pyjamas.ts`): a blue strappy top with a soft V neckline, short navy shorts and cream plush slippers, off while she is in bed.
  They are fetched only for a new game, and she is in her own clothes again when the player takes over. Both changes happen in the black (`Actor.wear`).
- Her hair is that of the model: brown, half tied up in a bun, a few loose strands before her face. Its fine edges are smoothed by the
  samples of each pixel (`player/carol-body.ts`).
- Her blanket and the turned-down sheet (`film/props/bedding.ts`) lie as worked out once by a cloth simulation over a body and
  the bed, then raised where the present Carol would come through; `models/bedding/blanket.bin` holds the five moments, and it slides
  to her lap as she sits up. With other clothes or another body it must be raised again.
- `player/rise.ts` is her getting up from the bed: her feet stay where they are, and the rest is worked out from them.
- What she holds is led by the thing, not the hand (`Actor.grasp`): the book has its way, and the hand stays on it.
- `player/carol-hands.ts` bends her fingers, joint by joint, to lie round what she holds (a wheel, a handle, a glass or a knob), or flat
  behind a book with the thumb on its cover. Loose, they are never straight. The forearm turns half as far as the wrist.
- `film/props/grandmother.ts` is her grandmother (MakeHuman, CC0). She is drawn once behind the black before the false waking, or the
  graphics card would stutter just as she appears.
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

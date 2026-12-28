# The intro and the menu (added 2026-12-27)

The film begins by itself where the browser lets a page be heard at once; where it does not, a black screen asks for a touch first. It is a film of about 40 s, as long
as its melancholic song, with one take for each line, or two: the flight over the lake under the northern lights, low over the water, the woods,
the branches overhead, the trail, the cabin across the reeds, the claw marks by the door, a spider crossing its web on the porch (only in the film), the way back along the pier, and the pull right up to the door.
That is the menu, and it arrives as the song ends: the letters of VEYLMOOR come down one at a time, as lightly as ash,
then blood runs down over them, and last come the buttons. The cabin is not seen in the first part of the song. The lamp by the door flickers (only here: in the game the house is dark), and beside it the spider hangs on its thread from the web,
lets itself down, stirs and climbs again, once in each round of the loop. A touch or a key goes straight
to the menu: the song stops and wind and crickets come in at once, as they do when it ends by itself.
The first click fills the screen, that of the intro too.

- The film (`public/video/intro.mp4`) and the living picture behind the menu (`house.mp4`, a loop) are recorded in the
  game's own woods, with its own cabin. So the intro starts at once and hides the wait: the world is built while it plays,
  and the phone does not have to draw it. When the woods or the cabin change to the eye, record both again.
  The recording may cost what the game may not: whole trees on the far shore, a moon that throws real shadows, shafts of its light, twice the size.
- `ui/menu/blood.ts` works the blood out drop by drop and lights it; it stops after 14 s. The loading screen and the pause have the same.
- The buttons are old planks with blood on them (`textures/menu`, `styles/planks.css`), painted beforehand with the same light.
- The graphics card needs half a minute on a first visit (nothing kept yet) to get shaders ready and see everything once, and holds up the film
  meanwhile: measure with empty caches. So all of it (`compileShaders`, `drawByParts`) but the pictures, which go one at a time (`uploadTextures`), begins only when
  the menu has come to rest; a player who does not wait has the rest of it behind the loading screen.
- The world is built one place at a time (`createWorld`), with the page let in between: a skip is answered within about a second and a half.
  Whatever is asked for each plant (`isLake`) must be cheap: it once held the page up for eight seconds.
- The northern lights are only in the recording, not in the game.
- `ui/menu/intro.ts` lays out everything at once as browser animations, which go on while the page is held up.
- The menu, its panels and the loading screen are in English; objectives, prompts and subtitles in Portuguese.
- The song is sung in English, subtitled in Portuguese (`story/song.json`).
  The words are the user's, put into English for singing:

| Sung | Subtitle |
|---|---|
| The darkness folds around me | A escuridão me envolve, |
| Like arms that never mean to let me go | como braços que nunca pretendem me soltar. |
| The silence here knows all my secrets | Aqui, o silêncio conhece meus segredos, |
| And the shadows seem to know just who I am | e as sombras parecem saber quem eu sou. |
| This place has chosen me | Este lugar me escolheu, |
| And I have answered to its call | e eu aceitei seu chamado. |
| But the more I try to leave it | Mas quanto mais tento escapar, |
| I don't belong to the world at all | mais percebo que já não pertenço ao mundo lá fora. |

## The pause (added 2026-12-28)

Escape, or the round button on phones, stops the game in the opening film too: picture, sounds, lines and their timers. The menu has
Resume, Settings, Controls, Main menu and Quit game; the last two ask first, and say where "Continue" will start from.

- In full screen Chrome and Edge give Escape to the page (a long press leaves the full screen). Elsewhere Escape takes the mouse from the view
  or leaves the full screen, and that opens the menu; Resume fills the screen again.
- Losing the mouse to another window pauses as well.
- "Main menu" opens the page afresh, without the intro. "Quit game" closes the tab. Browsers allow it only if the game was the
  first thing open in that tab; otherwise it goes to `bye.html`, which lets go of the game.

# Lines and subtitles (scene 1)

Voice: the same as in `game-veylmoor` (Chatterbox Turbo with a Piper Kristin reference). Finished audio can be
copied from `game-veylmoor/game/Assets/Audio/` and renamed.

| File | Who | English | Subtitle (player-facing) |
|---|---|---|---|
| nightmare.wav | Carol | Okay... it was just a nightmare. God, I need a glass of water. | Ah... foi só um pesadelo. Meu Deus, preciso de um copo d'água. |
| call.wav | Voice | Carol... | Carol... |
| what_is_going_on.wav | Carol | What... what is going on? | O que está acontecendo? |
| call_cabin.wav | Voice | Come back to the cabin. | Volte para a cabana... |
| someone_there.wav | Carol | Hello?... Is someone there? | Tem alguém aí? |

In the game, the text, speaker and duration of each subtitle live in a JSON file.

## Guiding lines (added 2026-12-25)

Carol guides the player through the whole story: each new goal gets a line, spoken in English and subtitled in
Portuguese. The lines live in `src/story/lines.json`.

| File | When | English |
|---|---|---|
| need_gas.wav | Starting the car in the garage with under half a tank | I'm running low on gas. I should fill up before I leave town. There's a station on the avenue. |
| station.wav | Reaching the gas station short of fuel | There it is. I'd better go inside, and pay first. |
| pay_first.wav | Trying the pump before paying | I have to pay inside before that pump will work. |
| ask_pump.wav | At the till | Hi. I need to fill up my car, please. |
| clerk_paid.wav | The attendant, after being paid (Chatterbox with the Piper LJSpeech reference) | There you go. The pump is on. You be careful out there. |
| tank_full.wav | The tank is full | All set. Now... let's get on the road. |
| low_gas.wav | Down to the reserve | I'm almost out of gas. I need that station. |
| out_of_gas.wav | Empty tank | No, no... I'm out of gas. |

Whatever she says, the next thing to do also stays written at the top left of the screen (`src/story/objective.ts`),
for whoever missed the line or does not know where to go.

| File | When | English |
|---|---|---|
| fog.wav | Arriving on the forest road | This fog... I can barely see the road. Just keep going. |
| old_station.wav | The lone gas station comes into sight | A gas station? All the way out here? |

At the old station the man behind the counter and Carol say the eight lines of `game-veylmoor`'s gas station
(talk_0 to talk_7), in order.

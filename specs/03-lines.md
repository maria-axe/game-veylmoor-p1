# Lines and subtitles (scene 1)

Voice: the same as in `game-veylmoor` (Chatterbox Turbo with a Piper Kristin reference). Finished audio can be
copied from `game-veylmoor/game/Assets/Audio/` and renamed.

| File | Who | English | Subtitle (player-facing) |
|---|---|---|---|
| nightmare.wav | Carol | Okay... it was just a nightmare. God, I need a glass of water. | Ah... foi só um pesadelo. Meu Deus, preciso de um copo d'água. |
| grandmother-calls.wav | Grandmother | Carol... | Carol... |
| grandmother-calls-again.wav | Grandmother, slower | Carol... | Carol... |
| what_is_going_on.wav | Carol | What... what is going on? | O que está acontecendo? |
| who_is_it.wav | Carol | (asks who is there, at the cabin) | Quem é?... Quem está aí? |
| silly.wav | Carol | (tells herself to stop being silly) | Para de ser boba, Carol. É isso que dá ficar assistindo filme de terror antes de dormir. |
| grandmother-calls-tv.wav | Grandmother, through the television | Carol... | Carol... |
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
| long_drive.wav | Driving out of the city, past the station; then the radio plays rock until she gets out in the woods | Okay... this is going to be a long trip. Let's turn on the radio. |
| low_gas.wav | Down to the reserve | I'm almost out of gas. I need that station. |
| out_of_gas.wav | Empty tank | No, no... I'm out of gas. |

Whatever she says, the next thing to do also stays written at the top left of the screen (`src/story/objective.ts`),
for whoever missed the line or does not know where to go.

| File | When | English |
|---|---|---|
| fog.wav | Arriving on the forest road | This fog... I can barely see the road. Just keep going. |
| old_station.wav | The lone gas station comes into sight | A gas station? All the way out here? |

## The talk at the last gas station (changed 2026-12-25)

It only goes on when the player picks Carol's answer (`src/story/conversation.ts`). She greets him and wants to pay;
he asks strange things: why she is out alone, whether somebody called her name, not to stop the car if she hears
it. He uses her name although she never gave it. Back by the car she says how strange that was (`weird.wav`).
Carol: Chatterbox with the Piper Kristin reference; the man: with Piper Norman.

| File | Who | English | Subtitle |
|---|---|---|---|
| evening_pay.wav | Carol | Good evening. I want to pay for the gas. | Boa noite. Quero pagar a gasolina. |
| evening_open.wav | Carol | Good evening... are you still open? I need to pay for gas. | Boa noite... ainda está aberto? Preciso pagar a gasolina. |
| man_thirty.wav | Attendant | Good evening... Thirty dollars. Funny. Not many people stop to pay anymore. | Boa noite... Trinta dólares. Engraçado. Quase ninguém mais para pra pagar. |
| man_open.wav | Attendant | We never close. Not since... well. We never close. Thirty dollars. | A gente nunca fecha. Não desde... bom. Nunca fecha. Trinta dólares. |
| man_alone.wav | Attendant | So... what are you doing out here, all alone, at this hour? | Então... o que você está fazendo aqui, sozinha, a essa hora? |
| cabin.wav | Carol | I'm going to a cabin up the road. | Estou indo para uma cabana mais à frente. |
| not_business.wav | Carol | That's none of your business. | Isso não é da sua conta. |
| not_alone.wav | Carol | I'm not alone. Someone is waiting for me. | Não estou sozinha. Tem alguém me esperando. |
| man_cabin.wav | Attendant | The cabin past the old bridge? Nobody has slept there in years. Somebody still leaves a light on, though. | A cabana depois da ponte velha? Faz anos que ninguém dorme lá. Mas alguém ainda deixa uma luz acesa. |
| man_business.wav | Attendant | No... no, it isn't. But the woods don't care whose business it is. | Não... não é mesmo. Mas a floresta não quer saber de quem é a conta. |
| man_waiting.wav | Attendant | Waiting. Yes... they do that out there. They wait. | Esperando. Sim... eles fazem isso lá. Eles esperam. |
| man_called.wav | Attendant | Tell me something. Did somebody call you tonight? Saying your name? | Me diz uma coisa. Alguém te chamou esta noite? Dizendo o seu nome? |
| how_know.wav | Carol | How do you know that? | Como o senhor sabe disso? |
| nobody_called.wav | Carol | No. Nobody called me. | Não. Ninguém me chamou. |
| man_look.wav | Attendant | Because you're not the first one to stop here with that look in your eyes. | Porque você não é a primeira que para aqui com esse olhar. |
| man_hands.wav | Attendant | Hm. Then why are your hands shaking? | Hum. Então por que as suas mãos estão tremendo? |
| man_advice.wav | Attendant | One piece of advice. If you hear your name out on the road... don't stop the car. | Vou te dar um conselho. Se ouvir o seu nome na estrada... não pare o carro. |
| whats_out.wav | Carol | Why? What's out there? | Por quê? O que tem lá fora? |
| pay_night.wav | Carol | Here's your money. Good night. | Aqui está o dinheiro. Boa noite. |
| man_go_on.wav | Attendant | Go on. You'd better not be late... Carol. | Vai. É melhor não se atrasar... Carol. |
| man_night.wav | Attendant | Good night... Carol. Drive safe. | Boa noite... Carol. Dirija com cuidado. |
| weird.wav | Carol | That was... so strange. I never told him my name. | Que coisa estranha... Eu nunca disse o meu nome pra ele. |

## The last station (changed 2026-12-25)

Its own small building (`src/world/locations/forest/old-station/`): a house of worn, once white lap boards
under pitched shingle roofs, a gabled canopy on thick posts over two tall glass-topped pumps, planks over the windows, almost empty shelves, an oil lamp on the counter, an empty rocking chair still rocking. No blood, meat or
bones (changed 2026-12-27): it frightens by being old and dark. The mood is
1970s rural horror; the place, its name and the man are our own. Talking to him pays for the petrol, and only
then do the pumps out there give it. She arrives with a little over half a tank.

## The talk at the town station (added 2026-12-25)

Replies are picked with the mouse, a tap or their number, at both stations. She can walk about all through the talk
(changed 2026-12-28): away from the counter it waits for her, and if she drives off it is had again from the start. In town the talk happens the first time she pays
for petrol, before the card goes through; the woman is kind and mentions the Last Stop.

| File | Who | English | Subtitle |
|---|---|---|---|
| can_pay.wav | Carol | Hi. Can I pay for the gas here? | Oi. Posso pagar a gasolina aqui? |
| town_sure.wav | Attendant | Sure thing, hon. You got a long night ahead of you? | Claro, querida. Vai ter uma noite longa pela frente? |
| to_the_woods.wav | Carol | I'm driving out to a cabin, in the woods. | Vou dirigindo até uma cabana, na floresta. |
| visiting.wav | Carol | Just visiting someone. | Só vou visitar uma pessoa. |
| rather_not.wav | Carol | I'd rather not say. | Prefiro não dizer. |
| town_woods.wav | Attendant | The woods? At this hour? Well... take that old road slow. The fog gets thick. | A floresta? A essa hora? Bom... vá devagar naquela estrada velha. A neblina fica fechada. |
| town_special.wav | Attendant | Must be somebody special, to get you out this late. | Deve ser alguém especial, pra te tirar de casa tão tarde. |
| town_fair.wav | Attendant | Fair enough. None of my business. | Tá certo. Não é da minha conta. |
| whats_ahead.wav | Carol | Is there anything on the way? | Tem alguma coisa no caminho? |
| thanks_night.wav | Carol | Thank you. Have a good night. | Obrigada. Boa noite. |
| town_last_stop.wav | Attendant | Only one station, the Last Stop. If I were you... I wouldn't stay long. | Só um posto, o Last Stop. Se eu fosse você... não demorava lá. |

## The cabin and saving (added 2026-12-25)

The road goes on past a crossroads; the dirt road on the left climbs a small hill (`world/shared/ground.ts`,
`world/locations/forest/track.ts`) to the cabin. The door opens and shuts; inside there is a room with the hearth and, up a stair, the bedroom (`addFloor` in `ground.ts`). The house is meant to look long abandoned: dust, sheets, old things, no modern ones and no bones. The sky over the woods (`forest-sky.ts`) has stars, the moon and slow, heavy clouds. The house is
pitch dark when she arrives, with no lamp, candle or window lit. She takes three logs from the pile by its south wall
(`firewood.ts`), carries them in her arms, lays them in the hearth and lights it herself (`hearth.ts`).
She bends over the bumper and puts her hand out for the flashlight, which stands by the edge of the trunk, the suitcases on the right.
Its cord goes round her wrist: while her arms are full it hangs there, still lit, and swings as she walks; it goes back to her hand
by itself (`carrying.ts`, `pendulum.ts`). Once the logs are in the hearth she can put it away with L (a button on touch): it goes out
of sight, and the same key brings it back lit.
Her two suitcases can be stood on any floor or furniture within her reach, one in each hand if she likes, and picked up
again; only the action is shown, with no shape on the floor (`luggage.ts`, `shared/surfaces.ts`); only the way through the door and the fire are kept clear.
The gramophone (`gramophone.ts`) can be set going and stopped at any time: four slow old records, slightly warped,
changed at the ones leaning beside it. While it plays, only it and the fire are heard inside the cabin. What happens
after that is not written yet: no key, no voice and no ending until it is. Reaching the cabin is saved, and `Continuar` on
the menu takes it up there.

| File | Speaker | English | Portuguese |
|---|---|---|---|
| road_ends.wav | Carol | The road goes on, but the cabin has to be up that dirt road, on the left. | A estrada continua, mas a cabana deve ser subindo aquela estrada de terra, à esquerda. |

import { playSound } from '../../audio/film-sounds';
import type { Crew } from '../crew';

/** She lies with her head to the wall, looking down the bed, to +x. */
export const DOWN_THE_BED = -Math.PI / 2;
const [HIPS, SIDE, MATTRESS] = [-1.58, 0.95, 0.445];

/** Lying asleep, the blanket over her; lit by the moon and the lamp on the desk. */
export function lieInBed({ stage, actor, props, light }: Crew) {
  stage.setBedroomDoor(false);
  stage.setGloom(0.35);
  props.blanket.lie('over');
  actor.wear('pyjamas');
  actor.stand(HIPS, SIDE, DOWN_THE_BED, 'lie');
  actor.rest(HIPS, MATTRESS - 0.06, SIDE, DOWN_THE_BED, 'lie', true);
  light(0, [0.9, 1.75, 1.9], 0x8fa6dc, 3.4, 5);
  light(1, [-2.3, 1.7, -0.5], 0xffb070, 0.9, 3.2);
}

/** On the edge of the bed, her feet on the floor, and up from there: the spot of her feet. */
export const BEDSIDE: [number, number] = [-1.2, -0.1];

/** Up at once with a gasp, out of the nightmare. */
export function startAwake({ actor }: Crew) {
  playSound('gasp', { volume: 1 });
  playSound('cloth', { volume: 0.8 });
  actor.rest(HIPS - 0.06, MATTRESS, SIDE, DOWN_THE_BED, 'wake');
  actor.feel(1, 0.25, true);
}

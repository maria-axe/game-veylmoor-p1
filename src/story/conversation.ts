import type * as THREE from 'three';
import { say, whenQuiet, type LineId } from '../audio/voice';
import { talking } from '../core/talking';
import { hideChoices, showChoices } from '../ui/choices';
import lines from './lines.json';

/** One thing she may answer, and what is said if she does: her words, then his. */
interface Answer {
  says: LineId;
  then: LineId[];
}

/** The talk at the last gas station: it only goes on when the player picks what she says. */
const STATION: Answer[][] = [
  [
    { says: 'eveningPay', then: ['manThirty', 'manAlone'] },
    { says: 'eveningOpen', then: ['manOpen', 'manAlone'] },
  ],
  [
    { says: 'cabin', then: ['manCabin', 'manCalled'] },
    { says: 'notYourBusiness', then: ['manBusiness', 'manCalled'] },
    { says: 'notAlone', then: ['manWaiting', 'manCalled'] },
  ],
  [
    { says: 'howKnow', then: ['manLook', 'manAdvice'] },
    { says: 'nobodyCalled', then: ['manHands', 'manAdvice'] },
  ],
  [
    { says: 'whatsOut', then: ['manGoOn'] },
    { says: 'payNight', then: ['manNight'] },
  ],
];

/** The talk in town, where she first pays: a kind woman, and the first word about the road. */
const TOWN: Answer[][] = [
  [
    { says: 'askPump', then: ['townSure'] },
    { says: 'canPay', then: ['townSure'] },
  ],
  [
    { says: 'toTheWoods', then: ['townWoods'] },
    { says: 'visiting', then: ['townSpecial'] },
    { says: 'ratherNot', then: ['townFair'] },
  ],
  [
    { says: 'whatsAhead', then: ['townLastStop', 'clerkPaid'] },
    { says: 'thanksNight', then: ['clerkPaid'] },
  ],
];

/** Metres from the counter: from how far she is still in the talk, how far she must be to have left it, and where it is given up. */
const [NEAR, LEFT, GONE] = [3.2, 4, 45];

/** The talk that is going on; ask, set while an answer of hers is awaited, puts them on the screen. */
let current: { at: THREE.Vector3; ask?: () => void } | null = null;

export const talkAtStation = (at: THREE.Vector3, over: () => void) => talk(STATION, at, over);
export const talkInTown = (at: THREE.Vector3, over: () => void) => talk(TOWN, at, over);

/** Starts a talk across the counter she stands at; over is called when the last word has been said. */
function talk(rounds: Answer[][], at: THREE.Vector3, over: () => void) {
  const mine: NonNullable<typeof current> = { at };
  current = mine;
  Object.assign(talking, { isOn: true, isLeft: false });
  const turn = (i: number) => {
    // she drove off in the middle of it
    if (current !== mine) return;
    const answers = rounds[i];
    if (!answers) {
      end();
      return over();
    }
    mine.ask = () => {
      talking.isChoosing = true;
      showChoices(
        answers.map((answer) => lines[answer.says].pt),
        (picked) => {
          mine.ask = undefined;
          talking.isChoosing = false;
          const { says, then } = answers[picked];
          for (const line of [says, ...then]) say(line);
          whenQuiet(() => turn(i + 1));
        },
      );
    };
    if (!talking.isLeft) mine.ask();
  };
  turn(0);
}

function end() {
  current = null;
  Object.assign(talking, { isOn: false, isChoosing: false, isLeft: false });
}

/** Call each frame: the talk waits while she is away from the counter, and is over, to be had again, once she is gone. */
export function followTalk(viewer: THREE.Vector3) {
  if (!current) return;
  const far = Math.hypot(viewer.x - current.at.x, viewer.z - current.at.z);
  if (far > (talking.isLeft ? NEAR : LEFT)) {
    if (talking.isChoosing) hideChoices();
    talking.isChoosing = false;
    talking.isLeft = true;
    if (far > GONE) end();
  } else if (talking.isLeft) {
    talking.isLeft = false;
    current.ask?.();
  }
}

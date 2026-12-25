import { say, whenQuiet, type LineId } from '../audio/voice';
import { hold } from '../core/hold';
import { showChoices } from '../ui/choices';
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

export const talkAtStation = (over: () => void) => talk(STATION, over);
export const talkInTown = (over: () => void) => talk(TOWN, over);

/** Starts a talk; over is called when the last word has been said. */
function talk(rounds: Answer[][], over: () => void) {
  hold.isTalking = true;
  const turn = (i: number) => {
    const answers = rounds[i];
    if (!answers) {
      hold.isTalking = false;
      return over();
    }
    showChoices(
      answers.map((answer) => lines[answer.says].pt),
      (picked) => {
        const { says, then } = answers[picked];
        for (const line of [says, ...then]) say(line);
        whenQuiet(() => turn(i + 1));
      },
    );
  };
  turn(0);
}

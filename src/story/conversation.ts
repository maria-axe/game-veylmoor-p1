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

/** Starts the talk; over is called when the last word has been said. */
export function talkAtStation(over: () => void) {
  hold.isTalking = true;
  const turn = (i: number) => {
    const answers = STATION[i];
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

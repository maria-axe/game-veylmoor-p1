/** The places the game can be taken up again from, in the order she reaches them. */
const ORDER = ['garage', 'town', 'road', 'station', 'cabin'] as const;
export type Checkpoint = (typeof ORDER)[number];

const KEY = 'veylmoor-save';

export function loadCheckpoint(): Checkpoint | null {
  try {
    // while developing, ?start=station takes the game up wherever is asked
    const asked = import.meta.env.DEV ? (new URLSearchParams(location.search).get('start') as Checkpoint | null) : null;
    if (asked && ORDER.includes(asked)) return asked;
    const saved = localStorage.getItem(KEY) as Checkpoint | null;
    return saved && ORDER.includes(saved) ? saved : null;
  } catch {
    return null; // a private window may refuse
  }
}

/** While developing, more may be asked for with ?start=: &parked, before the door of the cabin; &talk, at the till with the talk still to come. */
export const isAskedFor = (what: 'parked' | 'talk') => import.meta.env.DEV && new URLSearchParams(location.search).has(what);

/** Remembers the furthest she has been; never goes back. */
export function saveCheckpoint(checkpoint: Checkpoint) {
  try {
    const saved = localStorage.getItem(KEY) as Checkpoint | null;
    if (saved && ORDER.indexOf(saved) >= ORDER.indexOf(checkpoint)) return;
    localStorage.setItem(KEY, checkpoint);
  } catch {
    // nothing to do: she simply starts from the beginning next time
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // as above
  }
}

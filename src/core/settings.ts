const KEY = 'veylmoor.settings';
const defaults = { volume: 0.8, sensitivity: 1, subtitles: true, showPerformance: false };

function loadSettings(): typeof defaults {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...defaults };
  }
}

export const settings = loadSettings();

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // private browsing: kept for this session only
  }
}

/** Phones and tablets: smaller textures, fewer shadows, on-screen buttons. */
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;

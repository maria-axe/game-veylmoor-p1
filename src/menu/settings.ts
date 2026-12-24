const KEY = 'veylmoor.settings';
const defaults = { volume: 0.8, sensitivity: 1, subtitles: true };

function load(): typeof defaults {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...defaults };
  }
}

export const settings = load();

/** Liga o painel de configurações e salva cada mudança no aparelho. */
export function setupSettings(onChange: () => void) {
  const panel = document.querySelector<HTMLDivElement>('#settings')!;
  const volume = panel.querySelector<HTMLInputElement>('#volume')!;
  const sensitivity = panel.querySelector<HTMLInputElement>('#sensitivity')!;
  const subtitles = panel.querySelector<HTMLInputElement>('#subtitles')!;
  volume.value = String(settings.volume);
  sensitivity.value = String(settings.sensitivity);
  subtitles.checked = settings.subtitles;
  panel.addEventListener('input', () => {
    settings.volume = Number(volume.value);
    settings.sensitivity = Number(sensitivity.value);
    settings.subtitles = subtitles.checked;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // navegação privada: vale só nesta sessão
    }
    onChange();
  });
  document.querySelector('#open-settings')!.addEventListener('click', () => (panel.hidden = false));
  panel.querySelector('#close-settings')!.addEventListener('click', () => (panel.hidden = true));
}

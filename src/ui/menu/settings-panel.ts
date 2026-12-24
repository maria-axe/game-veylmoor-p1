import { saveSettings, settings } from '../../core/settings';

/** Wires the settings panel and saves every change on the device. */
export function setupSettingsPanel(onChange: () => void) {
  const panel = document.querySelector<HTMLDivElement>('#settings')!;
  const input = (id: string) => panel.querySelector<HTMLInputElement>(id)!;
  const volume = input('#volume');
  const sensitivity = input('#sensitivity');
  const subtitles = input('#subtitles');
  const showPerformance = input('#show-performance');
  volume.value = String(settings.volume);
  sensitivity.value = String(settings.sensitivity);
  subtitles.checked = settings.subtitles;
  showPerformance.checked = settings.showPerformance;
  panel.addEventListener('input', () => {
    settings.volume = Number(volume.value);
    settings.sensitivity = Number(sensitivity.value);
    settings.subtitles = subtitles.checked;
    settings.showPerformance = showPerformance.checked;
    saveSettings();
    onChange();
  });
  document.querySelector('#open-settings')!.addEventListener('click', () => (panel.hidden = false));
  panel.querySelector('#close-settings')!.addEventListener('click', () => (panel.hidden = true));
}

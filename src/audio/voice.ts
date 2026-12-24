import { settings } from '../menu/settings';
import lines from '../story/lines.json';
import { showSubtitle } from '../ui/hud';

export type LineId = keyof typeof lines;

const players = new Map<LineId, HTMLAudioElement>(
  Object.entries(lines).map(([id, line]) => [id as LineId, new Audio(line.audio)]),
);

/** O celular só libera o áudio depois de um toque: chamar no clique de "Jogar". */
export function unlockAudio() {
  for (const player of players.values()) {
    player.muted = true;
    player.play().then(() => {
      player.pause();
      player.currentTime = 0;
      player.muted = false;
    }, () => (player.muted = false));
  }
}

export function say(id: LineId) {
  showSubtitle(lines[id].pt, lines[id].seconds);
  players.get(id)!.volume = settings.volume;
  players.get(id)!.play().catch((error) => console.warn('Áudio não tocou', error));
}

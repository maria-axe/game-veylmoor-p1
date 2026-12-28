import { isPaused } from '../core/pause';
import { releasePointer } from '../input/pointer';

const LABELS: Record<string, string> = { L: 'L · Lazer', G: 'G · Garagem' };

/** On-screen elevator buttons, also answering to the keyboard (G, 1-7, L, Escape). */
export class FloorPanel {
  private panel = document.querySelector<HTMLDivElement>('#floors')!;

  constructor(floors: string[], private onChoose: (floor: string) => void) {
    const buttons = this.panel.querySelector<HTMLDivElement>('#floor-buttons')!;
    for (const floor of [...floors].reverse()) {
      const button = document.createElement('button');
      button.textContent = LABELS[floor] ?? floor;
      if (LABELS[floor]) button.className = 'wide';
      button.addEventListener('click', () => this.choose(floor));
      buttons.append(button);
    }
    this.panel.querySelector('#close-floors')!.addEventListener('click', () => this.close());
    addEventListener('keydown', (event) => {
      if (this.panel.hidden || isPaused()) return;
      const floor = event.key.toUpperCase();
      if (floors.includes(floor)) this.choose(floor);
      if (event.key !== 'Escape') return;
      event.preventDefault();
      this.close();
    });
  }

  open() {
    releasePointer();
    this.panel.hidden = false;
  }

  close() {
    this.panel.hidden = true;
  }

  private choose(floor: string) {
    this.close();
    this.onChoose(floor);
  }
}

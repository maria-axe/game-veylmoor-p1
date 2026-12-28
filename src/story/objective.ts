import { talking } from '../core/talking';

/** What the story needs to know to tell what comes next. */
export interface Progress {
  /** True down in the garage and out in the streets. */
  isDownstairs: boolean;
  isInCar: boolean;
  /** How much of the tank is empty, from 0 to 1. */
  fuelMissing: number;
  isFilling: boolean;
  isCarAtStation: boolean;
  isCarAtPump: boolean;
  isFuelPaid: boolean;
  isOnForestRoad: boolean;
  isAtCabin: boolean;
  /** Past the lake, within sight of the house. */
  isByCabin: boolean;
  isUpTheHill: boolean;
  isPastTurn: boolean;
  isAtOldStation: boolean;
  hasTalked: boolean;
  /** The hearth of the cabin: logs in her arms, logs in it, and how many it takes. */
  firewood: { carried: number; laid: number; needed: number; isLit: boolean; hasEntered: boolean };
  /** In the back of the car: her flashlight, and the suitcases she fetches once the fire burns. */
  things: { isFlashlightLeft: boolean; suitcases: { brought: number; carried: number; areInCar: boolean; needed: number } };
}

function aboutSuitcases({ brought, carried, areInCar, needed }: Progress['things']['suitcases']) {
  if (carried) return carried > 1 ? 'Leve as malas para dentro e deixe onde quiser' : 'Leve a mala para dentro e deixe onde quiser';
  // what comes after is not written yet
  if (brought >= needed) return '';
  return areInCar ? `Pegue as suas malas no porta-malas (${brought} de ${needed})` : `Leve as suas malas para dentro (${brought} de ${needed})`;
}

function aboutCabin({ firewood: { carried, laid, needed, isLit, hasEntered }, things }: Progress) {
  if (isLit) return aboutSuitcases(things.suitcases);
  if (laid >= needed) return 'Acenda a lareira';
  if (carried + laid >= needed) return 'Leve a lenha para a lareira';
  if (things.isFlashlightLeft && !hasEntered && !carried && !laid) return 'Pegue a lanterna no porta-malas do carro';
  if (!hasEntered && !carried && !laid) return 'Vá até a cabana';
  return `Pegue lenha na pilha ao lado da cabana (${carried + laid} de ${needed})`;
}

/** The next thing to do, for whoever missed what Carol said. */
export function objective(progress: Progress) {
  const { isInCar, fuelMissing, isCarAtPump } = progress;
  if (talking.isOn) return talking.isLeft ? 'Volte ao balcão para terminar a conversa' : 'Escolha o que responder';
  if (progress.isAtCabin) {
    if (progress.isPastTurn) return 'Volte: a cabana fica na estrada de terra';
    if (isInCar) {
      if (progress.isByCabin) return 'Estacione ao lado da cabana e desça';
      return progress.isUpTheHill ? 'Siga a trilha contornando o lago' : 'Vire à esquerda e suba a estrada de terra';
    }
    return aboutCabin(progress);
  }
  if (progress.isOnForestRoad) {
    if (progress.isFilling) return 'Espere o tanque encher';
    // paid for at the counter and not yet in the tank
    if (progress.hasTalked && progress.isFuelPaid) {
      if (!isCarAtPump) return 'Pare o carro ao lado de uma bomba';
      return isInCar ? 'Desça do carro para abastecer' : 'Abasteça o carro na bomba';
    }
    if (progress.hasTalked) return isInCar ? 'Siga em frente' : 'Volte para o carro';
    if (progress.isAtOldStation) return isInCar ? 'Pare no posto e desça' : 'Entre e fale com o atendente';
    return isInCar ? 'Siga pela estrada' : 'Volte para o carro';
  }
  if (progress.isFilling) return 'Espere o tanque encher';
  if (progress.isFuelPaid) {
    if (!isCarAtPump) return 'Pare o carro ao lado de uma bomba';
    return isInCar ? 'Desça do carro para abastecer' : 'Abasteça o carro na bomba';
  }
  // under half a tank she fills up before anything else
  if (fuelMissing <= 0.5) return isInCar ? 'Siga pela avenida' : 'Volte para o carro';
  if (progress.isCarAtStation) return isInCar ? 'Desça e vá pagar na loja do posto' : 'Pague no caixa da Veyl Mart';
  if (!progress.isDownstairs) return 'Vá de elevador até a garagem e pegue o carro';
  if (!isInCar) return 'Entre no carro';
  return 'Vá até o posto de gasolina na avenida';
}

import { hold } from '../core/hold';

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
  isUpTheHill: boolean;
  isPastTurn: boolean;
  isAtOldStation: boolean;
  hasTalked: boolean;
}

/** The next thing to do, for whoever missed what Carol said. */
export function objective(progress: Progress) {
  const { isInCar, fuelMissing, isCarAtPump } = progress;
  if (hold.isTalking) return 'Escolha o que responder';
  if (progress.isAtCabin) {
    if (progress.isPastTurn) return 'Volte: a cabana fica na estrada de terra';
    if (isInCar) return progress.isUpTheHill ? 'Estacione em frente à cabana e desça' : 'Vire à esquerda e suba a estrada de terra';
    return progress.hasTalked ? 'Vá até a porta da cabana' : 'Vá até a cabana, ou volte ao posto';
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

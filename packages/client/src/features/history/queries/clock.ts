import { Atom } from 'effect/reactivity';

const clockEvery = (interval: number) =>
  Atom.make((get) => {
    const timer = setInterval(() => get.setSelf(Date.now()), interval);
    get.addFinalizer(() => clearInterval(timer));
    return Date.now();
  }).pipe(Atom.setIdleTTL(0));

export const minuteClock = clockEvery(60_000);
export const secondClock = clockEvery(1_000);

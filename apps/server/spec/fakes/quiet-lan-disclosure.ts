import { Effect } from 'effect';
import type { Runtime } from '../../src/ports/runtime.ts';

export const quietLanDisclosure: Runtime['lanDisclosure'] = {
  listeningAtStartup: Effect.succeed(false),
  firstListen: Effect.never,
};

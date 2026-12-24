import {
  readBrowserAccess,
  type BrowserAccess,
} from '@porcelain/client/access';
import { Effect } from 'effect';
import { REQUEST_TIMEOUT_MS } from '@/config/limits';
import { browserTransport } from './transport';

export const browserAccess = readBrowserAccess(
  browserTransport(fetch, { reportUnauthorized: false }),
).pipe(
  Effect.timeoutOrElse({
    duration: REQUEST_TIMEOUT_MS,
    orElse: () => Effect.succeed<BrowserAccess>({ kind: 'paired' }),
  }),
);

import type { HttpServerResponse } from 'effect/http';
import { Effect } from 'effect';
import type { EndDeviceAccessUseCasePort } from '../../ports/end-device-access-use-case-port.ts';
import { RequestContext } from '../request-context.ts';
import {
  deliverBrowserCredential,
  replacedCredential,
} from './browser-credential.ts';
import {
  closeOnceAnswered,
  type DeviceConnectionCloser,
} from './end-device-access.ts';

export type PairingResponseOptions = {
  deviceConnections: DeviceConnectionCloser;
  access: { endDeviceAccess: EndDeviceAccessUseCasePort };
};

function endReplacedDevice(options: PairingResponseOptions) {
  return Effect.gen(function* () {
    const context = yield* RequestContext;
    const credential = replacedCredential(context);
    if (!credential) return;
    closeOnceAnswered(
      context,
      options.deviceConnections,
      yield* options.access.endDeviceAccess.execute({ credential }),
    );
  }).pipe(Effect.uninterruptible);
}

export function pairingResponse(
  options: PairingResponseOptions,
  cookie: { cookieMaxAgeSeconds: number },
) {
  return (response: HttpServerResponse.HttpServerResponse) =>
    Effect.gen(function* () {
      if (response.status === 200) yield* endReplacedDevice(options);
      return yield* deliverBrowserCredential(cookie, response);
    });
}

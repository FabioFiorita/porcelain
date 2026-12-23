import type { HttpServerResponse } from 'effect/http';
import {
  deliverBrowserCredential,
  replacedCredential,
} from './browser-credential.ts';
import {
  closeOnceAnswered,
  type DeviceConnectionCloser,
} from './end-device-access.ts';
import type { EndDeviceAccessUseCasePort } from '../../ports/end-device-access-use-case-port.ts';
import { Effect } from 'effect';
import { RequestContext } from '../request-context.ts';
import type { RefundPairingAttemptUseCasePort } from '../../ports/refund-pairing-attempt-use-case-port.ts';
import type { TakePairingAttemptUseCasePort } from '../../ports/take-pairing-attempt-use-case-port.ts';

export type PairingAttemptOptions = {
  deviceConnections: DeviceConnectionCloser;
  access: {
    endDeviceAccess: EndDeviceAccessUseCasePort;
    takePairingAttempt: TakePairingAttemptUseCasePort;
    refundPairingAttempt: RefundPairingAttemptUseCasePort;
  };
};

export function takePairingAttempt(options: PairingAttemptOptions) {
  return Effect.gen(function* () {
    const context = yield* RequestContext;
    yield* options.access.takePairingAttempt.execute({
      peer: context.client.address,
      crossOrigin: context.crossOrigin,
    });
  });
}

function refundSucceededPairingAttempt(options: PairingAttemptOptions) {
  return Effect.gen(function* () {
    const context = yield* RequestContext;
    yield* options.access.refundPairingAttempt.execute({
      peer: context.client.address,
      crossOrigin: context.crossOrigin,
    });
  });
}

function endReplacedDevice(options: PairingAttemptOptions) {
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
  options: PairingAttemptOptions,
  cookie: { cookieMaxAgeSeconds: number },
) {
  return (response: HttpServerResponse.HttpServerResponse) =>
    Effect.gen(function* () {
      if (response.status === 200) {
        yield* refundSucceededPairingAttempt(options);
        yield* endReplacedDevice(options);
      }
      return yield* deliverBrowserCredential(cookie, response);
    });
}

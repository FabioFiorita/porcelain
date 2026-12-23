import { type Context, Effect, Layer, Redacted } from 'effect';
import { Atom } from 'effect/reactivity';
import { remoteTransport } from '../../../shared/api/transport.ts';
import { ConnectionError } from '../../../shared/api/connection-error.ts';
import { RequestError } from '../../../shared/api/request-error.ts';
import { mapRequestErrors } from '../../../shared/api/effect-client.ts';
import {
  AccessPlatform,
  type AccessPlatformValue,
} from '../ports/access-platform.ts';
import { PairingPlatform } from '../ports/pairing-platform.ts';
import type { Transport } from '../../../shared/api/transport.ts';
import { AccessStore } from '../store.ts';
import { remoteLink, type PairingCode } from '../rules/pairing-link.ts';
import {
  connectionRoutes,
  incompatibleNote,
  remoteStatus,
} from '../rules/remotes.ts';
import { endAccess } from './end-access.ts';
import { readRemoteEnvironment } from '../queries/environments.ts';
import { BootstrapClient } from '../../../shared/api/bootstrap-client.ts';

type PairFailure =
  | Effect.Error<
      ReturnType<
        Context.Service.Shape<
          typeof BootstrapClient
        >['pairing']['redeemPairing']
      >
    >
  | ConnectionError
  | RequestError;

function rejectedPairing(error: PairFailure) {
  if (error instanceof RequestError) return true;
  if (error instanceof ConnectionError) return false;
  return (
    error._tag === 'InvalidPairingError' ||
    error._tag === 'InvalidDeviceDetailsError'
  );
}

function pairRemote(
  platform: AccessPlatformValue,
  value: string,
  expectedEnvironmentId?: string,
) {
  return Effect.gen(function* () {
    const link = remoteLink(value);
    if (!link)
      return yield* Effect.fail(
        new ConnectionError({
          message:
            'Paste the whole link porcelain pair printed, starting with http.',
        }),
      );
    if (expectedEnvironmentId && link.environmentId !== expectedEnvironmentId)
      return yield* Effect.fail(
        new ConnectionError({
          message:
            'That pairing link belongs to another computer. Add it as a separate environment.',
        }),
      );
    const transport = remoteTransport(link.address, undefined, platform.send);
    const health = yield* mapRequestErrors(
      Effect.gen(function* () {
        const api = yield* BootstrapClient;
        return yield* api.publicAccess.readHealth();
      }).pipe(Effect.provide(BootstrapClient.layer(transport))),
    );
    if (health.environmentId !== link.environmentId)
      return yield* Effect.fail(
        new ConnectionError({
          message:
            'Another Porcelain answered at that address than the one that made the link.',
        }),
      );
    const paired = yield* mapRequestErrors(
      Effect.gen(function* () {
        const api = yield* BootstrapClient;
        return yield* api.pairing.redeemPairing({
          payload: { code: link.code, platform: platform.name() },
        });
      }).pipe(Effect.provide(BootstrapClient.layer(transport))),
    ).pipe(
      Effect.mapError((error) =>
        rejectedPairing(error)
          ? new ConnectionError({
              message:
                'That link was not accepted. It works once, for a few minutes; run porcelain pair again.',
            })
          : error instanceof ConnectionError
            ? new ConnectionError({
                message: `Could not reach ${link.address}. Check that Porcelain runs there and that this device reaches it.`,
                cause: error.cause,
              })
            : error,
      ),
    );
    if (!paired.credential)
      return yield* Effect.fail(
        new ConnectionError({
          message: 'The remote paired but sent no credential.',
        }),
      );
    const credential = Redacted.make(paired.credential);
    const answer = yield* readRemoteEnvironment(
      remoteTransport(link.address, credential, platform.send),
      link.environmentId,
    );
    const status = remoteStatus(link, answer);
    if (status.kind !== 'online')
      return yield* Effect.fail(
        new ConnectionError({
          message:
            status.kind === 'other-server'
              ? 'Another Porcelain answered at that address than the one that made the link.'
              : status.kind === 'incompatible'
                ? incompatibleNote(status.update)
                : 'The remote paired but did not answer afterwards. Try again.',
        }),
      );
    return {
      environmentId: link.environmentId,
      address: link.address,
      name: status.name,
      credential,
      deviceId: paired.device.id,
    };
  });
}

export const pairEnvironment = Effect.fn('Environments.pairAndSave')(function* (
  value: string,
  expectedEnvironmentId?: string,
) {
  const store = yield* AccessStore;
  const platform = yield* AccessPlatform;
  if (store.state.value.status !== 'ready')
    return yield* Effect.fail(
      new ConnectionError({
        message: 'Read saved environments before pairing.',
      }),
    );
  const missing = store.state.value.missingCredentials.find(
    (entry) => entry.environmentId === remoteLink(value)?.environmentId,
  );
  if (
    missing &&
    !missing.routes.some(
      (route) => route.address === remoteLink(value)?.address,
    )
  )
    return yield* Effect.fail(
      new ConnectionError({
        message:
          'Use a pairing link for the connection whose credential is missing.',
      }),
    );
  const remote = yield* pairRemote(platform, value, expectedEnvironmentId);
  const replaced = store.state.value.remotes
    .filter((entry) => entry.environmentId === remote.environmentId)
    .flatMap(connectionRoutes)
    .filter((route) => route.address === remote.address);
  yield* store.save(remote);
  yield* Effect.forEach(replaced, (route) =>
    endAccess(remote.environmentId, route, platform.send),
  );
  return remote;
});

const redeemBrowserPairing = Effect.fn('BrowserSession.pair')(function* (
  link: PairingCode,
) {
  const platform = yield* PairingPlatform;
  const api = yield* BootstrapClient;
  const health = yield* mapRequestErrors(api.publicAccess.readHealth()).pipe(
    Effect.mapError((error) =>
      !(error instanceof ConnectionError) &&
      !(error instanceof RequestError) &&
      error._tag !== 'MissingEnvironmentIdentityError'
        ? new ConnectionError({
            message: 'That address answered, but it is not a Porcelain server.',
          })
        : new ConnectionError({
            message:
              'Could not reach Porcelain. Check that the server is running, then open the link again.',
            cause: error,
          }),
    ),
  );
  if (health.environmentId !== link.environmentId)
    return yield* Effect.fail(
      new ConnectionError({
        message: 'This link was made for a different Porcelain installation.',
      }),
    );
  const paired = yield* mapRequestErrors(
    api.pairing.redeemPairing({
      payload: { code: link.code, platform: platform.name() },
    }),
  ).pipe(
    Effect.mapError((error) =>
      rejectedPairing(error)
        ? new ConnectionError({
            message: 'This pairing link is not usable. Ask for a new one.',
          })
        : error,
    ),
  );
  const inventory = yield* mapRequestErrors(api.projects.readInventory()).pipe(
    Effect.mapError((error) =>
      error instanceof RequestError
        ? new ConnectionError({
            message:
              'Pairing succeeded but the workspace could not be loaded. Reload the page.',
          })
        : error,
    ),
  );
  return {
    inventory,
    principal: { kind: 'device' as const, deviceId: paired.device.id },
  };
});

export const pairBrowserSession = Atom.family(
  ({
    transport,
    platform,
  }: {
    transport: Transport;
    platform: Context.Service.Shape<typeof PairingPlatform>;
  }) =>
    Atom.runtime(
      Layer.merge(
        BootstrapClient.layer(transport),
        Layer.succeed(PairingPlatform, platform),
      ),
    ).fn((link: PairingCode) => redeemBrowserPairing(link)),
);

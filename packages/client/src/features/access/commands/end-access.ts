import { Effect } from 'effect';
import { REMOTE_STATUS_TIMEOUT_MS } from '../../../config/limits.ts';
import { BootstrapClient } from '../../../shared/api/bootstrap-client.ts';
import { remoteTransport } from '../../../shared/api/transport.ts';
import { endAccessUrl } from '../api.ts';
import type { AccessPlatformValue } from '../ports/access-platform.ts';
import type { ConnectionRoute } from '../rules/remotes.ts';

export const endAccess = Effect.fn('Environments.endAccess')(
  function* (
    environmentId: string,
    route: ConnectionRoute,
    send: AccessPlatformValue['send'],
  ) {
    const transport = remoteTransport(route.address, route.credential, send);
    const health = yield* Effect.gen(function* () {
      const api = yield* BootstrapClient;
      return yield* api.publicAccess.readHealth();
    }).pipe(Effect.provide(BootstrapClient.layer(transport)));
    if (health.environmentId !== environmentId) return false;
    const response = yield* Effect.tryPromise((signal) =>
      transport(endAccessUrl(), { method: 'DELETE', signal }),
    );
    return response.ok;
  },
  Effect.timeout(REMOTE_STATUS_TIMEOUT_MS),
  Effect.orElseSucceed(() => false),
);

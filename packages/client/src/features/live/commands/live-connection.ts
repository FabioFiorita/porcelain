import { operationStoreLayer } from '../../git-actions/store/operations.ts';
import type { AtomRef } from 'effect/reactivity';
import type { StatusActivity } from '../../access/ports/status-activity.ts';
import { createRouteTransport } from '../../access/store/route-transport.ts';
import type { ConnectionRoute } from '../../access/rules/remotes.ts';
import type { RouteChecks } from '../../access/ports/connection-factory.ts';
import { Equal, Layer, Option, Schema } from 'effect';
import {
  LIVE_REVISION_HEADER,
  liveRevisionHeaderSchema,
} from '@porcelain/contracts/access';
import type { Transport } from '../../../shared/api/transport.ts';
import type { SecureRandom } from 'effect/crypto';
import { OperationStore } from '../../git-actions/ports/operation-store.ts';
import { FileDrafts } from '../../files/store.ts';
import { createWorktreeConnection } from '../../../shared/api/worktree-connection.ts';
import type { WorktreeConnection } from '../../../shared/api/connection.ts';
import type { LiveConnection } from '../ports/connection.ts';
import type { Remote } from '../../access/rules/remotes.ts';
import type { AccessPlatformValue } from '../../access/ports/access-platform.ts';
import type { LiveDiagnostic } from '../rules/diagnostics.ts';
import { remoteLiveUpdates } from './remote-live-updates.ts';

const decodeRevision = Schema.decodeUnknownOption(liveRevisionHeaderSchema);

function observingRevisions(
  transport: Transport,
  liveUpdates: LiveConnection['liveUpdates'],
): Transport {
  return (path, init) =>
    transport(path, init).then((response) => {
      const revision = decodeRevision(
        response.headers.get(LIVE_REVISION_HEADER),
      );
      if (Option.isSome(revision)) liveUpdates.observeRevision(revision.value);
      return response;
    });
}

export function openLiveConnection(
  input: Omit<WorktreeConnection, 'request' | 'scope' | 'isClosed'> & {
    readonly address: string;
    readonly activeRoute?: AtomRef.ReadonlyRef<ConnectionRoute | undefined>;
    readonly routeChecks?: RouteChecks;
    readonly timeoutMs: number;
    readonly liveUpdates: LiveConnection['liveUpdates'];
    readonly onStatusChange?: (() => void) | undefined;
  },
  platform: Layer.Layer<SecureRandom.SecureRandom>,
  memoMap: Layer.MemoMap,
): LiveConnection & { readonly address: string } {
  const services = Layer.merge(
    Layer.fresh(operationStoreLayer),
    FileDrafts.layer,
  ).pipe(Layer.provideMerge(platform));
  const { connection: requests } = createWorktreeConnection(
    {
      ...input,
      transport: observingRevisions(input.transport, input.liveUpdates),
    },
    memoMap,
    services,
  );
  const connection = Equal.byReference({
    ...requests,
    get address() {
      return input.activeRoute?.value?.address ?? input.address;
    },
    ...(input.activeRoute ? { activeRoute: input.activeRoute } : {}),
    ...(input.routeChecks ? { routeChecks: input.routeChecks } : {}),
    liveUpdates: input.liveUpdates,
    ...(input.onStatusChange ? { onStatusChange: input.onStatusChange } : {}),
    operations: requests.runtime.runSync(OperationStore),
  });
  requests.runtime.runSync(FileDrafts).adopt(connection);
  return connection;
}

export function openRemoteConnection(
  input: Pick<
    Remote,
    'environmentId' | 'address' | 'credential' | 'deviceId' | 'alternateRoutes'
  > & {
    readonly send: AccessPlatformValue['send'];
    readonly activity?: StatusActivity;
    readonly diagnostic?: (event: LiveDiagnostic) => void;
    readonly onStatusChange?: (() => void) | undefined;
    readonly socket: Parameters<typeof remoteLiveUpdates>[2];
    readonly timeoutMs: number;
  },
  platform: Layer.Layer<SecureRandom.SecureRandom>,
  memoMap: Layer.MemoMap,
) {
  const routing = createRouteTransport({ ...input, name: '' }, input.send);
  const transport = routing.transport;
  return openLiveConnection(
    {
      environmentId: input.environmentId,
      address: input.address,
      transport,
      cacheIdentity: [input.address, input.deviceId ?? ''],
      activeRoute: routing.active,
      routeChecks: routing.checks,
      liveUpdates: remoteLiveUpdates(
        input.address,
        transport,
        input.socket,
        routing,
        input.activity,
        input.diagnostic,
      ),
      ...(input.onStatusChange ? { onStatusChange: input.onStatusChange } : {}),
      timeoutMs: input.timeoutMs,
    },
    platform,
    memoMap,
  );
}

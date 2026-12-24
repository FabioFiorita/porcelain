import type { AuthenticatedDevice } from '../../ports/end-device-access-use-case-port.ts';
import type { DeviceConnectionStore } from '../../ports/device-connection-store.ts';
import type { RequestContext } from '../request-context.ts';

export type DeviceConnectionCloser = Pick<DeviceConnectionStore, 'remove'>;

export function closeOnceAnswered(
  context: RequestContext['Service'],
  connections: DeviceConnectionCloser,
  ended: AuthenticatedDevice | undefined,
) {
  if (!ended) return;
  const close = () => connections.remove({ deviceId: ended.deviceId });
  if (context.response.destroyed) close();
  else context.response.once('close', close);
}

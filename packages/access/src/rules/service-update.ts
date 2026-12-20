import type {
  ServiceUpdateAuthority,
  ServiceUpdateRefusal,
  ServiceUpdateState,
  ServiceUpdateTarget,
} from '../models/service-update.ts';
export function serviceUpdateRefusal(
  state: ServiceUpdateState,
  target: ServiceUpdateTarget | undefined,
  authority: ServiceUpdateAuthority,
): ServiceUpdateRefusal | undefined {
  if (!authority.canUpdate) return { kind: 'untrusted' };
  if (!state.managed) return { kind: 'unmanaged' };
  if (state.running) return { kind: 'running' };
  if (
    target === undefined ||
    !state.available ||
    state.latest !== target.version
  )
    return { kind: 'not-offered' };
  return undefined;
}

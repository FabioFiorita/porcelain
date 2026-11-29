import { Context, type Effect } from 'effect';
import type { RouteState } from '../models/remote-access.ts';

export const ManagedLanStatusReporter = Context.Service<
  '@porcelain/access/ManagedLanStatusReporter',
  { readonly report: (status: RouteState['kind']) => Effect.Effect<void> }
>('@porcelain/access/ManagedLanStatusReporter');

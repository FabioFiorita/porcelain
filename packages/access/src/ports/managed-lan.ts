import { Context, type Effect } from 'effect';
import type { RouteState } from '../models/remote-access.ts';

export const ManagedLan = Context.Service<
  '@porcelain/access/ManagedLan',
  { readonly report: (status: RouteState['kind']) => Effect.Effect<void> }
>('@porcelain/access/ManagedLan');

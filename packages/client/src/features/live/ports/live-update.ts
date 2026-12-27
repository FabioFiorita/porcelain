import type { AtomRef } from 'effect/reactivity';
import type { Effect, Scope } from 'effect';
import type {
  LiveNotice,
  liveSubscriptionSchema,
} from '@porcelain/contracts/access';

export type LiveSubscription = typeof liveSubscriptionSchema.Type;

export type LiveSessionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable'
  | 'outdated'
  | 'unauthorized';

export type LiveUpdatePort = {
  readonly state: AtomRef.ReadonlyRef<LiveSessionState>;
  retry(): void;
  observeRevision(revision: number): void;
  connect(options: {
    onNotice: (notice: LiveNotice) => void;
    onReady: (ready: { readonly catchUp: boolean }) => void;
    onReconnect: () => void;
    onUnauthorized: () => void;
  }): Effect.Effect<
    { subscribe(value: LiveSubscription): void },
    never,
    Scope.Scope
  >;
};

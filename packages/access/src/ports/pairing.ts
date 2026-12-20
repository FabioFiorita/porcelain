import { type Effect, Context } from 'effect';
import type {
  NewPairingGrants,
  PairingGrantKey,
  PairingGrantRevocation,
  PairingRedemption,
  StoredPairingGrant,
  PairingAttempts,
  PairingAttemptBudgets,
  PairingReach,
  IssuePairingOptions as IssuePairingOptionsShape,
  RedeemPairingOptions as RedeemPairingOptionsShape,
  RefundPairingAttemptOptions as RefundPairingAttemptOptionsShape,
  TakePairingAttemptOptions as TakePairingAttemptOptionsShape,
} from '../models/pairing.ts';

export interface PairingGrantStore {
  add(input: NewPairingGrants): Effect.Effect<void>;
  find(input: PairingGrantKey): Effect.Effect<StoredPairingGrant | undefined>;
  list(): Effect.Effect<StoredPairingGrant[]>;
  markRevoked(input: PairingGrantRevocation): Effect.Effect<void>;
  redeem(input: PairingRedemption): Effect.Effect<void>;
}

export const PairingGrantStore = Context.Service<
  '@porcelain/access/PairingGrantStore',
  PairingGrantStore
>('@porcelain/access/PairingGrantStore');

export interface PairingAttemptStore {
  read(): PairingAttempts;
  save(input: PairingAttempts): void;
}

export const PairingAttemptStore = Context.Service<
  '@porcelain/access/PairingAttemptStore',
  PairingAttemptStore
>('@porcelain/access/PairingAttemptStore');

export const PairingAttemptBudgetStore = Context.Service<
  '@porcelain/access/PairingAttemptBudgetStore',
  PairingAttemptBudgets<PairingAttemptStore>
>('@porcelain/access/PairingAttemptBudgetStore');

export interface PairingReachReader {
  current(): PairingReach;
}

export const PairingReachReader = Context.Service<
  '@porcelain/access/PairingReachReader',
  PairingReachReader
>('@porcelain/access/PairingReachReader');

export const IssuePairingOptions = Context.Service<
  '@porcelain/access/IssuePairingOptions',
  IssuePairingOptionsShape
>('@porcelain/access/IssuePairingOptions');

export const RedeemPairingOptions = Context.Service<
  '@porcelain/access/RedeemPairingOptions',
  RedeemPairingOptionsShape
>('@porcelain/access/RedeemPairingOptions');

export const RefundPairingAttemptOptions = Context.Service<
  '@porcelain/access/RefundPairingAttemptOptions',
  RefundPairingAttemptOptionsShape
>('@porcelain/access/RefundPairingAttemptOptions');

export const TakePairingAttemptOptions = Context.Service<
  '@porcelain/access/TakePairingAttemptOptions',
  TakePairingAttemptOptionsShape
>('@porcelain/access/TakePairingAttemptOptions');

import { type Effect, Context } from 'effect';
import type {
  NewPairingGrants,
  PairingGrantKey,
  PairingGrantRevocation,
  PairingRedemption,
  StoredPairingGrant,
  PairingReach,
  IssuePairingOptions as IssuePairingOptionsShape,
  RedeemPairingOptions as RedeemPairingOptionsShape,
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

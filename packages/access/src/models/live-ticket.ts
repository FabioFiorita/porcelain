import type { DeviceRoute, Viewer } from './device.ts';
import type { Redacted } from 'effect';

export type StoredLiveTicket = {
  id: string;
  secretHash: string;
  deviceId: string;
  route: DeviceRoute;
  expiresAt: string;
};

export type LiveTickets = { tickets: readonly StoredLiveTicket[] };

export type LiveTicketTaken = {
  tickets: LiveTickets;
  ticket: StoredLiveTicket | undefined;
};

export type IssueLiveTicketInput = {
  viewer: Viewer;
  route: DeviceRoute;
};

export type IssueLiveTicketResult = {
  ticket: Redacted.Redacted<string>;
  expiresAt: string;
};

export type IssueLiveTicketOptions = {
  lifetimeMs: number;
  maxOutstanding: number;
  maxPerDevice: number;
};

export type RedeemLiveTicketInput = { ticket: string; route: DeviceRoute };

export type RedeemLiveTicketResult =
  | { kind: 'authenticated'; deviceId: string }
  | { kind: 'refused' };

export type RedeemLiveTicketOptions = { unusedLifetimeMs: number };

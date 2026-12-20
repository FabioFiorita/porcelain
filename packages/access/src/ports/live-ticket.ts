import { Context } from 'effect';
import type {
  LiveTickets,
  IssueLiveTicketOptions as IssueLiveTicketOptionsShape,
  RedeemLiveTicketOptions as RedeemLiveTicketOptionsShape,
} from '../models/live-ticket.ts';

export interface LiveTicketStore {
  read(): LiveTickets;
  save(input: LiveTickets): void;
}

export const LiveTicketStore = Context.Service<
  '@porcelain/access/LiveTicketStore',
  LiveTicketStore
>('@porcelain/access/LiveTicketStore');

export const IssueLiveTicketOptions = Context.Service<
  '@porcelain/access/IssueLiveTicketOptions',
  IssueLiveTicketOptionsShape
>('@porcelain/access/IssueLiveTicketOptions');

export const RedeemLiveTicketOptions = Context.Service<
  '@porcelain/access/RedeemLiveTicketOptions',
  RedeemLiveTicketOptionsShape
>('@porcelain/access/RedeemLiveTicketOptions');

import { Context, type Effect } from 'effect';
import type {
  DefaultRoute,
  NetworkAddress,
  RouteState,
  RemoteAccessSettings,
  ListenOutcome,
  RouteAddresses,
  RouteKey,
  RemoteRoutes,
  TunnelAnswer,
  TunnelTarget,
  TunnelHostnames,
  RemoteRouteOptions as RemoteRouteOptionsShape,
  RemoteAccessOptions as RemoteAccessOptionsShape,
} from '../models/remote-access.ts';

export interface NetworkAddressReader {
  list(): NetworkAddress[];
  defaultRoutes(): Effect.Effect<DefaultRoute[]>;
}

export const NetworkAddressReader = Context.Service<
  '@porcelain/access/NetworkAddressReader',
  NetworkAddressReader
>('@porcelain/access/NetworkAddressReader');

export const ManagedLanStatusReporter = Context.Service<
  '@porcelain/access/ManagedLanStatusReporter',
  { readonly report: (status: RouteState['kind']) => Effect.Effect<void> }
>('@porcelain/access/ManagedLanStatusReporter');

export interface RemoteAccessStore {
  read(): Effect.Effect<RemoteAccessSettings>;
  save(input: RemoteAccessSettings): Effect.Effect<void>;
}

export const RemoteAccessStore = Context.Service<
  '@porcelain/access/RemoteAccessStore',
  RemoteAccessStore
>('@porcelain/access/RemoteAccessStore');

export interface RouteListenerRunner {
  listen(input: RouteAddresses): Effect.Effect<ListenOutcome>;
  close(input: RouteKey): Effect.Effect<void>;
}

export const RouteListenerRunner = Context.Service<
  '@porcelain/access/RouteListenerRunner',
  RouteListenerRunner
>('@porcelain/access/RouteListenerRunner');

export interface RouteStateStore {
  read(): RemoteRoutes;
  save(input: RemoteRoutes): void;
}

export const RouteStateStore = Context.Service<
  '@porcelain/access/RouteStateStore',
  RouteStateStore
>('@porcelain/access/RouteStateStore');

export interface TunnelProbe {
  probe(input: TunnelTarget): Effect.Effect<TunnelAnswer>;
}

export const TunnelProbe = Context.Service<
  '@porcelain/access/TunnelProbe',
  TunnelProbe
>('@porcelain/access/TunnelProbe');

export interface TunnelConnectionStore {
  retain(input: TunnelHostnames): void;
}

export const TunnelConnectionStore = Context.Service<
  '@porcelain/access/TunnelConnectionStore',
  TunnelConnectionStore
>('@porcelain/access/TunnelConnectionStore');

export const RemoteRouteOptions = Context.Service<
  '@porcelain/access/RemoteRouteOptions',
  RemoteRouteOptionsShape
>('@porcelain/access/RemoteRouteOptions');

export const RemoteAccessOptions = Context.Service<
  '@porcelain/access/RemoteAccessOptions',
  RemoteAccessOptionsShape
>('@porcelain/access/RemoteAccessOptions');

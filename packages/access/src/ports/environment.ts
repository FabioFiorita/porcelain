import { type Effect, Context } from 'effect';
import type { ChosenEnvironmentLabel } from '../models/environment.ts';

export interface EnvironmentIdentityReader {
  environmentId(): Effect.Effect<string | undefined>;
}

export const EnvironmentIdentityReader = Context.Service<
  '@porcelain/access/EnvironmentIdentityReader',
  EnvironmentIdentityReader
>('@porcelain/access/EnvironmentIdentityReader');

export interface EnvironmentLabelStore {
  read(): Effect.Effect<ChosenEnvironmentLabel>;
  save(input: ChosenEnvironmentLabel): Effect.Effect<void>;
}

export const EnvironmentLabelStore = Context.Service<
  '@porcelain/access/EnvironmentLabelStore',
  EnvironmentLabelStore
>('@porcelain/access/EnvironmentLabelStore');

export interface HostNameReader {
  hostName(): string;
}

export const HostNameReader = Context.Service<
  '@porcelain/access/HostNameReader',
  HostNameReader
>('@porcelain/access/HostNameReader');

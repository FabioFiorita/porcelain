import { OwnerProbe } from '../ports/owner-probe.ts';
import { NodeServices } from '@effect/platform-node';
import { Config, Layer, Schema, Clock, Effect } from 'effect';
import {
  DamagedDatabaseError,
  DatabaseCopyError,
  InvalidDataDirectoryError,
  UnsupportedDatabaseVersionError,
} from '@porcelain/storage';
import { socketOwnerProbeLayer } from '../adapters/access/socket-owner-probe.ts';
import { CliRuntime, createCliRunner } from '../cli/runner.ts';
import { readCliSettings } from '../config/cli-settings.ts';
import { ServeConfigurationError } from '../config/errors/serve-configuration-error.ts';
import { SocketPathTooLongError } from '../config/errors/socket-path-too-long-error.ts';
import { DataDirectoryInsecureError } from '../runtime/errors/data-directory-insecure-error.ts';
import { DataDirectoryOwnedError } from '../runtime/errors/data-directory-owned-error.ts';
import { OwnerSocketUnreadableError } from '../runtime/errors/owner-socket-unreadable-error.ts';
import { OwnerSocketModeError } from '../runtime/errors/owner-socket-mode-error.ts';
import { PortInUseError } from '../runtime/errors/port-in-use-error.ts';
import type { ServerSettings } from '../config/server-settings.ts';
import type { ServerHost } from '../ports/server-host.ts';
import { startServer } from './compose-server.ts';
import { ServiceCutoverBlockedError } from '../installer/service-cutover.ts';

export const runCli = createCliRunner(
  Layer.effect(
    CliRuntime,
    Effect.gen(function* () {
      return {
        startServer: Effect.fn('CliHost.startServer')(function* (
          settings: ServerSettings,
          host: ServerHost,
        ) {
          return yield* startServer(settings, host);
        }),
        ownerProbe: yield* OwnerProbe,
        clock: yield* Clock.Clock,
        limits: readCliSettings().limits,
        actionableErrors: [
          ServeConfigurationError,
          DataDirectoryOwnedError,
          ServiceCutoverBlockedError,
          DataDirectoryInsecureError,
          OwnerSocketUnreadableError,
          OwnerSocketModeError,
          SocketPathTooLongError,
          PortInUseError,
          InvalidDataDirectoryError,
          DamagedDatabaseError,
          DatabaseCopyError,
          UnsupportedDatabaseVersionError,
          Config.ConfigError,
          Schema.SchemaError,
        ],
      };
    }),
  ).pipe(Layer.provide(socketOwnerProbeLayer)),
  NodeServices.layer,
);

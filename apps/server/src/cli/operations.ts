import { Context, Effect, FileSystem, Layer, Path, type Clock } from 'effect';
import type { OwnerRequestError } from './errors/owner-request-error.ts';
import type { Limits } from '../config/limits.ts';
import type { ServerSettings } from '../config/server-settings.ts';
import type { OwnerProbe } from '../ports/owner-probe.ts';
import {
  openLink,
  openServiceUpdateRunner,
  readPackageVersion,
} from '../installer/index.ts';
import {
  issuePairings,
  listAccess,
  revokeAccess,
  setDeviceTrust,
} from './access-commands.ts';
import { runLocalServer, type StartServer } from './launcher.ts';
import { runServiceCommand } from './service.ts';
import { cliPackageRoot } from './package-version.ts';
import { shareRemoteAccess } from './share-command.ts';
import { reportStatus } from './status.ts';
import { printComments } from './comments-command.ts';
import { runWalkthroughCommand } from './walkthrough-command.ts';
import { openInPorcelain } from './open-command.ts';
import { printTraceSummary } from './trace-summary.ts';
import type {
  ServiceSettings,
  ShareAction,
  StatusSettings,
  WalkthroughAction,
} from './settings.ts';

type PairSettings = StatusSettings & {
  readonly labels: readonly string[];
  readonly addresses: readonly string[];
  readonly trusted: boolean;
};

export class CliHost extends Context.Service<
  CliHost,
  {
    readonly startServer: StartServer;
    readonly ownerProbe: OwnerProbe;
    readonly clock: Clock.Clock;
    readonly limits: Limits;
    readonly homeDirectory: string;
    readonly searchPath: string;
    readonly stdout: (message: string) => void;
    readonly stderr: (message: string) => void;
    readonly prepareWebRoot: Effect.Effect<string> | undefined;
    readonly currentDirectory: string;
  }
>()('@porcelain/server/CliHost') {}

export class CliOperations extends Context.Service<
  CliOperations,
  {
    readonly serve: (settings: ServerSettings) => Effect.Effect<void>;
    readonly status: (settings: StatusSettings) => Effect.Effect<number>;
    readonly pair: (
      settings: PairSettings,
    ) => Effect.Effect<void, OwnerRequestError>;
    readonly devices: (
      settings: StatusSettings,
    ) => Effect.Effect<void, OwnerRequestError>;
    readonly revoke: (
      settings: StatusSettings & { readonly id: string },
    ) => Effect.Effect<number, OwnerRequestError>;
    readonly trust: (
      settings: StatusSettings & {
        readonly id: string;
        readonly trusted: boolean;
      },
    ) => Effect.Effect<void, OwnerRequestError>;
    readonly share: (
      settings: StatusSettings & { readonly action: ShareAction },
    ) => Effect.Effect<number, OwnerRequestError>;
    readonly service: (settings: ServiceSettings) => Effect.Effect<void>;
    readonly traceSummary: (
      settings: StatusSettings & {
        readonly windowMs: number | undefined;
        readonly limit: number;
      },
    ) => Effect.Effect<number>;
    readonly comments: (
      settings: StatusSettings & { readonly json: boolean },
    ) => Effect.Effect<void, OwnerRequestError>;
    readonly walkthrough: (
      settings: StatusSettings & { readonly action: WalkthroughAction },
    ) => Effect.Effect<void, OwnerRequestError>;
    readonly open: (
      settings: StatusSettings & {
        readonly target: string;
        readonly printUrl: boolean;
        readonly desktop: boolean;
      },
    ) => Effect.Effect<number, OwnerRequestError>;
  }
>()('@porcelain/server/CliOperations') {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const host = yield* CliHost;
      const fs = yield* FileSystem.FileSystem;
      const pathApi = yield* Path.Path;
      const installerEnvironment =
        yield* Effect.context<
          Effect.Services<ReturnType<typeof openServiceUpdateRunner>>
        >();
      const {
        homeDirectory,
        searchPath,
        clock,
        ownerProbe,
        limits,
        stdout,
        stderr,
      } = host;
      const output = { stdout, stderr };
      const currentDirectory = fs
        .realPath(host.currentDirectory)
        .pipe(Effect.orElseSucceed(() => host.currentDirectory));
      return CliOperations.of({
        serve: Effect.fn('Cli.serve')(
          function* (settings) {
            const webRoot =
              host.prepareWebRoot === undefined
                ? settings.webRoot
                : yield* host.prepareWebRoot;
            const packageRoot = yield* cliPackageRoot().pipe(Effect.orDie);
            const version = yield* readPackageVersion(packageRoot).pipe(
              Effect.orDie,
            );
            const serviceUpdateRunner = yield* Effect.acquireRelease(
              openServiceUpdateRunner({
                homeDirectory,
                packageRoot,
                searchPath,
                command: limits.installer.command,
                latestVersionTimeoutMs: limits.installer.latestVersionTimeoutMs,
                locks: limits.locks,
              }),
              (runner) => runner.close(),
            );
            return yield* runLocalServer(
              { ...settings, webRoot },
              {
                startServer: host.startServer,
                host: {
                  serviceUpdateRunner,
                  version,
                  servicePackageRoot: packageRoot,
                },
                output: (message) => stdout(`${message}\n`),
              },
            ).pipe(
              Effect.provideService(FileSystem.FileSystem, fs),
              Effect.provideService(Path.Path, pathApi),
            );
          },
          Effect.scoped,
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, pathApi),
          Effect.provide(installerEnvironment),
        ),
        status: Effect.fn('Cli.status')((settings) =>
          reportStatus(settings, output, limits.owner.probeTimeoutMs),
        ),
        pair: Effect.fn('Cli.pair')((settings) =>
          issuePairings(settings.dataDirectory, settings, output, limits),
        ),
        devices: Effect.fn('Cli.devices')((settings) =>
          listAccess(settings.dataDirectory, output, limits),
        ),
        revoke: Effect.fn('Cli.revoke')((settings) =>
          revokeAccess(
            settings.dataDirectory,
            settings.id,
            output,
            limits,
          ).pipe(Effect.map((revoked) => (revoked ? 0 : 1))),
        ),
        trust: Effect.fn('Cli.trust')((settings) =>
          setDeviceTrust(settings.dataDirectory, settings, output, limits),
        ),
        share: Effect.fn('Cli.share')((settings) =>
          shareRemoteAccess(
            settings.dataDirectory,
            settings.action,
            output,
            limits,
          ),
        ),
        comments: Effect.fn('Cli.comments')(function* (settings) {
          yield* printComments(
            {
              dataDirectory: settings.dataDirectory,
              directory: yield* currentDirectory,
              json: settings.json,
            },
            stdout,
            limits,
          );
        }),
        walkthrough: Effect.fn('Cli.walkthrough')(
          function* (settings) {
            yield* runWalkthroughCommand(
              { ...settings, directory: yield* currentDirectory },
              stdout,
              limits,
            );
          },
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, pathApi),
        ),
        open: Effect.fn('Cli.open')(
          (settings) =>
            openInPorcelain(
              { ...settings, directory: host.currentDirectory },
              output,
              limits,
              (link) =>
                openLink(link).pipe(
                  Effect.orElseSucceed(() => false),
                  Effect.provide(installerEnvironment),
                ),
            ),
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, pathApi),
        ),
        traceSummary: Effect.fn('Cli.traceSummary')(function* (settings) {
          const now = yield* clock.currentTimeMillis;
          return yield* printTraceSummary(
            {
              dataDirectory: settings.dataDirectory,
              sinceMs:
                settings.windowMs === undefined
                  ? undefined
                  : now - settings.windowMs,
              limit: settings.limit,
            },
            output,
          ).pipe(Effect.provideService(FileSystem.FileSystem, fs));
        }),
        service: Effect.fn('Cli.service')((settings) =>
          runServiceCommand(settings, {
            homeDirectory,
            searchPath,
            clock,
            ownerProbe,
            limits,
            stdout,
          }).pipe(
            Effect.orDie,
            Effect.provideService(FileSystem.FileSystem, fs),
            Effect.provideService(Path.Path, pathApi),
            Effect.provide(installerEnvironment),
          ),
        ),
      });
    }),
  );
}

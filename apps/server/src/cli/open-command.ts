import { Effect, FileSystem, Path } from 'effect';
import { HttpApiClient } from 'effect/http-api';
import {
  OwnerProjectsApi,
  workspaceRoute,
  type OpenTargetQuery,
} from '@porcelain/contracts/projects';
import { pullRequestLink } from '@porcelain/projects/rules';
import type { Limits } from '../config/limits.ts';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import { ownerHttpClient, ownerRequest, probeOwner } from './owner-client.ts';

type OpenSettings = {
  readonly dataDirectory: string;
  readonly directory: string;
  readonly target: string;
  readonly printUrl: boolean;
  readonly desktop: boolean;
};
type Output = {
  readonly stdout: (message: string) => void;
  readonly stderr: (message: string) => void;
};

const unspecifiedHosts = new Map([
  ['0.0.0.0', '127.0.0.1'],
  ['[::]', '[::1]'],
]);

function browserOrigin(address: string): string {
  const url = new URL(address);
  url.hostname = unspecifiedHosts.get(url.hostname) ?? url.hostname;
  return url.origin;
}

function desktopLink(request: OpenTargetQuery): string {
  const link = new URL('porcelain://open');
  if (request.path !== undefined) link.searchParams.set('path', request.path);
  if (request.pullRequest !== undefined)
    link.searchParams.set('prUrl', request.pullRequest);
  return link.href;
}

const openRequest = Effect.fn('openRequest')(function* (
  target: string,
  directory: string,
) {
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(target))
    return pullRequestLink(target) === undefined
      ? `Porcelain opens a folder or a GitHub pull request link, such as https://github.com/owner/repository/pull/1. It cannot open ${target}.`
      : { pullRequest: target };
  const fs = yield* FileSystem.FileSystem;
  const path = (yield* Path.Path).resolve(directory, target);
  const real = yield* fs
    .realPath(path)
    .pipe(Effect.orElseSucceed(() => undefined));
  return real === undefined ? `There is no folder at ${path}.` : { path: real };
});

const browserLink = Effect.fn('browserLink')(function* (
  settings: OpenSettings,
  request: OpenTargetQuery,
  output: Output,
  limits: Limits,
) {
  const probe = yield* probeOwner({
    socketPath: ownerSocketPath(settings.dataDirectory),
    timeoutMs: limits.owner.probeTimeoutMs,
  });
  if (probe.kind !== 'running') {
    output.stderr(
      probe.kind === 'absent'
        ? `Porcelain is not running for ${settings.dataDirectory}. Start it with porcelain serve, or add --desktop to open the Mac app.\n`
        : `Could not reach Porcelain: ${probe.reason}\n`,
    );
    return undefined;
  }
  const client = yield* HttpApiClient.makeWith(OwnerProjectsApi, {
    httpClient: ownerHttpClient(
      settings.dataDirectory,
      limits.owner.requestTimeoutMs,
    ),
  });
  const target = yield* ownerRequest(
    client.ownerProjects.resolveOpenTarget({ query: request }),
  );
  return `${browserOrigin(probe.status.address)}${workspaceRoute(target)}`;
});

export const openInPorcelain = Effect.fn('openInPorcelain')(function* (
  settings: OpenSettings,
  output: Output,
  limits: Limits,
  launch: (link: string) => Effect.Effect<boolean>,
) {
  const request = yield* openRequest(settings.target, settings.directory);
  if (typeof request === 'string') {
    output.stderr(`${request}\n`);
    return 1;
  }
  const link = settings.desktop
    ? desktopLink(request)
    : yield* browserLink(settings, request, output, limits);
  if (link === undefined) return 1;
  if (settings.printUrl) {
    output.stdout(`${link}\n`);
    return 0;
  }
  if (yield* launch(link)) {
    output.stdout(`Opened ${link}\n`);
    return 0;
  }
  output.stderr(`Could not open ${link} here. Open it yourself.\n`);
  return 1;
});

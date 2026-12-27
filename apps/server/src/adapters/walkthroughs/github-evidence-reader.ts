import { randomUUID } from 'node:crypto';
import { Effect, Layer, Option } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { GitHubReader, GitHubAccountStore } from '@porcelain/reviews/ports';
import {
  githubAccountCandidates,
  mapPullRequestChecks,
} from '@porcelain/reviews/rules';
import { EvidenceReader } from '@porcelain/walkthroughs/ports';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import { notForReview } from '@porcelain/walkthroughs/rules';
import { captureGitPlatform } from '@porcelain/git/discovery';
import { isHistoryAncestor } from '@porcelain/git/history';
import type { Limits } from '../../config/limits.ts';
import type {
  EvidenceAsset,
  WalkthroughEvidence,
} from '@porcelain/walkthroughs/models';

function withoutEvidence(
  unavailable: WalkthroughEvidence['unavailable'],
): WalkthroughEvidence {
  return { title: '', body: '', checks: undefined, assets: [], unavailable };
}

function allowedImageUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    url.username === '' &&
    url.password === '' &&
    url.port === '' &&
    [
      'private-user-images.githubusercontent.com',
      'user-images.githubusercontent.com',
      'github-production-user-asset-6210df.s3.amazonaws.com',
      'github.com',
    ].includes(url.hostname) &&
    (url.hostname !== 'github.com' ||
      url.pathname.startsWith('/user-attachments/assets/'))
  );
}
function githubImageUrls(html: string): string[] {
  return [
    ...new Set(
      [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)]
        .map((match) => (match[1] ?? '').replaceAll('&amp;', '&'))
        .filter((value) => {
          try {
            return allowedImageUrl(new URL(value));
          } catch {
            return false;
          }
        }),
    ),
  ].slice(0, 20);
}
const OTHER_PULLS_SHOWN = 3;
export const githubEvidenceReaderLayer = (limits: Limits['git']) =>
  Layer.effect(
    EvidenceReader,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      const fetch = yield* FetchHttpClient.Fetch;
      const github = yield* GitHubReader;
      const accounts = yield* GitHubAccountStore;
      return EvidenceReader.of({
        read: Effect.fn('EvidenceReader.read')(
          function* ({
            projectId,
            repository,
            number,
            headOid,
            baseRef,
            worktreePath,
          }) {
            const preference = yield* accounts.read({ projectId });
            const repositoryKey =
              `${repository.owner}/${repository.repo}`.toLowerCase();
            const candidates = githubAccountCandidates(
              yield* github.accounts(),
              preference?.repository.toLowerCase() === repositoryKey
                ? preference
                : undefined,
              repositoryKey,
            );
            let probeFailed = false;
            const account = yield* Effect.findFirst(candidates, (account) =>
              github.canRead({ ...repository, account }).pipe(
                Effect.orElseSucceed(() => {
                  probeFailed = true;
                  return false;
                }),
              ),
            );
            if (Option.isNone(account))
              return withoutEvidence(
                probeFailed ? 'github_unavailable' : 'github_account',
              );
            const pr = yield* github.read({
              ...repository,
              account: account.value,
              number,
            });
            if (pr.headRefOid !== headOid)
              return withoutEvidence('head_mismatch');
            const {
              checks: recorded,
              checksSummary: state,
              checksTruncated,
            } = mapPullRequestChecks(pr);
            const checks =
              state === undefined
                ? undefined
                : {
                    state,
                    checksTruncated,
                    results: recorded.map(({ name, status, conclusion }) => ({
                      name,
                      status: conclusion ?? status,
                    })),
                  };
            const assets: EvidenceAsset[] = [];
            for (const url of githubImageUrls(pr.bodyHTML ?? '')) {
              const asset = yield* Effect.tryPromise({
                try: async () => {
                  const signal = AbortSignal.timeout(15000);
                  let destination = new URL(url);
                  let response: Response;
                  for (let redirects = 0; ; redirects++) {
                    if (!allowedImageUrl(destination)) return undefined;
                    response = await fetch(destination, {
                      signal,
                      redirect: 'manual',
                    });
                    if (![301, 302, 303, 307, 308].includes(response.status))
                      break;
                    await response.body?.cancel();
                    const location = response.headers.get('location');
                    if (!location || redirects === 5) return undefined;
                    destination = new URL(location, destination);
                  }
                  const mediaType =
                    (response.headers.get('content-type') ?? '').split(
                      ';',
                    )[0] ?? '';
                  if (
                    !response.ok ||
                    ![
                      'image/png',
                      'image/jpeg',
                      'image/webp',
                      'image/gif',
                    ].includes(mediaType)
                  )
                    return undefined;
                  const reader = response.body?.getReader();
                  if (!reader) return undefined;
                  const chunks: Uint8Array[] = [];
                  let size = 0;
                  try {
                    while (true) {
                      const next:
                        | { done: true; value?: undefined }
                        | { done: false; value: Uint8Array } =
                        await reader.read();
                      if (next.done) break;
                      size += next.value.byteLength;
                      if (size > 10 * 1024 * 1024) return undefined;
                      chunks.push(next.value);
                    }
                    return {
                      id: randomUUID(),
                      mediaType,
                      bytes: Buffer.concat(chunks),
                      caption: 'Image attached to the pull request',
                    };
                  } finally {
                    await reader.cancel();
                  }
                },
                catch: () =>
                  new WalkthroughFailedError({
                    kind: 'other',
                    message: 'A pull request image could not be read.',
                  }),
              }).pipe(Effect.orElseSucceed(() => undefined));
              if (asset) assets.push(asset);
            }
            const remote =
              /^refs\/remotes\/([^/]+)\//.exec(baseRef)?.[1] ?? 'origin';
            const containing = yield* github
              .list({
                ...repository,
                account: account.value,
                branches: [pr.headRefName],
              })
              .pipe(
                Effect.flatMap(({ open }) => {
                  const own = open.find((pull) => pull.number === number);
                  if (own === undefined) return Effect.succeed([]);
                  return Effect.filter(
                    open
                      .filter(
                        (other) =>
                          other.number !== number &&
                          other.headRefName !== own.headRefName &&
                          other.baseRefName === own.baseRefName &&
                          !notForReview(other.title) &&
                          other.isCrossRepository !== true,
                      )
                      .sort(
                        (one, other) =>
                          Number(one.isDraft) - Number(other.isDraft) ||
                          one.number - other.number,
                      ),
                    (other) =>
                      isHistoryAncestor(
                        worktreePath,
                        headOid,
                        `refs/remotes/${remote}/${other.headRefName}`,
                        limits,
                      ).pipe(Effect.orElseSucceed(() => false)),
                    { concurrency: 4 },
                  );
                }),
                provideGit,
                Effect.orElseSucceed(() => []),
              );
            const facts =
              containing.length === 0
                ? []
                : [
                    {
                      title: `Already inside ${containing
                        .slice(0, OTHER_PULLS_SHOWN)
                        .map((other) => `#${other.number}`)
                        .join(', ')}${
                        containing.length > OTHER_PULLS_SHOWN
                          ? ` and ${containing.length - OTHER_PULLS_SHOWN} more`
                          : ''
                      }.`,
                      text: `Merging ${containing
                        .slice(0, OTHER_PULLS_SHOWN)
                        .map((other) => `“${other.title}”`)
                        .join(' or ')} brings all of this in too.`,
                    },
                  ];
            return { title: pr.title, body: pr.body, checks, assets, facts };
          },
          Effect.orElseSucceed(() => withoutEvidence('github_unavailable')),
        ),
      });
    }),
  );

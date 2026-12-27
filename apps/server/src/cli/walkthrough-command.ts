import { Effect, FileSystem, Option, Path, Schema } from 'effect';
import { HttpApiClient } from 'effect/http-api';
import {
  claimDraftsSchema,
  MAX_PAGE_LENGTH,
  OwnerOverviewApi,
  type AddOverviewResponse,
} from '@porcelain/contracts/walkthroughs';
import type { Limits } from '../config/limits.ts';
import { OwnerRequestError } from './errors/owner-request-error.ts';
import { ownerHttpClient, ownerRequest } from './owner-client.ts';
import type { WalkthroughAction } from './settings.ts';
import { WALKTHROUGH_GUIDE } from './walkthrough-guide.ts';

const LISTED = 30;
const IMAGE = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(.*?)\2/gi;
const mediaTypes = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.svg', 'image/svg+xml'],
]);

const BRANCH_REF = /^refs\/(?:remotes|heads)\//;
const branchRef = (name: string) => {
  if (BRANCH_REF.test(name)) return name;
  return `refs/${name.startsWith('origin/') ? 'remotes' : 'heads'}/${name}`;
};

const refuse = (message: string) =>
  Effect.fail(new OwnerRequestError({ message }));

const readClaims = Effect.fn('readClaims')(function* (path: string) {
  const fs = yield* FileSystem.FileSystem;
  const text = yield* fs
    .readFileString(path)
    .pipe(Effect.catch(() => refuse(`Could not read the claims at ${path}.`)));
  return yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(claimDraftsSchema),
  )(text, { errors: 'all' }).pipe(
    Effect.catch((error) =>
      refuse(
        `The claims in ${path} do not have the expected shape. Run porcelain walkthrough guide to see it.\n${error.message}`,
      ),
    ),
  );
});

const readPage = Effect.fn('readPage')(function* (path: string) {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const html = yield* fs
    .readFileString(path)
    .pipe(Effect.catch(() => refuse(`Could not read the page at ${path}.`)));
  const images = new Map<string, string>();
  for (const [, , , source = ''] of html.matchAll(IMAGE)) {
    if (source.startsWith('data:') || images.has(source)) continue;
    const mediaType = mediaTypes.get(paths.extname(source).toLowerCase());
    if (mediaType === undefined || /^[a-z]+:/i.test(source))
      return yield* refuse(
        `The page shows ${source}. Save it as a png, jpg, webp, gif or svg file next to the page.`,
      );
    const name = yield* Effect.try(() => decodeURI(source)).pipe(
      Effect.catch(() =>
        refuse(
          `The page shows ${source}, whose name is not a valid address. Write % as %25.`,
        ),
      ),
    );
    const file = paths.resolve(paths.dirname(path), name);
    const bytes = yield* fs
      .readFile(file)
      .pipe(
        Effect.catch(() =>
          refuse(`The page shows ${source}, but ${file} is missing.`),
        ),
      );
    images.set(
      source,
      `data:${mediaType};base64,${Buffer.from(bytes).toString('base64')}`,
    );
  }
  const page = html.replace(
    IMAGE,
    (_, start: string, quote: string, source: string) =>
      `${start}${quote}${images.get(source) ?? source}${quote}`,
  );
  if (page.length > MAX_PAGE_LENGTH)
    return yield* refuse(
      'The page and its images are larger than 8 MB. Use smaller images.',
    );
  return page;
});

const listed = (lines: readonly string[]) =>
  [
    ...lines.slice(0, LISTED).map((line) => `- ${line}`),
    ...(lines.length > LISTED ? [`and ${lines.length - LISTED} more`] : []),
  ].join('\n');

function reportOf(
  added: AddOverviewResponse,
  sent: { page: boolean; claims: boolean },
) {
  const { claims, files, baseRef, unexplained, warnings } = added;
  const lines = sent.page ? ['The page is in the Walkthrough.'] : [];
  if (sent.claims) {
    lines.push(
      `${claims} claims explain ${files - unexplained.length} of ${files} changed files, compared with ${baseRef?.replace(BRANCH_REF, '')}. A fresh agent is checking them now.`,
    );
    if (unexplained.length > 0)
      lines.push(`No claim explains these files:\n${listed(unexplained)}`);
    if (warnings.length > 0) lines.push(`Please fix:\n${listed(warnings)}`);
  }
  return `${lines.join('\n\n')}\n`;
}

export const runWalkthroughCommand = Effect.fn('runWalkthroughCommand')(
  function* (
    input: {
      readonly dataDirectory: string;
      readonly directory: string;
      readonly action: WalkthroughAction;
    },
    stdout: (message: string) => void,
    limits: Limits,
  ) {
    const { action, directory } = input;
    if (action.kind === 'guide') {
      stdout(WALKTHROUGH_GUIDE);
      return;
    }
    const paths = yield* Path.Path;
    const client = yield* HttpApiClient.makeWith(OwnerOverviewApi, {
      httpClient: ownerHttpClient(
        input.dataDirectory,
        limits.owner.addOverviewTimeoutMs,
      ),
    });
    const query = { path: directory };
    if (action.kind === 'remove') {
      yield* ownerRequest(client.ownerOverview.removeOverview({ query }));
      stdout('The page and the claims were removed from the Walkthrough.\n');
      return;
    }
    const at = (path: string) => paths.resolve(directory, path);
    const html = Option.isSome(action.page)
      ? yield* readPage(at(action.page.value))
      : undefined;
    const claims = Option.isSome(action.claims)
      ? yield* readClaims(at(action.claims.value))
      : undefined;
    if (html === undefined && claims === undefined)
      return yield* refuse(
        'Name a page, claims, or both: porcelain walkthrough add page.html --claims claims.json',
      );
    const added = yield* ownerRequest(
      client.ownerOverview.addOverview({
        query,
        payload: {
          html,
          claims,
          base: Option.getOrUndefined(Option.map(action.base, branchRef)),
        },
      }),
    );
    stdout(
      reportOf(added, {
        page: html !== undefined,
        claims: claims !== undefined,
      }),
    );
  },
);

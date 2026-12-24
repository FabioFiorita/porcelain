import { GitHubReadError } from '@porcelain/reviews/errors';
import { Effect, Layer, Schema } from 'effect';
import {
  captureGitPlatform,
  listGitHubArtifacts,
  readGitHubArtifact,
  renderGitHubMarkdown,
} from '@porcelain/git/discovery';
import { GitHubArtifactReader } from '@porcelain/reviews/ports';
import type { Limits } from '../../config/limits.ts';

const listSchema = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      number: Schema.Int,
      name: Schema.String,
      type: Schema.String,
      commit_oid: Schema.NullOr(Schema.String),
      updated_at: Schema.NullOr(Schema.String),
      updated_by_actor: Schema.NullOr(Schema.Struct({ login: Schema.String })),
    }),
  ),
);
const artifactSchema = Schema.fromJsonString(
  Schema.Struct({ type: Schema.String, body: Schema.String }),
);
const ATTACHMENTS = 'https://github.com/user-attachments/assets/';

const unavailable = (error: {
  readonly reason: GitHubReadError['reason'] | 'not-found';
}) =>
  new GitHubReadError({
    reason: error.reason === 'not-found' ? 'no-access' : error.reason,
  });
const unreadable = () => new GitHubReadError({ reason: 'invalid-response' });

function artifactKind(type: string) {
  if (type === 'generic') return 'markdown' as const;
  return type === 'embedded_html' ? ('html' as const) : ('other' as const);
}

export const ghArtifactReaderLayer = (limits: Limits['git']) =>
  Layer.effect(
    GitHubArtifactReader,
    Effect.gen(function* () {
      const provide = yield* captureGitPlatform();
      return GitHubArtifactReader.of({
        list: Effect.fn('GitHubArtifactReader.list')(function* (input) {
          const json = yield* listGitHubArtifacts(input, limits).pipe(
            provide,
            Effect.mapError(unavailable),
          );
          const rows = yield* Schema.decodeEffect(listSchema)(json).pipe(
            Effect.mapError(unreadable),
          );
          return rows.map((row) => ({
            number: row.number,
            name: row.name,
            kind: artifactKind(row.type),
            author: row.updated_by_actor?.login,
            updatedAt: row.updated_at ?? undefined,
            headSha: row.commit_oid ?? undefined,
          }));
        }),
        read: Effect.fn('GitHubArtifactReader.read')(function* (input) {
          const read = yield* readGitHubArtifact(input, limits).pipe(
            provide,
            Effect.mapError(unavailable),
          );
          if (read.kind !== 'artifact') return read;
          const { type, body } = yield* Schema.decodeEffect(artifactSchema)(
            read.text,
          ).pipe(Effect.mapError(unreadable));
          const html =
            artifactKind(type) === 'markdown' && body.includes(ATTACHMENTS)
              ? yield* renderGitHubMarkdown(
                  { ...input, text: body },
                  limits,
                ).pipe(
                  provide,
                  Effect.catch(() => Effect.succeed(undefined)),
                )
              : undefined;
          return { kind: 'artifact', body, html };
        }),
      });
    }),
  );

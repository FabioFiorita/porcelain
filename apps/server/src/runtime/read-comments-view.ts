import type { ChangeStatusReader } from '@porcelain/changes/ports';
import { type Context, Effect } from 'effect';
import type { ReadTextFileService } from '@porcelain/files/services';
import type {
  ListCommentedPathsService,
  ListDraftCommentsService,
} from '@porcelain/reviews/services';
import { draftCommentsMarkdown } from '@porcelain/reviews/rules';

const COMMENTS_COMMAND = 'porcelain comments';

export const readCommentedText = Effect.fn('Comments.readText')(function* (
  texts: Context.Service.Shape<typeof ReadTextFileService>,
  worktreeId: string,
  path: string,
) {
  const read = yield* texts.execute({ worktreeId, path }).pipe(Effect.option);
  return read._tag === 'Some' ? read.value.text : undefined;
});

export const readCommentsView = Effect.fn('Comments.readView')(function* (
  capabilities: {
    readonly status: ChangeStatusReader;
    readonly texts: Context.Service.Shape<typeof ReadTextFileService>;
    readonly paths: Context.Service.Shape<typeof ListCommentedPathsService>;
    readonly list: Context.Service.Shape<typeof ListDraftCommentsService>;
  },
  worktreeId: string,
) {
  const status = yield* capabilities.status.readStatus({ worktreeId });
  const branch = status.branch?.name ?? '';
  const headOid = status.headOid ?? '';
  const texts = new Map<string, string | undefined>();
  for (const path of yield* capabilities.paths.execute({
    worktreeId,
    branch,
  }))
    texts.set(
      path,
      yield* readCommentedText(capabilities.texts, worktreeId, path),
    );
  const comments = yield* capabilities.list.execute({
    worktreeId,
    branch,
    texts,
  });
  return {
    branch,
    headOid,
    comments,
    markdown: draftCommentsMarkdown({
      branch: branch || 'detached HEAD',
      headOid,
      comments,
      command: COMMENTS_COMMAND,
    }),
  };
});

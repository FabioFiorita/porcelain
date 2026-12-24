import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Effect, Schema, type FileSystem } from 'effect';

const settingsSchema = Schema.fromJsonString(
  Schema.Struct({
    permissions: Schema.Struct({ deny: Schema.Array(Schema.String) }),
  }),
);
const linkedWorktree = /^gitdir: (.+\/\.git)\/worktrees\//;

const absoluteRules = (rule: string, roots: readonly string[]) => {
  if (rule.includes('(~/'))
    return [rule.replace('(~/', () => `(/${homedir()}/`)];
  return /\(\/(?!\/)/.test(rule)
    ? roots.map((root) => rule.replace('(/', () => `(/${root}/`))
    : [rule];
};

export const claudeDenyRules = Effect.fn('Agents.claudeDenyRules')(function* (
  fs: FileSystem.FileSystem,
  folders: { readonly config: string; readonly worktree: string },
) {
  const { config, worktree } = folders;
  const gitDirectory = linkedWorktree.exec(
    yield* fs
      .readFileString(join(worktree, '.git'))
      .pipe(Effect.orElseSucceed(() => '')),
  )?.[1];
  const mainCheckout =
    gitDirectory === undefined
      ? worktree
      : dirname(resolve(worktree, gitDirectory));
  const sources = [
    { path: join(config, 'settings.json'), roots: [config, worktree] },
    { path: join(worktree, '.claude/settings.json'), roots: [worktree] },
    { path: join(worktree, '.claude/settings.local.json'), roots: [worktree] },
    {
      path: join(mainCheckout, '.claude/settings.local.json'),
      roots: [worktree],
    },
  ];
  const rules = yield* Effect.forEach(sources, ({ path, roots }) =>
    fs.readFileString(path).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(settingsSchema)),
      Effect.map(({ permissions }) =>
        permissions.deny.flatMap((rule) => absoluteRules(rule, roots)),
      ),
      Effect.orElseSucceed(() => []),
    ),
  );
  return [...new Set(rules.flat())];
});

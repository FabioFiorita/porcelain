import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Schema } from 'effect';
import { Refusal } from '../../verify-core/cli.ts';
import { surfaces } from './case.ts';

const issueSchema = Schema.Struct({
  number: Schema.Finite,
  title: Schema.String,
  body: Schema.NullOr(Schema.String),
  state: Schema.String,
  html_url: Schema.String,
  created_at: Schema.String,
  pull_request: Schema.optional(Schema.Unknown),
  labels: Schema.Array(Schema.Struct({ name: Schema.String })),
});
const commentSchema = Schema.Struct({
  body: Schema.NullOr(Schema.String),
  user: Schema.NullOr(Schema.Struct({ login: Schema.String })),
  created_at: Schema.String,
});
const timelineSchema = Schema.Struct({
  event: Schema.optional(Schema.String),
  source: Schema.optional(
    Schema.Struct({
      issue: Schema.optional(
        Schema.Struct({
          number: Schema.Finite,
          title: Schema.String,
          state: Schema.String,
          html_url: Schema.String,
          pull_request: Schema.optional(
            Schema.Struct({
              merged_at: Schema.optional(Schema.NullOr(Schema.String)),
            }),
          ),
        }),
      ),
    }),
  ),
});
const searchSchema = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      number: Schema.Finite,
      title: Schema.String,
      state: Schema.String,
      html_url: Schema.String,
    }),
  ),
});

function api(args: readonly string[]): unknown {
  let output: string;
  try {
    output = execFileSync('gh', ['api', ...args], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 ** 2,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw new Refusal(
      `gh api ${args.join(' ')} failed: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}. Sign in with gh auth login`,
    );
  }
  return JSON.parse(output);
}

type Linked = {
  number: number;
  title: string;
  state: 'open' | 'merged' | 'closed';
  url: string;
};
export type Context = {
  issue: typeof issueSchema.Type;
  comments: readonly (typeof commentSchema.Type)[];
  linked: readonly Linked[];
  similar: readonly (typeof searchSchema.Type)['items'][number][];
  maps: readonly { map: string; score: number }[];
};

const stopWords = new Set(
  'about after again before being could every first from have into still that their there these they this through when where which while with would should without'.split(
    ' ',
  ),
);

function keywords(text: string): string[] {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
    if (stopWords.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word);
}

function rankMaps(
  root: string,
  text: string,
  limit = 6,
): { map: string; score: number }[] {
  const words = keywords(text).slice(0, 30);
  const maps = surfaces.flatMap((surface) => {
    const folder = join('.agents/skills', `${surface}-verify`, 'features');
    let names: string[];
    try {
      names = readdirSync(join(root, folder)).filter(
        (name) => name.endsWith('.md') && name !== 'README.md',
      );
    } catch {
      return [];
    }
    return names.map((name) => {
      const map = join(folder, name);
      const front = /^---\n([\s\S]*?)\n---/.exec(
        readFileSync(join(root, map), 'utf8'),
      )?.[1];
      const content = `${name.replaceAll(/[.-]/g, ' ')} ${front ?? ''}`;
      return { map, words: new Set(keywords(content)) };
    });
  });
  const spread = (word: string) =>
    maps.filter((entry) => entry.words.has(word)).length;
  const weight = new Map(
    words.map((word) => [
      word,
      Math.log((maps.length + 1) / (spread(word) + 1)),
    ]),
  );
  return maps
    .map(({ map, words: found }) => ({
      map,
      score:
        Math.round(
          words.reduce(
            (total, word) =>
              total + (found.has(word) ? (weight.get(word) ?? 0) : 0),
            0,
          ) * 10,
        ) / 10,
    }))
    .filter((entry) => entry.score > 0)
    .toSorted((a, b) => b.score - a.score || a.map.localeCompare(b.map))
    .slice(0, limit);
}

function linkedState(
  pull: NonNullable<
    NonNullable<(typeof timelineSchema.Type)['source']>['issue']
  >,
): Linked['state'] {
  if (pull.state === 'open') return 'open';
  return pull.pull_request?.merged_at ? 'merged' : 'closed';
}

export function readContext(
  root: string,
  repository: string,
  number: number,
): Context {
  const issue = Schema.decodeUnknownSync(issueSchema)(
    api([`repos/${repository}/issues/${number}`]),
  );
  if (issue.pull_request !== undefined)
    throw new Refusal(`#${number} is a pull request, not an issue`);
  const comments = Schema.decodeUnknownSync(Schema.Array(commentSchema))(
    api([`repos/${repository}/issues/${number}/comments?per_page=100`]),
  );
  const timeline = Schema.decodeUnknownSync(Schema.Array(timelineSchema))(
    api([`repos/${repository}/issues/${number}/timeline?per_page=100`]),
  );
  const linked = timeline.flatMap((entry) => {
    const source = entry.source?.issue;
    if (
      entry.event !== 'cross-referenced' ||
      source?.pull_request === undefined
    )
      return [];
    return [
      {
        number: source.number,
        title: source.title,
        state: linkedState(source),
        url: source.html_url,
      },
    ];
  });
  const query = [
    `repo:${repository}`,
    'is:issue',
    ...keywords(issue.title).slice(0, 3),
  ].join(' ');
  const similar = Schema.decodeUnknownSync(searchSchema)(
    api(['-X', 'GET', 'search/issues', '-f', `q=${query}`, '-f', 'per_page=6']),
  ).items.filter((item) => item.number !== number);
  const maps = rankMaps(root, `${issue.title}\n${issue.body ?? ''}`);
  return { issue, comments, linked, similar, maps };
}

export function contextMarkdown(context: Context): string {
  const { issue } = context;
  const list = <T>(items: readonly T[], line: (item: T) => string) =>
    items.length === 0
      ? '- none\n'
      : items.map((item) => `- ${line(item)}\n`).join('');
  return [
    `# #${issue.number} ${issue.title}\n\n${issue.html_url} · ${issue.state} · opened ${issue.created_at} · labels: ${issue.labels.map((label) => label.name).join(', ') || 'none'}\n\n`,
    `## Report\n\n${issue.body ?? '(empty)'}\n\n`,
    `## Comments\n\n${list(context.comments, (comment) => `${comment.user?.login ?? 'unknown'} at ${comment.created_at}: ${(comment.body ?? '').replaceAll('\n', ' ')}`)}\n`,
    `## Pull requests that reference it\n\n${list(context.linked, (pull) => `#${pull.number} ${pull.state}: ${pull.title} ${pull.url}`)}\n`,
    `## Similar issues\n\n${list(context.similar, (item) => `#${item.number} ${item.state}: ${item.title} ${item.html_url}`)}\n`,
    `## Feature maps by keyword overlap\n\n${list(context.maps, (entry) => `${entry.map} (${entry.score})`)}`,
  ].join('');
}

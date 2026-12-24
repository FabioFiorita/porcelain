import { execFileSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  existsSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { Locator } from '@playwright/test';
import { ServerHandle, Recorder } from '@porcelain/server/kit/isolated-server';
import { record, text } from '@porcelain/server/kit/session';

export function reviewSourcePosition(source: Locator) {
  return source.evaluate((link) => {
    const pane = link.closest('article')?.parentElement;
    if (!pane) throw new Error('Missing conversation viewport');
    return {
      offset: link.getBoundingClientRect().y - pane.getBoundingClientRect().y,
      room: Math.min(
        pane.scrollTop,
        pane.scrollHeight - pane.clientHeight - pane.scrollTop,
      ),
    };
  });
}

export async function archiveFixture(
  main: string,
  options: {
    codeComment?: boolean;
    codeCommentBody?: string;
    description?: string;
    branch?: string;
    commentRepository?: string;
    open?: boolean;
    onMain?: boolean;
    artifact?: { name: string; html: string };
  } = {},
) {
  const branch = options.branch ?? 'archive-fixture';
  const home = dirname(main);
  const tree = join(home, 'archive-fixture');
  const remote = join(home, 'archive-remote.git');
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', main, ...args], { encoding: 'utf8' }).trim();
  execFileSync('git', ['init', '-q', '--bare', remote]);
  const repository = options.commentRepository ?? 'FabioFiorita/porcelain';
  git('remote', 'add', 'origin', `git@github.com:${repository}.git`);
  git('remote', 'set-url', '--push', 'origin', remote);
  git('remote', 'add', 'fixture', remote);
  git('add', '--all');
  git('commit', '--allow-empty', '-qm', 'Prepare archive base');
  git('branch', 'archive-base');
  git('worktree', 'add', '-qb', branch, tree);
  writeFileSync(join(tree, 'archive.txt'), 'A completed change.\n');
  writeFileSync(join(tree, 'archive-notes.txt'), 'Archive fixture notes.\n');
  execFileSync('git', ['-C', tree, 'add', '--all']);
  execFileSync('git', [
    '-C',
    tree,
    'commit',
    '-qm',
    'Complete archive fixture',
  ]);
  execFileSync('git', ['-C', tree, 'push', '-qu', 'fixture', branch]);
  writeFileSync(join(main, '.git/info/exclude'), 'node_modules/\n.env\n');
  writeFileSync(join(tree, '.env'), 'LOCAL_ONLY=archive-fixture\n');
  mkdirSync(join(tree, 'node_modules'));
  writeFileSync(join(tree, 'node_modules/ignored.js'), 'Ignored dependency');
  const head = git('rev-parse', branch);
  if (options.onMain) {
    git('worktree', 'remove', '--force', tree);
    git('checkout', '-q', branch);
  }
  const pr = {
    number: 423,
    title: 'Completed archive fixture',
    url: 'https://github.com/FabioFiorita/porcelain/pull/423',
    state: options.open ? 'OPEN' : 'MERGED',
    isDraft: false,
    author: { login: 'fixture' },
    headRefName: branch,
    updatedAt: new Date(git('show', '-s', '--format=%cI', head)).toISOString(),
    commits: { nodes: [] },
    body: options.description ?? 'Finished',
    baseRefName: 'main',
    headRefOid: head,
    headRepository: { url: remote },
    mergeable: 'UNKNOWN',
    labels: { nodes: [], pageInfo: { hasNextPage: false } },
    comments: { nodes: [], pageInfo: { hasNextPage: false } },
    reviews: {
      nodes: options.codeComment
        ? [
            {
              id: 'fixture-review',
              author: { login: 'fixture-reviewer' },
              submittedAt: '2026-10-21T03:00:00Z',
              body: 'Read the source file',
              url: 'https://github.com/FabioFiorita/porcelain/pull/423#pullrequestreview-1',
              state: 'COMMENTED',
              comments: {
                nodes: [
                  {
                    id: 'fixture-code-comment',
                    author: { login: 'fixture-reviewer' },
                    createdAt: '2026-10-21T03:00:00Z',
                    body:
                      options.codeCommentBody ??
                      'Keep the file scoped to this computer',
                    url: 'https://github.com/FabioFiorita/porcelain/pull/423#discussion_r1',
                    path: 'archive.txt',
                    line: 1,
                    originalLine: 1,
                    diffHunk: '@@ -0,0 +1 @@\n+A completed change.',
                  },
                ],
                pageInfo: { hasNextPage: false },
              },
            },
          ]
        : [],
      pageInfo: { hasNextPage: false },
    },
  };
  const manifestPath = join(home, 'manifest.json');
  const manifest = record(JSON.parse(readFileSync(manifestPath, 'utf8')));
  const commentsFile = join(home, 'github-discussion-comments.json');
  writeFileSync(commentsFile, '[]');
  const githubCommand = `#!${process.execPath}
import fs from 'node:fs';
const args = process.argv.slice(2);
const endpoint = args.find(arg => arg.startsWith('repos/'));
const repo = ${JSON.stringify(`repos/${repository}`)};
const commentsFile = ${JSON.stringify(commentsFile)};
const posted = JSON.parse(fs.readFileSync(commentsFile, 'utf8'));
const pullRequest = ${JSON.stringify(pr)};
pullRequest.comments.nodes = posted.map(({ body }, index) => ({
  id: String(index), body, author: pullRequest.author, createdAt: pullRequest.updatedAt,
  url: pullRequest.url + '#issuecomment-' + (index + 1),
}));
if (args[0] === 'auth' && args[1] === 'status') console.log('["fixture"]');
else if (args[0] === 'auth') console.log('fixture-credential');
else if (endpoint === repo) console.log('{}');
else if (endpoint?.startsWith(repo + '/pulls/423/artifacts/1')) console.log(JSON.stringify({ type: 'embedded_html', body: ${JSON.stringify(options.artifact?.html ?? '')} }));
else if (endpoint?.startsWith(repo + '/pulls/423/artifacts')) console.log(${JSON.stringify(
    JSON.stringify(
      options.artifact
        ? [
            {
              number: 1,
              name: options.artifact.name,
              type: 'embedded_html',
              commit_oid: 'b'.repeat(40),
              updated_at: '2026-12-23T10:00:00Z',
              updated_by_actor: { login: 'fixture-reviewer' },
            },
          ]
        : [],
    ),
  )});
else if (${options.commentRepository !== undefined} && endpoint === repo + '/issues/423/comments' && args.includes('POST')) {
  const { body } = JSON.parse(fs.readFileSync(0, 'utf8'));
  fs.writeFileSync(commentsFile, JSON.stringify([...posted, { endpoint, body }]));
  console.error('gh: unexpected EOF');
  process.exitCode = 1;
}
else console.log(JSON.stringify({data:{repository:args.some(arg=>arg.includes('PullRequestList'))?{open:{nodes:[],pageInfo:{hasNextPage:false}},recent:{nodes:[pullRequest],pageInfo:{hasNextPage:false}}}:{pullRequest}}}));
`;
  const githubPath = join(text(manifest.bin), 'gh');
  const setGitHubFailure = (
    reason: 'rate-limited' | 'not-found' | undefined,
  ) => {
    const replacement = `${githubPath}.next`;
    writeFileSync(
      replacement,
      reason !== undefined
        ? githubCommand.replace(
            'else console.log',
            `else { console.error(${JSON.stringify(reason === 'not-found' ? 'GraphQL: Could not resolve to a PullRequest with the number of 423.' : 'HTTP 403 API rate limit exceeded')}); process.exitCode = 1; }\nif (false) console.log`,
          )
        : githubCommand,
      { mode: 0o755 },
    );
    renameSync(replacement, githubPath);
  };
  setGitHubFailure(undefined);
  const server = await ServerHandle.attach(manifestPath);
  const session = server.session(new Recorder(), {
    projectId: '',
    worktreeId: '',
  });
  await session.read({
    method: 'PATCH',
    path: '/api/review-git-settings',
    body: {
      kind: 'initialize',
      settings: {
        pullStrategy: 'merge',
        collapseSpecs: false,
        archiveDeleteWorktree: true,
        archiveDeleteLocalBranch: true,
        archiveDeleteRemoteBranch: true,
      },
    },
  });
  return {
    githubComments: (): unknown =>
      JSON.parse(readFileSync(commentsFile, 'utf8')),
    relocateBranch: (destination: 'another-checkout' | 'not-checked-out') => {
      execFileSync('git', ['-C', tree, 'switch', '-c', 'former-pr-checkout']);
      writeFileSync(join(tree, 'archive.txt'), 'Different branch content.\n');
      execFileSync('git', ['-C', tree, 'add', 'archive.txt']);
      execFileSync('git', [
        '-C',
        tree,
        'commit',
        '-qm',
        'Change the former checkout',
      ]);
      if (destination === 'not-checked-out') return tree;
      const current = join(home, 'current-pr-checkout');
      git('worktree', 'add', current, branch);
      return current;
    },
    setGitHubFailure,
    lock: () => git('worktree', 'lock', tree),
    unlock: () => git('worktree', 'unlock', tree),
    dirty: () => writeFileSync(join(tree, 'unsaved.txt'), 'Unsaved work'),
    exists: () => existsSync(tree),
    ignoredFile: () => readFileSync(join(tree, '.env'), 'utf8'),
    remoteBranch: () =>
      execFileSync(
        'git',
        ['-C', remote, 'show-ref', '--verify', `refs/heads/${branch}`],
        { encoding: 'utf8' },
      ),
    tree,
    remote,
    main,
  };
}

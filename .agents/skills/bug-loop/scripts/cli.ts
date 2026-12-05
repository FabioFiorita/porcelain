import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Refusal, runCli, Usage } from '../../verify-core/cli.ts';
import { registryHome, repositoryRoot } from '../../verify-core/registry.ts';
import {
  type Case,
  CaseStore,
  canReproduce,
  canVerifyAfter,
  next,
  proved,
  reproduce,
  stop,
  surfaces,
  triage,
  verdicts,
  verifyAfter,
} from './case.ts';
import { intake } from './evidence.ts';
import { changedSince, clean, head, prove, splitChanges } from './git.ts';
import { contextMarkdown, readContext } from './github.ts';
import { attachments, pullRequestBody } from './report.ts';

const usage = `Usage: .agents/skills/bug-loop/scripts/cli <command> <issue> [options]
  open <issue> [--repo owner/name]
                 start a case on the clean base; write the triage context (report,
                 comments, linked pull requests, similar issues, candidate maps)
  triage <issue> --verdict <${verdicts.join('|')}> --reason <text>
                 [--surface <${surfaces.join('|')}> --map <feature map> --expected <text> --broken <text>]
                 any verdict but bug stops the line
  repro <issue> --evidence <file>... --observed <text>
                 record one attempt on the unmodified base; two attempts move to fix
  prove <issue> --test <file>... [--command <shell command>] | --untestable <reason>
                 run the tests without the fix (must fail) and with it (must pass)
  after <issue> --evidence <file>... --observed <text>
                 record one attempt on the fix; two attempts make the case ready
  report <issue> write the draft pull request body and list the files to attach
  stop <issue> --reason <text>
                 stop the line at the current stage
  status [<issue>]
                 show one case or every case, with the next step
`;

const store = new CaseStore(join(registryHome('bug-loop'), 'cases'));
const now = () => new Date().toISOString();

function issueNumber(value: string | undefined): number {
  if (value === undefined || !/^[1-9]\d*$/.test(value)) throw new Usage(usage);
  return Number(value);
}

function originRepository(): string {
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  }).trim();
  const match = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url);
  if (match?.[1] === undefined)
    throw new Refusal(
      `origin ${url} is not a GitHub repository; pass --repo owner/name`,
    );
  return match[1];
}

function describe(record: Case): string {
  const lines = [
    `#${record.issue} ${record.title}`,
    `stage ${record.stage}${record.stopped ? ` (stopped at ${record.stopped.stage}: ${record.stopped.reason})` : ''}`,
    `base ${record.base.slice(0, 12)}`,
  ];
  if (record.triage?.verdict === 'bug')
    lines.push(`surface ${record.triage.surface}, map ${record.triage.map}`);
  lines.push(
    `repro attempts ${record.before.length}, after attempts ${record.after.length}`,
  );
  lines.push(`case ${store.folder(record.issue)}`);
  lines.push(`next: ${next(record)}`);
  return `${lines.join('\n')}\n`;
}

function saved(record: Case): string {
  store.save(record);
  return describe(record);
}

function string(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === 'string')
    : [];
}

async function main(args: readonly string[]): Promise<string> {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      repo: { type: 'string' },
      verdict: { type: 'string' },
      reason: { type: 'string' },
      surface: { type: 'string' },
      map: { type: 'string' },
      expected: { type: 'string' },
      broken: { type: 'string' },
      evidence: { type: 'string', multiple: true },
      observed: { type: 'string' },
      test: { type: 'string', multiple: true },
      command: { type: 'string' },
      untestable: { type: 'string' },
    },
  });
  const [command, issue] = positionals;
  switch (command) {
    case 'open': {
      const number = issueNumber(issue);
      if (store.has(number)) {
        const existing = store.load(number);
        if (existing.stage !== 'stopped' && existing.stage !== 'ready')
          throw new Refusal(
            `a case for #${number} is open\n${describe(existing)}`,
          );
      }
      if (!clean(repositoryRoot))
        throw new Refusal(
          'the checkout has uncommitted changes; open a case on a clean checkout of the commit the report is about',
        );
      const repository = string(values.repo) ?? originRepository();
      const context = readContext(repositoryRoot, repository, number);
      if (context.issue.state !== 'open')
        throw new Refusal(
          `#${number} is ${context.issue.state}; the loop runs on open issues`,
        );
      const record: Case = {
        issue: number,
        repository,
        title: context.issue.title,
        url: context.issue.html_url,
        base: head(repositoryRoot),
        opened: now(),
        stage: 'triage',
        before: [],
        after: [],
      };
      mkdirSync(store.folder(number), { recursive: true, mode: 0o700 });
      const contextFile = join(store.folder(number), 'context.md');
      writeFileSync(contextFile, contextMarkdown(context), { mode: 0o600 });
      const open = context.linked.filter((pull) => pull.state !== 'closed');
      const warning =
        open.length > 0
          ? `pull requests already reference this issue: ${open.map((pull) => `#${pull.number} (${pull.state})`).join(', ')}. If one fixes it, triage as existing-fix and verify that pull request instead of writing a second fix\n`
          : '';
      return `${saved(record)}context ${contextFile}\n${warning}`;
    }
    case 'triage': {
      const record = store.load(issueNumber(issue));
      const verdict = verdicts.find((item) => item === values.verdict);
      if (verdict === undefined) throw new Usage(usage);
      const surface = surfaces.find((item) => item === values.surface);
      if (values.surface !== undefined && surface === undefined)
        throw new Usage(usage);
      return saved(
        triage(
          record,
          {
            verdict,
            reason: string(values.reason) ?? '',
            surface,
            map: string(values.map),
            expected: string(values.expected),
            broken: string(values.broken),
          },
          (map) =>
            surface !== undefined &&
            map.startsWith(`.agents/skills/${surface}-verify/features/`) &&
            existsSync(join(repositoryRoot, map)),
          now(),
        ),
      );
    }
    case 'repro':
    case 'after': {
      const record = store.load(issueNumber(issue));
      const label = command === 'repro' ? 'before' : 'after';
      const attempt =
        (command === 'repro' ? record.before : record.after).length + 1;
      const checkout = {
        head: head(repositoryRoot),
        clean: clean(repositoryRoot),
        changed: changedSince(repositoryRoot, record.base).length > 0,
      };
      if (command === 'repro') canReproduce(record, checkout);
      else canVerifyAfter(record, checkout);
      const evidence = intake(
        strings(values.evidence),
        store.folder(record.issue),
        `${label}-${attempt}`,
      );
      const observed = string(values.observed) ?? '';
      const updated =
        command === 'repro'
          ? reproduce(record, checkout, evidence, observed, now())
          : verifyAfter(record, checkout, evidence, observed, now());
      return saved(updated);
    }
    case 'prove': {
      const record = store.load(issueNumber(issue));
      const untestable = string(values.untestable);
      if (untestable !== undefined) {
        if (untestable.trim() === '') throw new Usage(usage);
        const split = {
          tests: [],
          fixFiles: changedSince(repositoryRoot, record.base),
        };
        return saved(proved(record, { command: '', ...split, untestable }));
      }
      const tests = strings(values.test);
      if (tests.length === 0) throw new Usage(usage);
      splitChanges(changedSince(repositoryRoot, record.base), tests);
      const proof = prove(
        repositoryRoot,
        record.base,
        tests,
        string(values.command) ?? `pnpm test ${tests.join(' ')}`,
      );
      const updated = proved(record, proof);
      store.save(updated);
      const runs = `without the fix: exit ${proof.red?.exit}\nwith the fix: exit ${proof.green?.exit}\n`;
      if (updated.stage === 'after') return `${runs}${describe(updated)}`;
      process.exitCode = 1;
      const problem =
        proof.red?.exit === 0
          ? 'the tests pass without the fix, so they do not catch the bug; make them fail on the base'
          : 'the tests fail with the fix; read the output below';
      return `${runs}${problem}\n\n${proof.red?.exit === 0 ? proof.red.output : proof.green?.output}\n`;
    }
    case 'report': {
      const record = store.load(issueNumber(issue));
      if (record.stage !== 'ready')
        throw new Refusal(`report needs the ready stage\n${describe(record)}`);
      const folder = join(store.folder(record.issue), 'pull-request');
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const files = attachments(record);
      for (const file of files)
        copyFileSync(
          join(store.folder(record.issue), file),
          join(folder, file),
        );
      writeFileSync(join(folder, 'body.md'), pullRequestBody(record), {
        mode: 0o600,
      });
      return `body ${join(folder, 'body.md')}\nrun from ${folder}: gh pr create --draft --body-file body.md ${files.map((file) => `--attach ${file}`).join(' ')}\nfill the body's placeholders before opening it\n`;
    }
    case 'stop': {
      const record = store.load(issueNumber(issue));
      return saved(stop(record, string(values.reason) ?? '', now()));
    }
    case 'status': {
      if (issue !== undefined) return describe(store.load(issueNumber(issue)));
      const numbers = existsSync(store.root)
        ? readdirSync(store.root)
            .filter((name) => /^\d+$/.test(name))
            .map(Number)
        : [];
      const cases = numbers
        .filter((number) => store.has(number))
        .map((number) => store.load(number));
      return cases.length === 0 ? 'no cases\n' : cases.map(describe).join('\n');
    }
    default:
      throw new Usage(usage);
  }
}

await runCli(main);

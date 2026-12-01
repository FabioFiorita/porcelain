import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { Schema } from 'effect';
import {
  approvalHolds,
  assess,
  labels,
  nextStep,
  reviewComment,
  reviewCommentMarker,
  savedState,
  withState,
  type PullRequest,
  type ReviewState,
} from './review-verdict.ts';
import {
  changeLabels,
  checkPassed,
  findComment,
  gh,
  labeledOnHead,
  pages,
  pullRequestCiRuns,
  required,
  requiredCiJobPassed,
  resolveWorkflowPullRequest,
  setStatus,
  upsertComment,
} from './github.ts';

const mergeRetryDelaysMs = [1000, 2000, 4000, 8000];
const mergeBlockedMessage = 'the base branch policy prohibits the merge';

const PullRequestView = Schema.Struct({
  number: Schema.Int,
  title: Schema.String,
  body: Schema.String,
  state: Schema.String,
  isDraft: Schema.Boolean,
  baseRefName: Schema.String,
  baseRefOid: Schema.String,
  headRefOid: Schema.String,
  headRefName: Schema.String,
  headRepository: Schema.NullOr(
    Schema.Struct({ nameWithOwner: Schema.String }),
  ),
  changedFiles: Schema.Int,
  author: Schema.NullOr(Schema.Struct({ login: Schema.String })),
  isCrossRepository: Schema.Boolean,
  labels: Schema.Array(Schema.Struct({ name: Schema.String })),
});
type PullRequestView = typeof PullRequestView.Type;

const ChangedFile = Schema.Struct({
  filename: Schema.String,
  patch: Schema.optional(Schema.String),
  previous_filename: Schema.optional(Schema.String),
});

function pullRequestNumber(
  repository: string,
  headSha: string | undefined,
): number | undefined {
  const given = process.env.PR_NUMBER?.trim();
  if (given) return Number(given);
  return resolveWorkflowPullRequest(
    repository,
    {
      sha: headSha ?? '',
      owner: process.env.HEAD_OWNER?.trim() ?? '',
      branch: process.env.HEAD_BRANCH?.trim() ?? '',
    },
    true,
  )?.number;
}

function readView(repository: string, number: number): PullRequestView {
  return Schema.decodeUnknownSync(Schema.fromJsonString(PullRequestView))(
    gh([
      'pr',
      'view',
      String(number),
      '--repo',
      repository,
      '--json',
      'number,title,body,state,isDraft,baseRefName,baseRefOid,headRefOid,headRefName,headRepository,changedFiles,author,isCrossRepository,labels',
    ]),
  );
}

function merge(repository: string, view: PullRequestView): string | undefined {
  try {
    gh(
      [
        'pr',
        'merge',
        String(view.number),
        '--repo',
        repository,
        view.baseRefName === 'release' ? '--merge' : '--squash',
        '--match-head-commit',
        view.headRefOid,
      ],
      undefined,
      required('MERGE_TOKEN'),
    );
    return undefined;
  } catch (error) {
    const stderr =
      error instanceof Error && 'stderr' in error ? String(error.stderr) : '';
    const lines = stderr.trim().split('\n');
    return (
      lines.find((line) => line.endsWith(`${mergeBlockedMessage}.`)) ||
      lines.at(-1) ||
      (error instanceof Error ? error.message : String(error))
    );
  }
}

function writeSummary(number: number, line: string): void {
  const summary = `### #${number}: ${line}`;
  console.log(summary);
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${summary}\n`);
}

const repository = required('GITHUB_REPOSITORY');
const headSha = process.env.HEAD_SHA?.trim() || undefined;
const number = pullRequestNumber(repository, headSha);
if (number === undefined) {
  console.log(
    `No open pull request has ${headSha ?? 'this commit'} as its head`,
  );
  process.exit(0);
}
const view = readView(repository, number);
const promotion = view.baseRefName === 'release';
const validTarget =
  view.baseRefName === 'main' ||
  (promotion && view.headRefName === 'main' && !view.isCrossRepository);
const ciCheck = promotion ? 'release checks' : 'checks';
const statusContext = promotion ? 'Release verdict' : 'Agent verdict';
const existing = findComment(repository, number, reviewCommentMarker);
const saved = savedState(existing?.body);
const approvedNow =
  process.env.TRIGGER_ACTION === 'labeled' &&
  process.env.TRIGGER_LABEL === labels.approved &&
  headSha !== undefined &&
  view.headRefOid === headSha;
if (approvedNow && view.state === 'OPEN')
  upsertComment(
    repository,
    number,
    reviewCommentMarker,
    withState(existing?.body, { approvedHead: headSha }),
  );
const owner =
  !view.isCrossRepository &&
  view.author?.login.toLowerCase() === repository.split('/')[0]?.toLowerCase();
const skip =
  view.state !== 'OPEN'
    ? 'it is not open'
    : !validTarget
      ? 'only feature PRs into main or main into release land here'
      : view.isDraft
        ? 'it is a draft'
        : !promotion && headSha && view.headRefOid !== headSha
          ? 'a newer commit will be judged when its CI passes'
          : undefined;
if (skip) {
  console.log(`Skipping #${number}: ${skip}`);
  process.exit(0);
}

const runUrl = `${required('GITHUB_SERVER_URL')}/${repository}/actions/runs/${required('GITHUB_RUN_ID')}`;
const report = (
  state: 'pending' | 'success' | 'failure' | 'error',
  description: string,
) => {
  console.log(description);
  setStatus(repository, view.headRefOid, {
    state,
    context: statusContext,
    description,
    url: runUrl,
  });
};
const reportCiBlock = (candidate: PullRequestView) => {
  const stop = (state: 'pending' | 'failure', description: string) => {
    report(state, description);
    return description;
  };
  if (candidate.headRepository === null)
    return stop('failure', 'The head repository is unavailable');

  const { active, latest } = pullRequestCiRuns(repository, {
    number,
    sha: candidate.headRefOid,
    branch: candidate.headRefName,
    headRepository: candidate.headRepository.nameWithOwner,
  });
  if (active) return stop('pending', 'Waiting for CI');
  if (!latest)
    return checkPassed(repository, candidate.headRefOid, ciCheck)
      ? undefined
      : 'CI has not passed on its head yet';
  if (requiredCiJobPassed(repository, latest, ciCheck)) return;
  if (latest.conclusion === 'cancelled')
    return stop('failure', 'CI was cancelled');
  if (latest.conclusion === 'failure') return stop('failure', 'CI failed');
  return stop('failure', `The required CI job ${ciCheck} did not pass`);
};
const initialCiBlock = reportCiBlock(view);
if (initialCiBlock) {
  writeSummary(number, initialCiBlock);
  process.exit(0);
}
let failed = false;
let summarized = false;
const fail = (reason: string) => {
  if (failed) return;
  failed = true;
  try {
    report('error', `The agent loop stopped: ${reason}`);
  } catch {
    console.log('Could not report the failure on the commit');
  }
};
process.once('exit', (code) => {
  if (code === 0 || summarized) return;
  fail(`exit code ${code}`);
  writeSummary(number, `stopped with exit code ${code}`);
});
report('pending', 'Checking landing rules for this commit');

let outcome = 'stopped before a verdict';
try {
  const changed = pages(
    Schema.Array(ChangedFile),
    `repos/${repository}/pulls/${number}/files`,
  ).flat();
  if (changed.length !== view.changedFiles)
    throw new Error(
      'The changed-file list is incomplete; check this head again before merging',
    );
  const approvedHead = approvedNow
    ? headSha
    : saved?.approvedHead === view.headRefOid
      ? saved.approvedHead
      : view.labels.some((label) => label.name === labels.approved) &&
          labeledOnHead(repository, number, labels.approved, view.headRefOid)
        ? view.headRefOid
        : undefined;
  const state: ReviewState = approvedHead ? { approvedHead } : {};
  const pullRequest: PullRequest = {
    repository,
    headSha: view.headRefOid,
    body: view.body,
    files: changed,
  };
  const judge = (body: string, now: ReadonlySet<string>) => {
    const assessment = assess(
      promotion
        ? { ...pullRequest, body: '', files: [] }
        : { ...pullRequest, body },
      now,
      { approved: approvalHolds(now, view.headRefOid, approvedHead), owner },
    );
    return {
      assessment,
      step: nextStep(assessment, now),
    };
  };
  const sameTarget = (latest: PullRequestView) =>
    latest.headRefOid === view.headRefOid &&
    latest.baseRefName === view.baseRefName;
  const unchanged = (latest: PullRequestView) =>
    sameTarget(latest) &&
    (!promotion || latest.baseRefOid === view.baseRefOid) &&
    latest.state === 'OPEN' &&
    !latest.isDraft;
  const land = async (initialCandidate: PullRequestView) => {
    let candidate = initialCandidate;
    let mergeError: string | undefined;
    for (const delay of [0, ...mergeRetryDelaysMs]) {
      if (delay !== 0) {
        console.log(`GitHub blocked the merge. Checking again in ${delay} ms.`);
        await sleep(delay);
        candidate = readView(repository, number);
        if (sameTarget(candidate) && candidate.state === 'MERGED')
          return 'merged';
        if (!unchanged(candidate)) {
          const reason = 'The pull request changed before it could merge';
          report('failure', reason);
          return reason;
        }
        const { step } = judge(
          candidate.body,
          new Set(candidate.labels.map((label) => label.name)),
        );
        if (!step.merge) {
          report(step.status, step.description);
          return step.description;
        }
      }
      const ciBlock = reportCiBlock(candidate);
      if (ciBlock) return ciBlock;
      mergeError = merge(repository, candidate);
      if (!mergeError?.endsWith(`${mergeBlockedMessage}.`)) break;
    }
    if (!mergeError) return 'merged';
    const stillBlocked = mergeError.endsWith(`${mergeBlockedMessage}.`);
    if (stillBlocked) {
      const ciBlock = reportCiBlock(candidate);
      if (ciBlock) return ciBlock;
    }
    const reason = stillBlocked
      ? `Merge still blocked after retries: ${mergeError}`
      : `Merging failed: ${mergeError}`;
    report('failure', reason);
    if (stillBlocked) process.exitCode = 1;
    return reason;
  };
  const before = readView(repository, number);
  const first = unchanged(before)
    ? judge(before.body, new Set(before.labels.map((label) => label.name)))
    : undefined;
  if (first) {
    upsertComment(
      repository,
      number,
      reviewCommentMarker,
      reviewComment(
        { ...pullRequest, body: before.body },
        first.assessment,
        state,
      ),
    );
    changeLabels(repository, number, first.step.add, first.step.remove);
  }
  const latest = readView(repository, number);
  const settled =
    first && unchanged(latest)
      ? judge(
          latest.body,
          new Set([
            ...latest.labels.map((label) => label.name),
            ...first.step.add,
          ]),
        ).step
      : undefined;
  if (!settled) {
    outcome = 'the pull request changed while it was judged';
    report('failure', 'The pull request changed before this verdict');
  } else {
    report(settled.status, settled.description);
    outcome = settled.merge ? await land(latest) : settled.description;
  }
} catch (error) {
  outcome = error instanceof Error ? error.message : String(error);
  fail(outcome);
  process.exitCode = 1;
} finally {
  writeSummary(number, outcome);
  summarized = true;
}

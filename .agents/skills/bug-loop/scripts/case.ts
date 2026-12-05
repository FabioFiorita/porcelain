import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Schema } from 'effect';
import { Refusal } from '../../verify-core/cli.ts';

export const surfaces = ['web', 'desktop', 'mobile', 'server'] as const;
export const verdicts = [
  'bug',
  'expected',
  'duplicate',
  'existing-fix',
  'needs-decision',
  'unclear',
] as const;
const stages = [
  'triage',
  'reproduce',
  'fix',
  'after',
  'ready',
  'stopped',
] as const;

const attemptSchema = Schema.Struct({
  evidence: Schema.Array(
    Schema.Struct({
      file: Schema.String,
      sha256: Schema.String,
      captured: Schema.String,
    }),
  ),
  observed: Schema.String,
  commit: Schema.String,
  changed: Schema.Boolean,
  at: Schema.String,
});
const runSchema = Schema.Struct({
  exit: Schema.Finite,
  output: Schema.String,
  matched: Schema.Boolean,
});
const caseSchema = Schema.Struct({
  issue: Schema.Finite,
  repository: Schema.String,
  title: Schema.String,
  url: Schema.String,
  base: Schema.String,
  opened: Schema.String,
  stage: Schema.Literals(stages),
  stopped: Schema.optional(
    Schema.Struct({
      stage: Schema.Literals(stages),
      reason: Schema.String,
      at: Schema.String,
    }),
  ),
  triage: Schema.optional(
    Schema.Struct({
      verdict: Schema.Literals(verdicts),
      reason: Schema.String,
      surface: Schema.optional(Schema.Literals(surfaces)),
      map: Schema.optional(Schema.String),
      expected: Schema.optional(Schema.String),
      broken: Schema.optional(Schema.String),
    }),
  ),
  before: Schema.Array(attemptSchema),
  after: Schema.Array(attemptSchema),
  proof: Schema.optional(
    Schema.Struct({
      command: Schema.String,
      failsWith: Schema.String,
      tests: Schema.Array(Schema.String),
      fixFiles: Schema.Array(Schema.String),
      red: Schema.optional(runSchema),
      green: Schema.optional(runSchema),
      untestable: Schema.optional(Schema.String),
    }),
  ),
});

export type Case = typeof caseSchema.Type;
export type Attempt = typeof attemptSchema.Type;
type Stage = Case['stage'];
export type Proof = NonNullable<Case['proof']>;
export type Evidence = Attempt['evidence'][number];

const attemptsNeeded = 2;

const nextStep: Record<Stage, string> = {
  triage:
    'triage <issue> --verdict <bug|expected|duplicate|existing-fix|needs-decision|unclear> --reason <text>, and for a bug --surface, --map, --expected, --broken',
  reproduce:
    'drive the broken path with the surface skill, then repro <issue> --evidence <file>... --observed <text>; or stop <issue> --reason <text>',
  fix: 'make the smallest fix and a test, then prove <issue> --test <file>... --fails-with <text> [--command <cmd>]; or stop <issue> --reason <text>',
  after:
    'drive the same path on the fix, then after <issue> --evidence <file>... --observed <text>',
  ready:
    'report <issue>, then open a draft pull request with the printed body and attachments',
  stopped: 'nothing: the line stopped; report the reason on the issue thread',
};

export function next(record: Case): string {
  if (record.stage === 'reproduce' && record.before.length > 0)
    return `attempt ${record.before.length + 1} of ${attemptsNeeded}: reset the fixture, then ${nextStep.reproduce}`;
  if (record.stage === 'after' && record.after.length > 0)
    return `attempt ${record.after.length + 1} of ${attemptsNeeded}: reset the fixture, then ${nextStep.after}`;
  return nextStep[record.stage];
}

function expect(record: Case, stage: Stage, command: string) {
  if (record.stage !== stage)
    throw new Refusal(
      `${command} needs the ${stage} stage; issue #${record.issue} is at ${record.stage}. Next: ${next(record)}`,
    );
}

export function stop(record: Case, reason: string, at: string): Case {
  if (record.stage === 'stopped' || record.stage === 'ready')
    throw new Refusal(
      `issue #${record.issue} is already ${record.stage}; open a new case to start again`,
    );
  if (reason.trim() === '')
    throw new Refusal('stop needs --reason: say why the line stopped');
  return {
    ...record,
    stage: 'stopped',
    stopped: { stage: record.stage, reason, at },
  };
}

export type TriageInput = {
  verdict: (typeof verdicts)[number];
  reason: string;
  surface?: (typeof surfaces)[number] | undefined;
  map?: string | undefined;
  expected?: string | undefined;
  broken?: string | undefined;
};

export function triage(
  record: Case,
  input: TriageInput,
  mapExists: (map: string) => boolean,
  at: string,
): Case {
  expect(record, 'triage', 'triage');
  if (input.reason.trim() === '')
    throw new Refusal('triage needs --reason: what the verdict rests on');
  if (input.verdict !== 'bug')
    return stop(
      { ...record, triage: { verdict: input.verdict, reason: input.reason } },
      `triage: ${input.verdict}: ${input.reason}`,
      at,
    );
  const missing = (['surface', 'map', 'expected', 'broken'] as const).filter(
    (field) => (input[field] ?? '').trim() === '',
  );
  if (missing.length > 0)
    throw new Refusal(
      `a bug verdict needs ${missing.map((field) => `--${field}`).join(', ')}: the repro follows a feature map and must name the correct and the broken final state`,
    );
  if (input.map === undefined || !mapExists(input.map))
    throw new Refusal(
      `feature map ${input.map} does not exist; pick one under .agents/skills/${input.surface}-verify/features${input.surface === 'server' ? ' or the route contract under packages/contracts/src' : ''}, or stop the case if no map covers the feature`,
    );
  return { ...record, stage: 'reproduce', triage: input };
}

function fresh(record: Case, evidence: readonly Evidence[]) {
  const since = [
    record.opened,
    ...record.before.map((item) => item.at),
    ...record.after.map((item) => item.at),
  ]
    .toSorted()
    .at(-1);
  const stale = evidence.filter(
    (item) => since !== undefined && item.captured <= since,
  );
  if (stale.length > 0)
    throw new Refusal(
      `${stale.map((item) => item.file).join(', ')} was captured before the last recorded step (${since}); capture each attempt fresh after resetting the fixture`,
    );
}

function attempt(
  checkout: Checkout,
  evidence: readonly Evidence[],
  observed: string,
  at: string,
  command: string,
): Attempt {
  if (evidence.length === 0)
    throw new Refusal(
      `${command} needs at least one --evidence file: a screenshot, recording or HTTP transcript of the final state`,
    );
  if (observed.trim() === '')
    throw new Refusal(
      `${command} needs --observed: the final state the evidence shows`,
    );
  return {
    evidence,
    observed,
    commit: checkout.head,
    changed: checkout.changed,
    at,
  };
}

export type Checkout = { head: string; clean: boolean; changed: boolean };

export function canReproduce(record: Case, checkout: Checkout): void {
  expect(record, 'reproduce', 'repro');
  if (checkout.head !== record.base || !checkout.clean)
    throw new Refusal(
      `the repro must run on the unmodified base ${record.base.slice(0, 12)}; HEAD is ${checkout.head.slice(0, 12)}${checkout.clean ? '' : ' with uncommitted changes'}. Stash or commit your fix elsewhere and reproduce on the base`,
    );
}

export function canVerifyAfter(record: Case, checkout: Checkout): void {
  expect(record, 'after', 'after');
  if (!checkout.changed)
    throw new Refusal(
      `after needs the fix applied; the checkout matches the base ${record.base.slice(0, 12)}`,
    );
}

export function reproduce(
  record: Case,
  checkout: Checkout,
  evidence: readonly Evidence[],
  observed: string,
  at: string,
): Case {
  canReproduce(record, checkout);
  fresh(record, evidence);
  const before = [
    ...record.before,
    attempt(checkout, evidence, observed, at, 'repro'),
  ];
  return {
    ...record,
    before,
    stage: before.length >= attemptsNeeded ? 'fix' : 'reproduce',
  };
}

export function proved(record: Case, proof: Proof): Case {
  expect(record, 'fix', 'prove');
  if (proof.untestable !== undefined)
    return { ...record, proof, stage: 'after' };
  if (proof.red === undefined || proof.red.exit === 0 || !proof.red.matched)
    return { ...record, proof };
  if (proof.green === undefined || proof.green.exit !== 0)
    return { ...record, proof };
  return { ...record, proof, stage: 'after' };
}

export function verifyAfter(
  record: Case,
  checkout: Checkout,
  evidence: readonly Evidence[],
  observed: string,
  at: string,
): Case {
  canVerifyAfter(record, checkout);
  fresh(record, evidence);
  const after = [
    ...record.after,
    attempt(checkout, evidence, observed, at, 'after'),
  ];
  return {
    ...record,
    after,
    stage: after.length >= attemptsNeeded ? 'ready' : 'after',
  };
}

export class CaseStore {
  readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  folder(issue: number): string {
    return join(this.root, String(issue));
  }

  has(issue: number): boolean {
    return existsSync(join(this.folder(issue), 'case.json'));
  }

  load(issue: number): Case {
    if (!this.has(issue))
      throw new Refusal(`no case for issue #${issue}; run open ${issue} first`);
    return Schema.decodeUnknownSync(Schema.fromJsonString(caseSchema))(
      readFileSync(join(this.folder(issue), 'case.json'), 'utf8'),
    );
  }

  save(record: Case): void {
    mkdirSync(this.folder(record.issue), { recursive: true, mode: 0o700 });
    writeFileSync(
      join(this.folder(record.issue), 'case.json'),
      `${JSON.stringify(record, null, 2)}\n`,
      { mode: 0o600 },
    );
  }
}

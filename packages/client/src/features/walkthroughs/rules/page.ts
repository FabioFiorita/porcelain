import {
  claudeAliasFamily,
  type WalkthroughWriterSettings,
} from '@porcelain/contracts/walkthroughs';
import {
  walkthroughFailureCopy,
  type walkthroughPhase,
  type WalkthroughFailure,
  type WalkthroughRun,
} from './walkthrough.ts';

const SHORT_OID = 7;

export function walkthroughModelLabel(
  run: WalkthroughRun,
  settings: WalkthroughWriterSettings | undefined,
) {
  const { writer } = run;
  const model = settings?.models.find(
    (entry) =>
      entry.profile === writer.profile &&
      entry.provider === writer.provider &&
      entry.model === writer.model,
  );
  const name =
    model?.profileName ??
    settings?.profiles?.find((entry) => entry.id === writer.profile)?.name;
  const label = model?.label ?? claudeAliasFamily(writer) ?? writer.model;
  return name ? name + ' / ' + label : label;
}

export function walkthroughMeta(run: WalkthroughRun, model: string) {
  const work = run.includesUncommitted ? ' and uncommitted work' : '';
  return `Written for ${run.headOid.slice(0, SHORT_OID)}${work} by ${model}, ${run.writer.effort} effort`;
}

export function failureCopy(
  failure: WalkthroughFailure,
  run: WalkthroughRun | undefined,
) {
  return walkthroughFailureCopy(
    failure,
    run?.writer ?? { provider: 'claude', model: '', effort: 'high' },
  );
}

export function initialWriteFailure(
  phase: ReturnType<typeof walkthroughPhase>,
  failure: WalkthroughFailure | undefined,
) {
  if (!failure || (phase.kind !== 'unwritten' && phase.kind !== 'failed'))
    return undefined;
  return {
    failure,
    run: phase.kind === 'failed' ? phase.run : undefined,
  };
}

type ReadyPhase = Extract<
  ReturnType<typeof walkthroughPhase>,
  { kind: 'ready' }
>;

export type UpdateFailure = {
  failure: WalkthroughFailure;
  writer: WalkthroughRun['writer'];
};

export function readyUpdate(
  phase: ReadyPhase,
  start: { pending: boolean; failure: WalkthroughFailure | undefined },
): { updating: boolean; failure: UpdateFailure | undefined } {
  const attempt = phase.attempt;
  const status = attempt?.state.status;
  const failed =
    attempt?.state.status === 'failed'
      ? { failure: attempt.state.failure, writer: attempt.writer }
      : undefined;
  return {
    updating: start.pending || status === 'queued' || status === 'running',
    failure: start.failure
      ? {
          failure: start.failure,
          writer: attempt?.writer ?? phase.run.writer,
        }
      : failed,
  };
}

export function walkthroughEvidenceNotice(run: WalkthroughRun) {
  switch (run.evidenceUnavailable) {
    case 'head_mismatch':
      return 'Screenshots and checks are not shown: the pull request is at another commit. Push, then update.';
    case 'github_account':
      return 'Screenshots and checks are not shown: choose a GitHub account for this project, then update.';
    case 'github_unavailable':
      return 'Screenshots and checks are not shown: GitHub could not be reached. Try updating later.';
    case undefined:
      return undefined;
  }
}

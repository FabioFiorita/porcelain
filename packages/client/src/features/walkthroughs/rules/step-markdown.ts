import type {
  WalkthroughExcerpt,
  WalkthroughStop,
} from '@porcelain/contracts/walkthroughs';
import { attentionLabel, callDecision, NEEDS_A_COMMIT } from './decisions.ts';
import { excerptLines } from './step.ts';
import type { WalkthroughRun } from './walkthrough.ts';

type Recorded = {
  readonly step: number;
  readonly option?: string | undefined;
};

function attentionMarkdown(
  attention: NonNullable<WalkthroughStop['attention']>,
  recorded: Recorded | 'unread' | undefined,
): string[] {
  const { decision } = attention;
  const lines = ['', `## ${attentionLabel(attention)}`, ''];
  if (!decision) return [...lines, attention.note.trim()];
  lines.push(`**${decision.question.trim()}**`, '', attention.note.trim());
  const settled = decision.options.some((option) => option.implemented);
  if (decision.options.length > 0)
    lines.push(
      '',
      ...decision.options.map(
        ({ label, effect, implemented }) =>
          `- ${label}: ${effect.trim()}${implemented ? ' (in this change)' : settled ? ` ${NEEDS_A_COMMIT}` : ''}`,
      ),
    );
  if (recorded !== 'unread')
    lines.push(
      '',
      recorded === undefined
        ? 'Not decided yet.'
        : recorded.option === undefined
          ? 'Decided.'
          : `Decided: ${recorded.option}.`,
    );
  return lines;
}

function excerptMarkdown(excerpt: WalkthroughExcerpt) {
  const lines = excerptLines(excerpt).toLowerCase();
  const caption = excerpt.caption.trim();
  return [
    `- \`${excerpt.path}\`, ${lines}${caption ? `: ${caption}` : ''}`,
    ...excerpt.notes.map(
      (note) => `  - Line ${note.line}, ${note.title}: ${note.body}`,
    ),
  ];
}

function locator(
  run: Pick<
    WalkthroughRun,
    | 'branch'
    | 'baseRef'
    | 'headOid'
    | 'includesUncommitted'
    | 'pullRequestNumber'
  >,
) {
  const branch = run.branch ? `\`${run.branch}\`` : 'this worktree';
  const pull =
    run.pullRequestNumber === undefined
      ? ''
      : ` (pull request #${run.pullRequestNumber})`;
  const lines = run.includesUncommitted
    ? 'Line numbers include the uncommitted changes in the worktree; old line numbers refer to the base.'
    : 'Line numbers refer to the file at that commit; old line numbers refer to the base.';
  return `On ${branch}${pull}, compared with \`${run.baseRef.replace(/^refs\/(heads|remotes)\//, '')}\`, head commit \`${run.headOid}\`. ${lines}`;
}

export function stepMarkdown(input: {
  readonly run: Parameters<typeof locator>[0];
  readonly stop: WalkthroughStop;
  readonly step: number;
  readonly total: number;
  readonly decisions: readonly Recorded[] | undefined;
}): string {
  const { stop, step } = input;
  const cited = [
    ...stop.excerpts.flatMap(excerptMarkdown),
    ...stop.files.flatMap(({ note, paths }) =>
      paths.map((path) => `- \`${path}\`${note ? `: ${note}` : ''}`),
    ),
  ];
  const lines = [
    `# Walkthrough step ${step} of ${input.total}: ${stop.title.trim()}`,
    '',
    locator(input.run),
    '',
    stop.summary.trim(),
    ...(stop.attention
      ? attentionMarkdown(
          stop.attention,
          input.decisions === undefined
            ? 'unread'
            : callDecision(input.decisions, step),
        )
      : []),
    ...(cited.length > 0
      ? ['', '## Lines this step points to', '', ...cited]
      : []),
  ];
  return `${lines.join('\n')}\n`;
}

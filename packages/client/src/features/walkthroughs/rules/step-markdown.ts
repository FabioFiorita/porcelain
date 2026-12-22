import type {
  StepBlock,
  WalkthroughExcerpt,
  WalkthroughStop,
} from './blocks.ts';
import { callDecision } from './briefing.ts';
import { attentionLabel, callChoices } from './page.ts';
import type { WalkthroughRun } from './walkthrough.ts';

type Decided = {
  readonly step: number;
  readonly call: number;
  readonly option?: string | undefined;
};

type Callout = WalkthroughStop['callouts'][number];

function cell(text: string) {
  return text.replaceAll('\n', ' ').replaceAll('|', '\\|');
}

function table(comparison: NonNullable<Callout['comparison']>) {
  const row = (cells: readonly string[]) =>
    `| ${cells.map(cell).join(' | ')} |`;
  return [
    row(comparison.columns),
    row(comparison.columns.map(() => '---')),
    ...comparison.rows.map(row),
  ].join('\n');
}

function callMarkdown(
  { attention, comparison }: Callout,
  decision: Decided | 'unread' | undefined,
): string[] {
  const lines = [
    '',
    `## Your call · ${attentionLabel(attention)}`,
    '',
    `**${attention.question.trim()}**`,
    '',
    attention.note.trim(),
  ];
  if (comparison && comparison.columns.length > 0)
    lines.push('', table(comparison));
  const choices = callChoices(comparison).filter(
    (choice) => choice.effect !== undefined,
  );
  if (choices.length > 0)
    lines.push(
      '',
      ...choices.map(
        (choice) =>
          `- ${choice.option}: ${choice.implemented ? 'in this change. ' : ''}${choice.effect}`,
      ),
    );
  if (decision !== 'unread')
    lines.push(
      '',
      decision === undefined
        ? 'Not decided yet.'
        : decision.option === undefined
          ? 'Decided.'
          : `Decided: ${decision.option}.`,
    );
  return lines;
}

function excerptLine(excerpt: WalkthroughExcerpt, label?: string) {
  const lines = excerpt.lines.charAt(0).toLowerCase() + excerpt.lines.slice(1);
  const note = [label, excerpt.caption.trim()].filter(Boolean).join(': ');
  return `- \`${excerpt.path}\`, ${lines}${note ? `: ${note}` : ''}`;
}

function citedLines(block: StepBlock): string[] {
  switch (block.kind) {
    case 'excerpt':
      return [excerptLine(block.excerpt)];
    case 'files':
      return block.files.map(
        (file) => `- \`${file.path}\`${file.note ? `: ${file.note}` : ''}`,
      );
    case 'diagram':
      return block.diagram.nodes.flatMap((node) => {
        const label = `diagram node “${node.label}”`;
        if (node.anchor?.kind === 'lines')
          return [excerptLine(node.anchor.excerpt, label)];
        if (node.anchor?.kind === 'file')
          return [
            `- \`${node.anchor.path}\`: ${label}${node.note ? `: ${node.note}` : ''}`,
          ];
        return [];
      });
    case 'scenario':
      return block.scenario.after.flatMap(({ anchor, who, does }) => {
        const label = `${who}: ${does}`;
        if (anchor?.kind === 'lines')
          return [excerptLine(anchor.excerpt, label)];
        return anchor ? [`- \`${anchor.path}\`: ${label}`] : [];
      });
    case 'images':
    case 'checks':
      return [];
  }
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
    ? 'New line numbers include the uncommitted changes in the worktree; old line numbers refer to the base.'
    : 'Line numbers refer to the file at that commit; old line numbers refer to the base.';
  return `On ${branch}${pull}, compared with \`${run.baseRef.replace(/^refs\/(heads|remotes)\//, '')}\`, head commit \`${run.headOid}\`. ${lines}`;
}

export function stepMarkdown(input: {
  readonly run: Parameters<typeof locator>[0];
  readonly stop: WalkthroughStop;
  readonly step: number;
  readonly total: number;
  readonly decisions: readonly Decided[] | undefined;
}): string {
  const { stop, step } = input;
  const lines = [
    `# Walkthrough step ${step} of ${input.total}: ${stop.title.trim()}`,
    '',
    locator(input.run),
    '',
    stop.explanation.trim(),
    ...(stop.detail ? ['', stop.detail.trim()] : []),
    ...(stop.watch ? ['', `Watch for: ${stop.watch.trim()}`] : []),
    ...(stop.untested ? ['', `Not tested: ${stop.untested.trim()}`] : []),
  ];
  stop.callouts.forEach((callout, index) =>
    lines.push(
      ...callMarkdown(
        callout,
        input.decisions === undefined
          ? 'unread'
          : callDecision(input.decisions, step, index),
      ),
    ),
  );
  const cited = [...new Set(stop.blocks.flatMap(citedLines))];
  if (cited.length > 0)
    lines.push('', '## Lines this step points to', '', ...cited);
  return `${lines.join('\n')}\n`;
}

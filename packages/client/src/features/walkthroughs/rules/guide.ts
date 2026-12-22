import type { StepBlock, WalkthroughStop } from './blocks.ts';
import { plainText, type WalkthroughContent } from './walkthrough.ts';

export type ChangeMap = NonNullable<WalkthroughContent['map']>;
export type ChangeMapCard = ChangeMap['cards'][number];
type Care = NonNullable<WalkthroughContent['care']>;
type Choice = NonNullable<WalkthroughStop['choice']>;

const COLUMNS = [
  { title: 'Why', kinds: ['cause'] },
  { title: 'What changed', kinds: ['change'] },
  { title: 'What that means', kinds: ['result', 'worry'] },
] as const satisfies readonly {
  title: string;
  kinds: readonly ChangeMapCard['kind'][];
}[];

export function changeMapColumns(map: ChangeMap) {
  return COLUMNS.map(({ title, kinds }) => ({
    title,
    cards: kinds.flatMap((kind) =>
      map.cards.filter((card) => card.kind === kind),
    ),
  })).filter((column) => column.cards.length > 0);
}

const CARE: Record<Care['level'], string> = {
  light: 'A light read',
  normal: 'A normal read',
  close: 'Read this one closely',
};
export const careLabel = (care: Care) => CARE[care.level];

const CHOICE: Record<Choice['by'], string> = {
  you: 'You chose this',
  agent: 'The agent chose this',
  unconfirmed: 'Credited to you, but no message of yours says it',
};
export const choiceLabel = (choice: Choice) => CHOICE[choice.by];

export function screenPlace(screen: number, steps: number) {
  if (screen === 0) return 'Overview';
  return screen > steps ? 'Wrap-up' : `Step ${screen} of ${steps}`;
}

export function nextScreenLabel(
  screen: number,
  stops: readonly { readonly title: string }[],
) {
  if (screen === 0)
    return stops.length === 1 ? 'Start' : `Start · ${stops.length} steps`;
  const next = stops[screen];
  return next ? `Next: ${plainText(next.title)}` : 'Wrap up';
}

function viewName(block: StepBlock) {
  switch (block.kind) {
    case 'scenario':
      return 'What happens';
    case 'diagram':
      return 'Diagram';
    case 'images':
      return 'Before and after';
    case 'files':
      return 'Files';
    case 'checks':
      return 'Checks';
    case 'excerpt':
      return block.excerpt.path.slice(block.excerpt.path.lastIndexOf('/') + 1);
  }
}

export function stepViews(blocks: readonly StepBlock[]) {
  const seen = new Map<string, number>();
  return blocks.map((block) => {
    const name = viewName(block);
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return { block, label: count === 1 ? name : `${name} (${count})` };
  });
}

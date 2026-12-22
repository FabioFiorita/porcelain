import type { WalkthroughStop } from './blocks.ts';
import type { WalkthroughContent } from './walkthrough.ts';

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

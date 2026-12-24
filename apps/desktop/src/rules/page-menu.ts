import type { ContextMenuParams, MenuItemConstructorOptions } from 'electron';
import { externalLink } from '@porcelain/client/links/rules';

type Target = Pick<
  ContextMenuParams,
  | 'dictionarySuggestions'
  | 'hasImageContents'
  | 'isEditable'
  | 'linkURL'
  | 'misspelledWord'
  | 'selectionText'
>;

type PageMenuActions = {
  correct: (word: string) => void;
  learn: (word: string) => void;
  copyLink: (url: string) => void;
  copyImage: () => void;
};

function spelling(
  target: Target,
  actions: PageMenuActions,
): MenuItemConstructorOptions[] {
  if (!target.isEditable || target.misspelledWord === '') return [];
  return [
    ...target.dictionarySuggestions.map((word) => ({
      label: word,
      click: () => actions.correct(word),
    })),
    {
      label: 'Add to Dictionary',
      click: () => actions.learn(target.misspelledWord),
    },
  ];
}

function text(target: Target): MenuItemConstructorOptions[] {
  if (target.isEditable)
    return [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'selectAll' },
    ];
  return target.selectionText === ''
    ? []
    : [{ role: 'copy' }, { role: 'selectAll' }];
}

function copies(
  target: Target,
  actions: PageMenuActions,
): MenuItemConstructorOptions[] {
  return [
    ...(externalLink(target.linkURL)
      ? [{ label: 'Copy Link', click: () => actions.copyLink(target.linkURL) }]
      : []),
    ...(target.hasImageContents
      ? [{ label: 'Copy Image', click: actions.copyImage }]
      : []),
  ];
}

export function pageMenu(
  target: Target,
  actions: PageMenuActions,
): MenuItemConstructorOptions[] {
  return [spelling(target, actions), copies(target, actions), text(target)]
    .filter((group) => group.length > 0)
    .flatMap((group, index) =>
      index === 0 ? group : [{ type: 'separator' as const }, ...group],
    );
}

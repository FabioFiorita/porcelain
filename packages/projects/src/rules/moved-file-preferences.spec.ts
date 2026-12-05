import { expect, it } from 'vite-plus/test';
import { movedFilePreferences } from './moved-file-preferences.ts';

const preferences = [
  { path: 'docs', pinned: true, hidden: false },
  { path: 'docs/guide.md', pinned: false, hidden: true },
  { path: 'docs-old/notes.md', pinned: true, hidden: false },
  { path: 'readme.md', pinned: true, hidden: false },
];

it('moves a renamed folder and what is inside it', () => {
  expect(movedFilePreferences(preferences, 'docs', 'manual')).toEqual({
    remove: ['docs', 'docs/guide.md'],
    save: [
      { path: 'manual', pinned: true, hidden: false },
      { path: 'manual/guide.md', pinned: false, hidden: true },
    ],
  });
});

it('drops a trashed file', () => {
  expect(movedFilePreferences(preferences, 'readme.md', undefined)).toEqual({
    remove: ['readme.md'],
    save: [],
  });
});

it('leaves unrelated paths alone', () => {
  expect(movedFilePreferences(preferences, 'src', 'lib')).toEqual({
    remove: [],
    save: [],
  });
});

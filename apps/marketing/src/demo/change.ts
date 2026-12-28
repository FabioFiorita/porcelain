type Tile = readonly [column: number, row: number];

export interface CodeLine {
  readonly number: number;
  readonly kind: 'same' | 'added' | 'removed';
  readonly text: string;
}

export interface Step {
  readonly title: string;
  readonly summary: string;
  readonly attention?: {
    readonly kind: 'Security' | 'Data' | 'Compatibility' | 'Cost' | 'Behavior';
    readonly note: string;
  };
  readonly caption: string;
  readonly file: string;
  readonly lines: readonly CodeLine[];
  readonly note: {
    readonly after: number;
    readonly title: string;
    readonly body: string;
  };
  readonly decision?: {
    readonly question: string;
    readonly options: readonly {
      readonly label: string;
      readonly effect: string;
      readonly here?: true;
    }[];
  };
  readonly progress: number;
  readonly files: readonly { readonly path: string; readonly tile: Tile }[];
}

const same = (number: number, text: string): CodeLine => ({
  number,
  kind: 'same',
  text,
});
const added = (number: number, text: string): CodeLine => ({
  number,
  kind: 'added',
  text,
});
const removed = (number: number, text: string): CodeLine => ({
  number,
  kind: 'removed',
  text,
});

export const change = {
  title: 'Bring back deleted notes',
  steps: [
    {
      title: 'A note remembers when it was deleted',
      summary:
        'Deleting a note used to erase it. Now the note stays and keeps the date, so there is something to bring back.',
      caption: 'One new field, empty for every note you still have',
      file: 'src/notes/note.ts',
      lines: [
        same(8, 'export interface Note {'),
        same(9, '  id: string;'),
        same(10, '  folderId: string;'),
        same(11, '  title: string;'),
        added(12, '  deletedAt?: Date;'),
        same(13, '}'),
      ],
      note: {
        after: 12,
        title: 'Lists have to ask',
        body: 'Every list would still show a note with a date here. Step 2 fixes that.',
      },
      progress: 0.16,
      files: [
        { path: 'src/notes/note.ts', tile: [1, 3] },
        { path: 'src/notes/delete-note.ts', tile: [0, 3] },
        { path: 'src/db/schema.ts', tile: [2, 3] },
        { path: 'src/db/deleted-at.sql', tile: [0, 2] },
        { path: 'test/delete-note.ts', tile: [1, 2] },
      ],
    },
    {
      title: 'Lists leave deleted notes out',
      summary:
        'Folders, search and shared pages now read notes through one filter, so a deleted note disappears from all of them.',
      attention: {
        kind: 'Data',
        note: 'An export still has deleted notes in it, because it does not use this filter.',
      },
      caption: 'Every list starts here now',
      file: 'src/notes/list-notes.ts',
      lines: [
        same(20, 'export function listNotes(folder: string) {'),
        removed(21, '  return db.notes.where({ folder });'),
        added(21, '  return keptNotes().where({ folder });'),
        same(22, '}'),
      ],
      note: {
        after: 21,
        title: 'Search uses it too',
        body: 'It had its own query before, which is why it needed a change.',
      },
      progress: 0.4,
      files: [
        { path: 'src/notes/list-notes.ts', tile: [2, 2] },
        { path: 'src/notes/kept-notes.ts', tile: [2, 1] },
        { path: 'src/search/search-notes.ts', tile: [1, 1] },
        { path: 'src/folders/count-notes.ts', tile: [0, 1] },
        { path: 'src/share/shared-notes.ts', tile: [1, 0] },
        { path: 'test/list-notes.ts', tile: [2, 0] },
        { path: 'test/search-notes.ts', tile: [0, 0] },
      ],
    },
    {
      title: 'The trash empties itself',
      summary:
        'A nightly job erases notes that were deleted more than 30 days ago.',
      caption: 'The only real delete left',
      file: 'src/trash/empty-trash.ts',
      lines: [
        added(12, 'export function emptyTrash() {'),
        added(13, '  const oldest = daysAgo(30);'),
        added(14, '  return db.notes.erase({ before: oldest });'),
        added(15, '}'),
      ],
      note: {
        after: 13,
        title: 'Nobody asked for 30',
        body: 'The agent picked this number.',
      },
      decision: {
        question: 'How long should a deleted note wait?',
        options: [
          {
            label: '30 days',
            effect: 'After that, it is gone for good.',
            here: true,
          },
          {
            label: 'Until someone empties the trash',
            effect: 'Nothing is lost on its own.',
          },
        ],
      },
      progress: 0.67,
      files: [
        { path: 'src/trash/empty-trash.ts', tile: [3, 2] },
        { path: 'src/trash/schedule.ts', tile: [4, 2] },
        { path: 'src/jobs/nightly.ts', tile: [3, 3] },
        { path: 'src/config.ts', tile: [5, 2] },
        { path: 'test/empty-trash.ts', tile: [4, 3] },
        { path: 'docs/retention.md', tile: [5, 3] },
      ],
    },
    {
      title: 'People can bring a note back',
      summary:
        'The sidebar has a Trash page. Restore puts a note back in the folder it came from.',
      caption: 'Where a restored note goes',
      file: 'src/trash/restore-note.ts',
      lines: [
        added(10, 'export async function restore(note: Note) {'),
        added(11, '  const folder = await find(note.folderId);'),
        added(12, '  return move(note, folder ?? inbox);'),
        added(13, '}'),
      ],
      note: {
        after: 12,
        title: 'When the folder is gone too',
        body: 'The note goes to the inbox instead of failing.',
      },
      progress: 0.955,
      files: [
        { path: 'src/trash/restore-note.ts', tile: [4, 1] },
        { path: 'src/trash/trash-page.tsx', tile: [4, 0] },
        { path: 'src/trash/trash-page.css', tile: [5, 0] },
        { path: 'src/sidebar.tsx', tile: [3, 1] },
        { path: 'src/routes.ts', tile: [3, 0] },
        { path: 'test/restore-note.ts', tile: [5, 1] },
      ],
    },
  ],
} as const satisfies {
  readonly title: string;
  readonly steps: readonly Step[];
};

export const steps: readonly Step[] = change.steps;
export const fileCount = steps.reduce(
  (sum, step) => sum + step.files.length,
  0,
);

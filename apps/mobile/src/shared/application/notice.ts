import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';

const copyTitles = {
  comments: 'Copied comments',
  'worktree path': 'Copied worktree path',
  'log lines': 'Copied the log lines',
  step: 'Copied step',
  'error details': 'Copied error details',
};

const gitTitles = {
  fetch: 'Fetched',
  pull: 'Pulled',
  push: 'Pushed',
};

export type CopyTarget = keyof typeof copyTitles;

export type NotifyEvent =
  | { kind: 'copy'; target: CopyTarget }
  | { kind: 'git'; action: keyof typeof gitTitles }
  | { kind: 'notice'; title: string };

function notificationTitle(event: NotifyEvent, platformShowsCopy: boolean) {
  if (event.kind === 'git') return gitTitles[event.action];
  if (event.kind === 'notice') return event.title;
  return platformShowsCopy ? undefined : copyTitles[event.target];
}

export const notificationNotice = Atom.make<string | null>(null).pipe(
  Atom.keepAlive,
);

export function notifier({
  platformShowsCopy,
  announce,
  shownFor = () => Effect.sleep('5 seconds'),
}: {
  platformShowsCopy: boolean;
  announce: (title: string) => void;
  shownFor?: () => Effect.Effect<void>;
}) {
  const show = Atom.fn((title: string, get) =>
    Effect.gen(function* () {
      get.set(notificationNotice, title);
      announce(title);
      yield* shownFor();
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          if (get.registry.get(notificationNotice) === title)
            get.set(notificationNotice, null);
        }),
      ),
    ),
  ).pipe(Atom.keepAlive);
  return Atom.writable(
    (get) => {
      get(show);
    },
    (ctx, event: NotifyEvent) => {
      const title = notificationTitle(event, platformShowsCopy);
      if (title) ctx.set(show, title);
    },
  );
}

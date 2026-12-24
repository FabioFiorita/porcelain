import { Atom } from 'effect/reactivity';
import type { WalkthroughActivity } from '../rules/progress.ts';

export const walkthroughActivity = Atom.family(
  (_key: {
    environmentId: string;
    worktreeId: string;
    change: 'run' | 'conversations';
  }) =>
    Atom.make<WalkthroughActivity | undefined>(undefined).pipe(Atom.keepAlive),
);

export const answerActivity = Atom.family(
  (key: { environmentId: string; worktreeId: string; messageId: string }) =>
    Atom.make((get) => {
      const activity = get(
        walkthroughActivity({
          environmentId: key.environmentId,
          worktreeId: key.worktreeId,
          change: 'conversations',
        }),
      );
      return activity?.messageId === key.messageId
        ? activity.message
        : undefined;
    }),
);

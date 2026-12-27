import type { GitNotice } from './feedback.ts';
import type { ActionInput, Receipt } from './git-action.ts';
import { commitsToPush, remoteCopy } from './push-target.ts';
import type { GitActionStatus } from './status.ts';

type DoneInput = Exclude<ActionInput, { action: 'switch' | 'discard' }>;

const done = (title: string, description?: string): GitNotice => ({
  title,
  ...(description ? { description } : {}),
  type: 'success',
});

const counted = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

const subjectOf = (message: string) => message.trim().split('\n')[0] ?? '';

const copyOf = (remoteName: string, ref: string) =>
  `\`${remoteCopy(remoteName, ref)}\``;

export function doneNotice(
  input: DoneInput,
  state: Receipt['state'],
  branch?: GitActionStatus['branch'],
): GitNotice {
  const changed = state !== 'no-change';
  switch (input.action) {
    case 'commit':
      return changed
        ? done('Committed', subjectOf(input.message))
        : done('Nothing to commit');
    case 'amend':
      return changed
        ? done('Last commit amended', subjectOf(input.message))
        : done('Nothing to amend');
    case 'stash-create':
      return changed
        ? done('Changes stashed', subjectOf(input.message))
        : done('Nothing to stash');
    case 'stash-apply':
    case 'stash-pop':
      return done(
        input.action === 'stash-pop' ? 'Stash popped' : 'Stash applied',
        branch?.stashes?.find(({ oid }) => oid === input.stashOid)?.message,
      );
    case 'push': {
      const to = copyOf(input.remoteName, input.destinationRef);
      if (!changed) return done('Nothing to push', `${to} is up to date.`);
      return done(
        branch?.upstream && commitsToPush(branch) > 0
          ? `Pushed ${counted(commitsToPush(branch), 'commit')}`
          : 'Pushed',
        `To ${to}`,
      );
    }
    case 'pull': {
      const from = copyOf(input.remoteName, input.sourceRef);
      return changed
        ? done('Pulled', `From ${from}`)
        : done('Nothing to pull', `Up to date with ${from}.`);
    }
    case 'fetch': {
      const from = copyOf(input.remoteName, input.sourceRef);
      return changed
        ? done('Fetched', `From ${from}`)
        : done('Nothing new to fetch', `Up to date with ${from}.`);
    }
  }
}

export const groupsDoneNotice = (messages: readonly string[]): GitNotice =>
  done(
    `${counted(messages.length, 'commit')} made`,
    messages.map(subjectOf).join(', '),
  );

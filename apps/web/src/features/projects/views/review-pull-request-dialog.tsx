import { useState } from 'react';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { GitPullRequestIcon } from 'lucide-react';
import {
  pullRequestPicker,
  readPullRequestPickerAgain,
} from '@porcelain/client/projects';
import {
  pullRequestWorktreeChoices,
  pullRequestWorktreeFailure,
  typedPullRequestNumber,
  type PullRequestNote,
} from '@porcelain/client/projects/rules';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  commandItemValue,
} from '@/components/ui/command';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PendingButton } from '@/shared/views/pending-button';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import type { Connection } from '@/shared/workspace/connection';
import { useInventory } from '../queries/inventory';
import { reviewPullRequestDialog, type ProjectTarget } from '../overlays';
import { useReviewPullRequest } from '../commands/review-pull-request';
import { ProjectOwner } from './project-owner';

export function ReviewPullRequestDialog({
  connection,
}: {
  connection: Connection;
}) {
  return (
    <Dialog controller={reviewPullRequestDialog}>
      {(payload) =>
        payload && (
          <ProjectOwner remote={payload.remote} connection={connection}>
            {(owner) => (
              <ReviewPullRequestContent
                key={payload.requestId}
                target={payload}
                {...owner}
              />
            )}
          </ProjectOwner>
        )
      }
    </Dialog>
  );
}

const noteStyles: Record<PullRequestNote['kind'], string> = {
  draft: 'text-muted-foreground',
  failed: 'text-del-fg',
  conflicts: 'text-warn',
};

function ReviewPullRequestContent({
  target,
  connection,
  unavailable,
}: {
  target: ProjectTarget;
  connection: Connection;
  unavailable: string | undefined;
}) {
  const projectId = target.project.id;
  const [chosen, setChosen] = useState<number>();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState<{
    value: string | null;
    movedIn?: string;
  }>({ value: null });
  const search = {
    connection,
    projectId,
    number: typedPullRequestNumber(query),
  };
  const picker = useAtomValue(pullRequestPicker(search));
  const retry = useAtomSet(readPullRequestPickerAgain(search));
  const {
    result: outcome,
    pending,
    submit,
  } = useReviewPullRequest({
    connection,
    remote: target.remote,
    projectId,
    onLeave: () => reviewPullRequestDialog.close(),
  });
  const project =
    useInventory(connection).projects.find((entry) => entry.id === projectId) ??
    target.project;
  const choices = pullRequestWorktreeChoices(
    picker.pullRequests,
    project.worktrees,
  );
  const byNumber = new Map(choices.map((pull) => [String(pull.number), pull]));
  const typed = String(search.number);
  const highlighted =
    byNumber.has(typed) && highlight.movedIn !== query
      ? typed
      : highlight.value;
  const selected = choices.find((pull) => pull.number === chosen);
  const automatic = project.walkthroughSettings?.mode === 'automatic';
  return (
    <DialogContent
      showCloseButton={!pending}
      className="sm:max-w-[min(92vw,36rem)]"
    >
      <DialogHeader>
        <DialogTitle>Review a pull request</DialogTitle>
        <DialogDescription>
          Open pull requests for {project.name}. Porcelain fetches the branch
          and checks it out in a new worktree beside the repository.
        </DialogDescription>
      </DialogHeader>
      <Command
        items={choices.map((pull) => ({
          value: String(pull.number),
          label: `#${pull.number} ${pull.title} ${pull.headBranch}`,
        }))}
        query={query}
        onQueryChange={setQuery}
        value={highlighted}
        onValueChange={(value, { reason }) =>
          setHighlight(
            reason === 'list-navigation' || reason === 'item-hover'
              ? { value, movedIn: query }
              : { value },
          )
        }
        onEscape={() => reviewPullRequestDialog.close()}
      >
        <CommandInput
          aria-label="Find a pull request"
          placeholder="Find a pull request"
        />
        {picker.reading && (
          <p
            role="status"
            className="py-6 text-center text-xs/relaxed text-muted-foreground"
          >
            Reading pull requests
          </p>
        )}
        {picker.problem && (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center text-xs/relaxed text-muted-foreground"
          >
            {picker.problem}
            <Button
              variant="link"
              size="flush"
              disabled={picker.waiting}
              onClick={() => retry()}
            >
              Try again
            </Button>
          </div>
        )}
        {picker.empty && <CommandEmpty>{picker.empty}</CommandEmpty>}
        <CommandList aria-label="Open pull requests">
          {(state) => (
            <CommandGroup>
              {state.items.map((item) => {
                const value = commandItemValue(item);
                const pull = byNumber.get(value);
                return (
                  pull && (
                    <CommandItem
                      key={pull.number}
                      value={value}
                      label={[
                        `#${pull.number} ${pull.title}`,
                        ...pull.notes.map((note) => note.text),
                      ].join(', ')}
                      disabled={pending || pull.fork}
                      onSelect={() => setChosen(pull.number)}
                      data-checked={chosen === pull.number}
                      className="cursor-pointer items-start"
                    >
                      <GitPullRequestIcon className="mt-0.5" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <TruncatedText
                          text={`#${pull.number} ${pull.title}`}
                          className="min-w-0"
                        />
                        <span className="flex min-w-0 flex-wrap items-center gap-x-3">
                          <TruncatedText
                            text={`${pull.headBranch} → ${pull.baseBranch}`}
                            className="min-w-0 max-w-full font-mono text-caption text-muted-foreground"
                          />
                          {pull.notes.map((note) => (
                            <span
                              key={note.kind}
                              className={cn(
                                'shrink-0 text-caption font-medium',
                                noteStyles[note.kind],
                              )}
                            >
                              {note.text}
                            </span>
                          ))}
                        </span>
                      </span>
                      {pull.fork && (
                        <span className="text-muted-foreground">
                          From a fork
                        </span>
                      )}
                      {!pull.fork && pull.worktreeId && (
                        <span className="text-muted-foreground">
                          Checked out
                        </span>
                      )}
                    </CommandItem>
                  )
                );
              })}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
      {picker.status && (
        <p role="status" className="text-xs/relaxed text-muted-foreground">
          {picker.status}
        </p>
      )}
      {selected?.fork === false && !selected.worktreeId && automatic && (
        <p className="text-xs/relaxed text-muted-foreground">
          This project writes Walkthroughs automatically, so one starts once the
          worktree is ready.
        </p>
      )}
      {unavailable && (
        <p role="alert" className="text-xs text-destructive">
          {unavailable}
        </p>
      )}
      {AsyncResult.isFailure(outcome) && (
        <p role="alert" className="text-xs text-destructive">
          {pullRequestWorktreeFailure(Cause.squash(outcome.cause))}
        </p>
      )}
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />} disabled={pending}>
          Cancel
        </DialogClose>
        <PendingButton
          pending={pending}
          disabled={
            Boolean(unavailable) || pending || !selected || selected.fork
          }
          onClick={() => selected && submit({ ...selected, automatic })}
        >
          {selected?.worktreeId ? 'Open worktree' : 'Create worktree'}
        </PendingButton>
      </DialogFooter>
    </DialogContent>
  );
}

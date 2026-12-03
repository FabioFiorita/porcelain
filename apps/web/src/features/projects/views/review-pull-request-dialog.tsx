import { useState } from 'react';
import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { GitPullRequestIcon } from 'lucide-react';
import { readProjectPullRequests } from '@porcelain/client/projects';
import {
  githubUnavailable,
  pullRequestWorktreeChoices,
  pullRequestWorktreeFailure,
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
  const pullsAtom = readProjectPullRequests({ connection, projectId });
  const pulls = useAtomValue(pullsAtom);
  const retry = useAtomRefresh(pullsAtom);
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
  const answer = Option.getOrUndefined(AsyncResult.value(pulls));
  const choices =
    answer?.kind === 'available'
      ? pullRequestWorktreeChoices(answer.pullRequests, project.worktrees)
      : [];
  const byNumber = new Map(choices.map((pull) => [String(pull.number), pull]));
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
        onEscape={() => reviewPullRequestDialog.close()}
      >
        <CommandInput
          aria-label="Find a pull request"
          placeholder="Find a pull request"
        />
        {AsyncResult.isInitial(pulls) && (
          <p
            role="status"
            className="py-6 text-center text-xs/relaxed text-muted-foreground"
          >
            Reading pull requests
          </p>
        )}
        {(AsyncResult.isFailure(pulls) || answer?.kind === 'unavailable') && (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center text-xs/relaxed text-muted-foreground"
          >
            {answer?.kind === 'unavailable'
              ? githubUnavailable(answer.reason).description
              : 'Pull requests could not be read.'}
            <Button
              variant="link"
              size="flush"
              disabled={pulls.waiting}
              onClick={retry}
            >
              Try again
            </Button>
          </div>
        )}
        {answer?.kind === 'available' && (
          <CommandEmpty>
            {choices.length === 0
              ? 'No open pull requests'
              : 'No matching pull request'}
          </CommandEmpty>
        )}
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
                      label={`#${pull.number} ${pull.title}`}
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
                        <TruncatedText
                          text={`${pull.headBranch} → ${pull.baseBranch}`}
                          className="min-w-0 font-mono text-caption text-muted-foreground"
                        />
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

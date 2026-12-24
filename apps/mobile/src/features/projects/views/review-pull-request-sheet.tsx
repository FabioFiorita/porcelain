import { useState } from 'react';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  pullRequestPicker,
  readPullRequestPickerAgain,
} from '@porcelain/client/projects';
import {
  pullRequestWorktreeChoices,
  pullRequestWorktreeFailure,
  typedPullRequestNumber,
  type Project,
} from '@porcelain/client/projects/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Icon } from '../../../components/ui/icon';
import { Input } from '../../../components/ui/input';
import { Item } from '../../../components/ui/item';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { useWritesBlocked } from '../../access';
import { useReviewPullRequest } from '../commands/review-pull-request';
import { ProjectSheet } from './project-sheet';

export function ReviewPullRequestSheet({
  environmentId,
  projectId,
  onClose,
}: {
  environmentId: string | undefined;
  projectId: string | undefined;
  onClose: () => void;
}) {
  return (
    <ProjectSheet
      title="Review a pull request"
      environmentId={environmentId}
      projectId={projectId}
    >
      {(connection, project) => (
        <PullRequestChoices
          connection={connection}
          project={project}
          onClose={onClose}
        />
      )}
    </ProjectSheet>
  );
}

const noteTones = {
  draft: 'muted',
  failed: 'del',
  conflicts: 'warn',
} as const;

function PullRequestChoices({
  connection,
  project,
  onClose,
}: {
  connection: RuntimeConnection;
  project: Project;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<number>();
  const search = {
    connection,
    projectId: project.id,
    number: typedPullRequestNumber(query),
  };
  const picker = useAtomValue(pullRequestPicker(search));
  const retry = useAtomSet(readPullRequestPickerAgain(search));
  const command = useReviewPullRequest(connection, project.id);
  const blocked = useWritesBlocked(connection.environmentId);
  const all = pullRequestWorktreeChoices(
    picker.pullRequests,
    project.worktrees,
  );
  const needle = query.trim().toLocaleLowerCase();
  const choices = all.filter((pull) =>
    `#${pull.number} ${pull.title} ${pull.headBranch}`
      .toLocaleLowerCase()
      .includes(needle),
  );
  const selected = all.find((pull) => pull.number === chosen);
  const automatic = project.walkthroughSettings?.mode === 'automatic';
  let failure: string | undefined;
  if (AsyncResult.isFailure(command.result))
    failure = pullRequestWorktreeFailure(Cause.squash(command.result.cause));
  else if (AsyncResult.isFailure(command.selection))
    failure = connectionErrorMessage(Cause.squash(command.selection.cause));
  return (
    <>
      <Text>
        Open pull requests for {project.name}. Porcelain fetches the branch and
        checks it out in a new worktree beside the repository.
      </Text>
      <Input
        accessibilityLabel="Find a pull request"
        placeholder="Find a pull request"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        disabled={command.pending}
      />
      {picker.reading && <Spinner />}
      {picker.problem && (
        <Box gap={2} className="items-start">
          <Text tone="muted" accessibilityRole="alert">
            {picker.problem}
          </Text>
          <Button
            label="Try again"
            variant="tonal"
            size="sm"
            disabled={picker.waiting}
            onPress={() => retry()}
          />
        </Box>
      )}
      {picker.empty && choices.length === 0 && (
        <Text tone="muted">{picker.empty}</Text>
      )}
      {picker.status && (
        <Text tone="muted" accessibilityLiveRegion="polite">
          {picker.status}
        </Text>
      )}
      <Box gap={1}>
        {choices.map((pull) => {
          let description = `${pull.headBranch} → ${pull.baseBranch}`;
          if (pull.fork) description = `${description} · From a fork`;
          else if (pull.worktreeId)
            description = `${description} · Checked out`;
          const notes = pull.notes.map((note) => note.text);
          return (
            <Item
              key={pull.number}
              title={`#${pull.number} ${pull.title}`}
              titleNumberOfLines={1}
              description={description}
              descriptionNumberOfLines={2}
              trailing={
                chosen === pull.number ? <Icon name="check" /> : undefined
              }
              selected={chosen === pull.number}
              disabled={pull.fork || command.pending}
              accessibilityLabel={[
                `Pull request ${pull.number}`,
                pull.title,
                description,
                ...notes,
              ].join(', ')}
              onPress={() => setChosen(pull.number)}
            >
              {pull.notes.length > 0 ? (
                <Box className="flex-row flex-wrap" gap={2}>
                  {pull.notes.map((note) => (
                    <Text
                      key={note.kind}
                      variant="caption"
                      weight="medium"
                      tone={noteTones[note.kind]}
                    >
                      {note.text}
                    </Text>
                  ))}
                </Box>
              ) : null}
            </Item>
          );
        })}
      </Box>
      {selected && !selected.fork && !selected.worktreeId && automatic && (
        <Text tone="muted">
          This project writes Walkthroughs automatically, so one starts once the
          worktree is ready.
        </Text>
      )}
      {failure && (
        <Text tone="destructive" accessibilityRole="alert">
          {failure}
        </Text>
      )}
      <Button
        label={selected?.worktreeId ? 'Open worktree' : 'Create worktree'}
        disabled={blocked || !selected || selected.fork}
        pending={command.pending}
        onPress={() =>
          selected &&
          command.submit(
            {
              number: selected.number,
              baseBranch: selected.baseBranch,
              worktreeId: selected.worktreeId,
              automatic,
            },
            onClose,
          )
        }
      />
    </>
  );
}

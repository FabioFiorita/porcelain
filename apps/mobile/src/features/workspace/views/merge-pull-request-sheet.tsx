import { Fragment, useState } from 'react';
import { useRouter } from 'expo-router';
import { Option, Schema } from 'effect';
import {
  samePullRepository,
  mergeConfirmation,
  pullRequestMergeMethods,
  type PullRequestMergeMethod,
  type PullRequestRead,
} from '@porcelain/client/projects/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Empty } from '../../../components/ui/empty';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { Sheet } from '../../../components/ui/sheet';
import { StateIcon } from '../../../components/ui/state-icon';
import { Text } from '../../../components/ui/text';
import { useStayWhileSending } from '../../../components/ui/leave-guard';
import { ComputerConnectionNotice } from '../../access';
import {
  PullRequestArchive,
  useComputerConnection,
} from '../../projects/index';
import { useScreenActivity } from '../adapters/page-activity';
import { mergeTarget, useMergePullRequest } from '../commands/pull-request';
import {
  usePullRequestMerge,
  type PullRequestRef,
} from '../queries/pull-request';
import { PullRequestReadState } from './pull-request-read';

type PullRequest = Extract<
  PullRequestRead,
  { kind: 'available' }
>['pullRequest'];

export function MergePullRequestSheet({
  params,
}: {
  params: {
    environment?: unknown;
    projectId?: unknown;
    number?: unknown;
    owner?: unknown;
    repo?: unknown;
    headSha?: unknown;
  };
}) {
  const target = Schema.decodeUnknownOption(mergeTarget)({
    confirmed: {
      repository: { owner: params.owner, repo: params.repo },
      headSha: params.headSha,
    },
    environmentId: params.environment,
    projectId: params.projectId,
    number: Number(params.number),
  });
  return (
    <Sheet
      title={Option.isSome(target) ? `Merge #${target.value.number}` : 'Merge'}
    >
      {Option.isSome(target) ? (
        <>
          <ConnectedMerge target={target.value} />
          <ComputerConnectionNotice
            environmentId={target.value.environmentId}
          />
        </>
      ) : (
        <Empty title="Pull request unavailable" />
      )}
    </Sheet>
  );
}

function ConnectedMerge({ target }: { target: typeof mergeTarget.Type }) {
  const connection = useComputerConnection(target.environmentId);
  if (!connection) return <Empty title="Pull request unavailable" />;
  return (
    <ReadMerge
      confirmed={target.confirmed}
      target={{
        connection,
        projectId: target.projectId,
        number: target.number,
      }}
    />
  );
}

function ReadMerge({
  target,
  confirmed,
}: {
  target: PullRequestRef;
  confirmed: (typeof mergeTarget.Type)['confirmed'];
}) {
  return (
    <PullRequestReadState target={target}>
      {(pull) =>
        samePullRepository(pull.repository, confirmed.repository) ? (
          <MergeConfirmation
            target={target}
            pull={pull}
            confirmed={confirmed}
          />
        ) : (
          <Empty title="The repository changed. Reopen the pull request." />
        )
      }
    </PullRequestReadState>
  );
}

function MergeConfirmation({
  confirmed,
  target,
  pull,
}: {
  target: PullRequestRef;
  pull: PullRequest;
  confirmed: (typeof mergeTarget.Type)['confirmed'];
}) {
  const router = useRouter();
  const activity = useScreenActivity();
  const merge = usePullRequestMerge(target, pull, activity);
  const pinned = confirmed.headSha;
  const [done, setDone] = useState(false);
  const options = pullRequestMergeMethods(merge.pull);
  const [method, setMethod] = useState<PullRequestMergeMethod | undefined>(
    options[0]?.method,
  );
  const command = useMergePullRequest(target, () => setDone(true));
  useStayWhileSending(command.pending);
  const chosen = options.find((option) => option.method === method);
  const confirmation = mergeConfirmation({ ...merge.pull, headSha: pinned });
  if (done || merge.pull.state === 'merged')
    return (
      <>
        <Box className="flex-row items-center" gap={2}>
          <StateIcon state="passed" />
          <Text className="flex-1">{`Merged #${pull.number} into ${pull.baseBranch}.`}</Text>
        </Box>
        <PullRequestArchive
          repository={confirmed.repository}
          opening="replace"
          projectId={target.projectId}
          number={target.number}
          connection={target.connection}
        />
        <Button label="Done" variant="tonal" onPress={() => router.back()} />
      </>
    );
  const moved = merge.pull.headSha !== pinned;
  const ready = Boolean(merge.status || merge.problem);
  const block = moved
    ? `New commits arrived (${merge.pull.headSha.slice(0, 7)}) after this opened. Close it and review them first.`
    : merge.block;
  return (
    <>
      <Text>{confirmation.description}</Text>
      {options.length > 1 ? (
        <Card>
          {options.map((option, index) => (
            <Fragment key={option.method}>
              {index > 0 ? <Separator inset="content" /> : null}
              <Item
                size="compact"
                title={option.label}
                selected={option.method === method}
                selectionTone="neutral"
                trailing={
                  option.method === method ? (
                    <Icon name="check" tone="brand" size="small" />
                  ) : undefined
                }
                accessibilityLabel={`Method: ${option.label}${option.method === method ? ', selected' : ''}`}
                disabled={command.pending}
                onPress={() => setMethod(option.method)}
              />
            </Fragment>
          ))}
        </Card>
      ) : null}
      {block ? (
        <Box className="flex-row items-center" gap={2}>
          <StateIcon
            state={
              moved ||
              merge.status === undefined ||
              merge.review?.undecidedCallStep === 'reading' ||
              merge.review?.undecidedCallStep === 'unreadable'
                ? 'pending'
                : 'failed'
            }
          />
          <Text variant="secondary" className="flex-1">
            {block}
          </Text>
        </Box>
      ) : null}
      <Button
        label={chosen?.label ?? 'Merge'}
        pending={command.pending}
        disabled={block !== undefined || !chosen || !ready}
        onPress={() => {
          if (chosen && block === undefined && ready)
            void command.submit(chosen.method, confirmed);
        }}
      />
      {command.failure ? (
        <Text variant="secondary" tone="destructive" accessibilityRole="alert">
          {command.failure}
        </Text>
      ) : null}
    </>
  );
}

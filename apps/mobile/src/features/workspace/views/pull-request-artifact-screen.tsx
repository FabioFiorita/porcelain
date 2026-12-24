import { useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Option, Schema } from 'effect';
import { ScrollView } from 'react-native';
import {
  artifactDetail,
  artifactUrl,
  limitedHtmlNote,
  olderArtifactNote,
  type PullRequestArtifact,
} from '@porcelain/client/projects/rules';
import { relativeTime } from '@porcelain/client/history/rules';
import { Box } from '../../../components/ui/box';
import { PageHeader } from '../../../components/ui/document-header';
import { ErrorState } from '../../../components/ui/error-state';
import { MarkdownText } from '../../../components/ui/markdown-text';
import { Screen } from '../../../components/ui/screen';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { usePreviewLink } from '../../../shared/adapters/preview-link';
import { pullRequestTargetSchema } from '../../../shared/rules/pull-request-target';
import { HtmlContent } from '../../documents/index';
import { useComputerConnection } from '../../projects/index';
import {
  useArtifactBody,
  usePullRequestArtifacts,
  type PullRequestRef,
} from '../queries/pull-request';
import {
  PullRequestReadState,
  type AvailablePullRequest,
} from './pull-request-read';

const artifactTargetSchema = Schema.Struct({
  ...pullRequestTargetSchema.fields,
  artifact: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
});

export function PullRequestArtifactScreen() {
  const params = useLocalSearchParams();
  const target = Schema.decodeUnknownOption(artifactTargetSchema)({
    environmentId: params.environment,
    projectId: params.projectId,
    number: Number(params.number),
    artifact: Number(params.artifact),
  });
  return (
    <Screen layout="fixed">
      <Stack.Screen options={{ title: 'Artifact' }} />
      {Option.isSome(target) ? (
        <ArtifactContent target={target.value} />
      ) : (
        <ErrorState message="This artifact link is invalid. Open it again from its pull request." />
      )}
    </Screen>
  );
}

function ArtifactContent({
  target,
}: {
  target: typeof artifactTargetSchema.Type;
}) {
  const connection = useComputerConnection(target.environmentId);
  if (!connection)
    return (
      <Box padding={4}>
        <ErrorState message="The artifact's computer is unavailable. Reconnect it in Settings → Computers." />
      </Box>
    );
  const pullTarget = {
    connection,
    projectId: target.projectId,
    number: target.number,
  };
  return (
    <PullRequestReadState target={pullTarget}>
      {(pull) => (
        <ListedArtifact
          target={pullTarget}
          pull={pull}
          number={target.artifact}
        />
      )}
    </PullRequestReadState>
  );
}

function ListedArtifact({
  target,
  pull,
  number,
}: {
  target: PullRequestRef;
  pull: AvailablePullRequest;
  number: number;
}) {
  const { items, failed, reading, refresh } = usePullRequestArtifacts(target);
  const artifact = items.find((item) => item.number === number);
  if (artifact)
    return <Artifact target={target} pull={pull} artifact={artifact} />;
  if (reading && !failed) return <Spinner />;
  return (
    <ErrorState
      message={
        failed
          ? 'The artifact could not be read.'
          : 'This artifact is no longer on GitHub.'
      }
      retry={{ label: 'Try again', onPress: refresh, pending: reading }}
    />
  );
}

function Artifact({
  target,
  pull,
  artifact,
}: {
  target: PullRequestRef;
  pull: AvailablePullRequest;
  artifact: PullRequestArtifact;
}) {
  const link = usePreviewLink();
  const { content, retry } = useArtifactBody(target, artifact);
  const html =
    artifact.kind === 'html' && content.kind === 'available'
      ? content.body
      : undefined;
  const now = useAtomValue(minuteClock);
  const older = olderArtifactNote(artifact, pull.headSha);
  const note = html === undefined ? undefined : limitedHtmlNote(html);
  const about = (
    <Box gap={1}>
      <Text variant="caption" tone="muted">
        {artifactDetail(
          artifact,
          artifact.updatedAt && relativeTime(artifact.updatedAt, now),
        )}
      </Text>
      {older ? (
        <Text variant="caption" weight="medium">
          {older}
        </Text>
      ) : null}
      {note ? (
        <Text variant="caption" tone="muted">
          {note}
        </Text>
      ) : null}
      {link.error ? <ErrorState message={link.error} /> : null}
    </Box>
  );
  return (
    <>
      <PageHeader
        title={artifact.name}
        actions={[
          {
            kind: 'button',
            id: 'github',
            label: 'Open on GitHub',
            icon: 'openExternal',
            onPress: () => link.open(artifactUrl(pull.url, artifact.number)),
          },
        ]}
      />
      {html === undefined ? (
        <ScrollView
          className="flex-1 bg-background"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerClassName="w-full max-w-3xl self-center gap-4 p-4 pb-12"
        >
          {about}
          {artifact.kind === 'other' ? (
            <Text variant="secondary" tone="muted">
              Open this artifact on GitHub to see it.
            </Text>
          ) : (
            <ArtifactText
              content={content}
              onLink={link.open}
              onRetry={retry}
            />
          )}
        </ScrollView>
      ) : (
        <>
          <Box padding={4} divider="bottom">
            {about}
          </Box>
          <HtmlContent html={html} mode="preview" onLink={link.open} />
        </>
      )}
    </>
  );
}

function ArtifactText({
  content,
  onLink,
  onRetry,
}: {
  content: ReturnType<typeof useArtifactBody>['content'];
  onLink: (url: string) => void;
  onRetry: () => void;
}) {
  if (content.kind === 'reading') return <Spinner />;
  if (content.kind === 'unavailable')
    return (
      <ErrorState
        message={content.reason}
        retry={{ label: 'Try again', onPress: onRetry }}
      />
    );
  return <MarkdownText source={content.body} onLink={onLink} />;
}

import { useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { useRouter } from 'expo-router';
import {
  artifactDetail,
  olderArtifactNote,
} from '@porcelain/client/projects/rules';
import { relativeTime } from '@porcelain/client/history/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { SectionHeading } from '../../../components/ui/section-heading';
import { Text } from '../../../components/ui/text';
import {
  usePullRequestArtifacts,
  type PullRequestRef,
} from '../queries/pull-request';

export function PullRequestArtifacts({
  target,
  headSha,
}: {
  target: PullRequestRef;
  headSha: string;
}) {
  const router = useRouter();
  const now = useAtomValue(minuteClock);
  const { items, failed, reading, refresh } = usePullRequestArtifacts(target);
  if (items.length === 0 && !failed) return null;
  return (
    <Box gap={2}>
      <SectionHeading
        label="Artifacts"
        trailing={
          items.length > 0 ? (
            <Text variant="caption" tone="muted">
              {items.length}
            </Text>
          ) : null
        }
      />
      {failed ? (
        <Box className="flex-row flex-wrap items-center" gap={2}>
          <Text variant="secondary" tone="muted" className="min-w-0 flex-1">
            The artifacts could not be read.
          </Text>
          <Button
            label="Try again"
            variant="tonal"
            size="sm"
            pending={reading}
            onPress={refresh}
          />
        </Box>
      ) : null}
      {items.length > 0 ? (
        <Card>
          {items.map((artifact) => (
            <Item
              key={artifact.number}
              title={artifact.name}
              titleNumberOfLines={2}
              description={[
                olderArtifactNote(artifact, headSha),
                artifactDetail(
                  artifact,
                  artifact.updatedAt && relativeTime(artifact.updatedAt, now),
                ),
              ]
                .filter(Boolean)
                .join('\n')}
              descriptionNumberOfLines={2}
              leading={
                <Icon
                  name={artifact.kind === 'html' ? 'code' : 'file'}
                  tone="muted"
                  size="small"
                />
              }
              trailing={<Icon name="chevron" tone="muted" size="small" />}
              onPress={() =>
                router.push({
                  pathname: '/pull-request-artifact',
                  params: {
                    environment: target.connection.environmentId,
                    projectId: target.projectId,
                    number: String(target.number),
                    artifact: String(artifact.number),
                  },
                })
              }
            />
          ))}
        </Card>
      ) : null}
    </Box>
  );
}

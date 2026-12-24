import { useAtomValue } from '@effect/atom-react';
import { openPullRequestCount } from '@porcelain/client/projects';
import type { Project } from '@porcelain/client/projects/rules';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { useRouter } from 'expo-router';
import { Item } from '../../../components/ui/item';
import { Text } from '../../../components/ui/text';

export function NavigatorPullRequestsRow({
  connection,
  project,
  environmentName,
}: {
  connection: RuntimeConnection;
  project: Project;
  environmentName: string;
}) {
  const router = useRouter();
  const count = useAtomValue(
    openPullRequestCount({ connection, projectId: project.id }),
  );
  if (count === 0) return null;
  const total = count.toLocaleString('en-US');
  return (
    <Item
      size="compact"
      title="Pull requests"
      titleContent={
        <Text variant="body" tone="muted">
          Pull requests
        </Text>
      }
      trailing={
        <Text variant="caption" tone="muted" className="tabular-nums">
          {total}
        </Text>
      }
      accessibilityLabel={`Pull requests of ${project.name}, ${environmentName}, ${total} open`}
      onPress={() =>
        router.navigate({
          pathname: '/review-pull-request',
          params: {
            environmentId: connection.environmentId,
            projectId: project.id,
          },
        })
      }
    />
  );
}

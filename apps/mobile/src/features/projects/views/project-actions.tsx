import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Cause } from 'effect';
import type { RuntimeConnection } from '@porcelain/client/transport';
import {
  projectPath,
  removeProjectPrompt,
  type Project,
} from '@porcelain/client/projects/rules';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import { ProjectActionMenu } from './project-action-menu';
import type { IconName } from '../../../components/ui/icon';
import { useRemoveProject } from '../commands/project-actions';
import { useWritesBlocked } from '../../access';

export type ProjectOrderActions = {
  top: (() => void) | undefined;
  up: (() => void) | undefined;
  down: (() => void) | undefined;
};

export function ProjectActions({
  connection,
  project,
  environmentName,
  environmentIcon,
  order,
  onCopy,
}: {
  connection: RuntimeConnection;
  project: Project;
  environmentName: string;
  environmentIcon?: IconName;
  order?: ProjectOrderActions | undefined;
  onCopy: (path: string) => void;
}) {
  const router = useRouter();
  const remove = useRemoveProject(connection, project.id);
  const blocked = useWritesBlocked(connection.environmentId);
  return (
    <ProjectActionMenu
      label={`Project actions: ${project.name} · ${environmentName}`}
      {...(environmentIcon
        ? { computer: { name: environmentName, icon: environmentIcon } }
        : {})}
      actions={[
        {
          id: 'review-pull-request',
          label: 'Review a pull request',
          disabled: blocked,
          onPress: () =>
            router.navigate({
              pathname: '/review-pull-request',
              params: {
                environmentId: connection.environmentId,
                projectId: project.id,
              },
            }),
        },
        {
          id: 'copy',
          label: 'Copy path',
          onPress: () => onCopy(projectPath(project)),
        },
        {
          id: 'rename',
          label: 'Rename project',
          disabled: blocked,
          onPress: () =>
            router.navigate({
              pathname: '/rename-project',
              params: {
                environmentId: connection.environmentId,
                projectId: project.id,
              },
            }),
        },
        ...(order
          ? ([
              ['move-top', 'Move to top', order.top],
              ['move-up', 'Move up', order.up],
              ['move-down', 'Move down', order.down],
            ] as const)
          : []
        ).map(([id, label, run]) => ({
          id,
          label,
          disabled: !run,
          onPress: () => run?.(),
        })),
        {
          id: 'remove',
          label: 'Remove from Porcelain',
          destructive: true,
          disabled: blocked,
          onPress: () =>
            Alert.alert(
              removeProjectPrompt(project).title,
              removeProjectPrompt(project).description,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Remove',
                  style: 'destructive',
                  onPress: () =>
                    remove(
                      () => undefined,
                      (cause) =>
                        Alert.alert(
                          'Project not removed',
                          connectionErrorMessage(Cause.squash(cause)),
                        ),
                    ),
                },
              ],
            ),
        },
      ]}
    />
  );
}

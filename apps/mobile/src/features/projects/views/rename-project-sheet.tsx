import { useState } from 'react';
import type { RuntimeConnection } from '@porcelain/client/transport';
import type { Project } from '@porcelain/client/projects/rules';
import { Button } from '../../../components/ui/button';
import { Field } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Text } from '../../../components/ui/text';
import { useRenameProject } from '../commands/project-actions';
import { useWritesBlocked } from '../../access';
import { ProjectSheet } from './project-sheet';

export function RenameProjectSheet({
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
      title="Rename project"
      environmentId={environmentId}
      projectId={projectId}
    >
      {(connection, project) => (
        <RenameProjectForm
          connection={connection}
          project={project}
          onClose={onClose}
        />
      )}
    </ProjectSheet>
  );
}

function RenameProjectForm({
  connection,
  project,
  onClose,
}: {
  connection: RuntimeConnection;
  project: Project;
  onClose: () => void;
}) {
  const [name, setName] = useState(project.name);
  const commands = useRenameProject(connection, project.id);
  const blocked = useWritesBlocked(connection.environmentId);
  const failure = commands.failure;
  return (
    <>
      <Field label="Name">
        <Input
          accessibilityLabel="Name"
          value={name}
          onChangeText={setName}
          disabled={commands.pending}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (name.trim()) commands.rename(name.trim(), onClose);
          }}
        />
      </Field>
      {failure && (
        <Text tone="destructive" accessibilityRole="alert">
          {failure}
        </Text>
      )}
      <Button
        label="Rename"
        pending={commands.pending}
        disabled={!name.trim() || blocked}
        onPress={() => commands.rename(name.trim(), onClose)}
      />
    </>
  );
}

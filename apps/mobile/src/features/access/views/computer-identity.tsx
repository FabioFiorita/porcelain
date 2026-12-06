import { useState } from 'react';
import { useAtom, useAtomValue } from '@effect/atom-react';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  readPairedAccessOnce,
  renameEnvironment,
  setEnvironmentIcon,
  type EnvironmentConnection,
} from '@porcelain/client/access';
import {
  chosenEnvironmentIcon,
  connectionErrorMessage,
  environmentIcon,
  environmentIconLabels,
  environmentIcons,
  environmentNameForm,
  type Environment,
} from '@porcelain/client/access/rules';
import { ENVIRONMENT_NAME_MAX_LENGTH } from '../../../config/limits';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Field } from '../../../components/ui/field';
import { GroupHeader } from '../../../components/ui/group-header';
import { Input } from '../../../components/ui/input';
import { Text } from '../../../components/ui/text';
import { PreferenceChoice } from '../../preferences';
import { useWritesBlocked } from '../queries/environments';

export function ComputerIdentity({
  connection,
  environment,
}: {
  connection: EnvironmentConnection;
  environment: Environment;
}) {
  const access = Option.getOrUndefined(
    AsyncResult.value(useAtomValue(readPairedAccessOnce(connection))),
  );
  if (access === null)
    return (
      <Box>
        <GroupHeader variant="section" label="Name and icon" />
        <Text variant="caption" tone="muted">
          Renaming and changing the icon need sharing access on this computer.
        </Text>
      </Box>
    );
  if (access?.canEditIdentity !== true) return null;
  return <IdentityEditor connection={connection} environment={environment} />;
}

function IdentityEditor({
  connection,
  environment,
}: {
  connection: EnvironmentConnection;
  environment: Environment;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [renaming, rename] = useAtom(renameEnvironment(connection));
  const [iconChange, setIcon] = useAtom(setEnvironmentIcon(connection));
  const blocked = useWritesBlocked(connection.environmentId);
  const { value, placeholder, unchanged, saved } = environmentNameForm(
    environment,
    draft,
  );
  const save = () => {
    if (!unchanged && !blocked) rename(saved);
  };
  const failure = [renaming, iconChange].find(AsyncResult.isFailure);
  return (
    <Box>
      <GroupHeader variant="section" label="Name and icon" />
      <Box gap={3}>
        <Card gap={3} padding={4}>
          <Field
            label="Name"
            description="Paired devices show it so you know where they are connected. Leave it empty to use the host name."
          >
            <Input
              accessibilityLabel="Name of this computer"
              placeholder={placeholder}
              maxLength={ENVIRONMENT_NAME_MAX_LENGTH}
              value={value}
              disabled={renaming.waiting}
              autoCorrect={false}
              returnKeyType="done"
              onChangeText={setDraft}
              onSubmitEditing={save}
            />
          </Field>
          <Button
            variant="tonal"
            label="Save name"
            pending={renaming.waiting}
            disabled={unchanged || blocked}
            onPress={save}
          />
        </Card>
        <PreferenceChoice
          label="Icon"
          value={environmentIcon(environment)}
          options={environmentIcons.map((icon) => ({
            value: icon,
            label: environmentIconLabels[icon],
            id: `environment-icon-${icon}`,
          }))}
          disabled={iconChange.waiting || blocked}
          onChange={(icon) => setIcon(chosenEnvironmentIcon(icon))}
        />
        {failure ? (
          <Text
            accessibilityRole="alert"
            variant="secondary"
            tone="destructive"
          >
            {connectionErrorMessage(Cause.squash(failure.cause))}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

import { Stack } from 'expo-router';
import { Box } from '../../../components/ui/box';
import { Card } from '../../../components/ui/card';
import { Empty } from '../../../components/ui/empty';
import { GroupHeader } from '../../../components/ui/group-header';
import { Item } from '../../../components/ui/item';
import { Screen } from '../../../components/ui/screen';
import { Text } from '../../../components/ui/text';
import { useConnectedEnvironment } from '../queries/environments';
import { useEnvironments } from '../store';
import { ComputerIdentity } from './computer-identity';
import { ComputerWaysIn } from './computer-ways-in';

export function ComputerScreen({
  environmentId,
}: {
  environmentId: string | undefined;
}) {
  const remote = useEnvironments().find(
    (entry) => entry.environmentId === environmentId,
  );
  const { connection, environment } = useConnectedEnvironment(environmentId);
  if (!remote)
    return (
      <Screen layout="fixed">
        <Empty title="This computer is no longer paired." />
      </Screen>
    );
  return (
    <Screen layout="scroll">
      <Stack.Screen options={{ title: environment?.name ?? remote.name }} />
      <Box gap={6} padding={4}>
        <Text variant="caption" tone="muted" selectable>
          {remote.address}
        </Text>
        {connection && environment ? (
          <ComputerIdentity connection={connection} environment={environment} />
        ) : null}
        <ComputerWaysIn environmentId={remote.environmentId} />
        <Box>
          <GroupHeader variant="section" label="Devices" />
          <Card>
            <Item
              title="Paired devices"
              description="Manage devices from Computers on a computer with sharing access."
            />
          </Card>
        </Box>
        <Box>
          <GroupHeader variant="section" label="Pair a device" />
          <Card>
            <Item
              title="Create a pairing link"
              description="Create a link from Computers on a device with sharing access, then open it on the device you want to pair."
            />
          </Card>
        </Box>
      </Box>
    </Screen>
  );
}

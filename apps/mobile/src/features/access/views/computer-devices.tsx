import { Alert } from 'react-native';
import { useAtom, useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  readPairedAccess,
  revokeAccess,
  type EnvironmentConnection,
} from '@porcelain/client/access';
import {
  connectionErrorMessage,
  connectionRoutes,
  deviceRouteTitles,
  type PairedAccess,
  type Remote,
} from '@porcelain/client/access/rules';
import { relativeTime } from '@porcelain/client/history/rules';
import { AccessAnswer, ConnectedSection } from './connected-section';
import { Badge } from '../../../components/ui/badge';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';

export function ComputerDevices({ remote }: { remote: Remote }) {
  return (
    <ConnectedSection
      environmentId={remote.environmentId}
      label="Paired devices"
      offline="Connect to this computer to see its paired devices."
    >
      {(connection) => (
        <ConnectedDevices connection={connection} remote={remote} />
      )}
    </ConnectedSection>
  );
}

function ConnectedDevices({
  connection,
  remote,
}: {
  connection: EnvironmentConnection;
  remote: Remote;
}) {
  return (
    <AccessAnswer
      connection={connection}
      result={useAtomValue(readPairedAccess(connection))}
    >
      {(access) => (
        <DeviceList connection={connection} remote={remote} access={access} />
      )}
    </AccessAnswer>
  );
}

function deviceBadge(device: PairedAccess['devices'][number], own: boolean) {
  if (own) return 'This device';
  return device.lapsed ? 'Access ended' : undefined;
}

function DeviceList({
  connection,
  remote,
  access,
}: {
  connection: EnvironmentConnection;
  remote: Remote;
  access: PairedAccess;
}) {
  const now = useAtomValue(minuteClock);
  const saved = new Set(
    connectionRoutes(remote).flatMap(({ deviceId }) => deviceId ?? []),
  );
  const rows = [
    ...access.devices
      .map((device) => ({
        device,
        own: device.current || saved.has(device.id),
      }))
      .map(({ device, own }) => ({
        id: device.id,
        label: device.label,
        description: `${deviceRouteTitles[device.route]} · Last seen ${relativeTime(device.lastSeenAt, now)}`,
        badge: deviceBadge(device, own),
        action: own ? undefined : ('Revoke' as const),
        question: `Revoke ${device.label}?`,
        consequence:
          'It is signed out now, and every pending pairing link is cancelled.',
      })),
    ...access.grants.map((grant) => ({
      id: grant.id,
      label: grant.label,
      description: 'Works once, for a few minutes',
      badge: 'Pending link',
      action: 'Cancel link' as const,
      question: `Cancel the link for ${grant.label}?`,
      consequence: 'Nobody can pair with it afterwards.',
    })),
  ];
  return (
    <Card>
      {rows.map((row, index) => (
        <Box key={row.id}>
          {index > 0 ? <Separator /> : null}
          <DeviceRow connection={connection} {...row} />
        </Box>
      ))}
    </Card>
  );
}

function DeviceRow({
  connection,
  id,
  label,
  description,
  badge,
  action,
  question,
  consequence,
}: {
  connection: EnvironmentConnection;
  id: string;
  label: string;
  description: string;
  badge: string | undefined;
  action: 'Revoke' | 'Cancel link' | undefined;
  question: string;
  consequence: string;
}) {
  const [result, revoke] = useAtom(revokeAccess({ connection, id }));
  return (
    <Item
      title={label}
      description={description}
      trailing={
        action ? (
          <Button
            variant="destructivePlain"
            label={action}
            accessibilityLabel={`${action} ${label}`}
            pending={result.waiting}
            onPress={() =>
              Alert.alert(question, consequence, [
                { text: 'Keep', style: 'cancel' },
                {
                  text: action,
                  style: 'destructive',
                  onPress: () => revoke(undefined),
                },
              ])
            }
          />
        ) : undefined
      }
    >
      {badge ? (
        <Box className="flex-row">
          <Badge label={badge} variant="outline" />
        </Box>
      ) : null}
      {AsyncResult.isFailure(result) ? (
        <Text accessibilityRole="alert" variant="secondary" tone="destructive">
          {connectionErrorMessage(Cause.squash(result.cause))}
        </Text>
      ) : null}
    </Item>
  );
}

import type { ReactNode } from 'react';
import { useAtomRef } from '@effect/atom-react';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { EnvironmentConnection } from '@porcelain/client/access';
import {
  connectionErrorMessage,
  waysInRefusal,
} from '@porcelain/client/access/rules';
import { remoteConnectionState } from '../../../shared/application/store';
import { OWN_ADDRESS_ALIASES } from './own-address-aliases';
import { Box } from '../../../components/ui/box';
import { GroupHeader } from '../../../components/ui/group-header';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';

export function ConnectedSection({
  environmentId,
  label,
  offline,
  children,
}: {
  environmentId: string;
  label: string;
  offline: string;
  children: (connection: EnvironmentConnection) => ReactNode;
}) {
  const connection = useAtomRef(remoteConnectionState).find(
    (entry) => entry.remote.environmentId === environmentId,
  )?.connection;
  return (
    <Box>
      <GroupHeader variant="section" label={label} />
      {connection ? (
        children(connection)
      ) : (
        <Text variant="caption" tone="muted">
          {offline}
        </Text>
      )}
    </Box>
  );
}

export function AccessAnswer<A, E>({
  connection,
  result,
  children,
}: {
  connection: EnvironmentConnection;
  result: AsyncResult.AsyncResult<A | null, E>;
  children: (answer: NonNullable<A>) => ReactNode;
}) {
  const answer = Option.getOrUndefined(AsyncResult.value(result));
  if (answer === null)
    return (
      <Text variant="caption" tone="muted">
        {waysInRefusal(connection.address, OWN_ADDRESS_ALIASES)}
      </Text>
    );
  if (answer) return children(answer);
  if (AsyncResult.isFailure(result))
    return (
      <Text accessibilityRole="alert" variant="secondary" tone="destructive">
        {connectionErrorMessage(Cause.squash(result.cause))}
      </Text>
    );
  return <Spinner />;
}

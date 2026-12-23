import { useAtomValue } from '@effect/atom-react';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  readPairedAccessOnce,
  readRemoteAccess,
  type EnvironmentConnection,
} from '@porcelain/client/access';
import {
  connectionErrorMessage,
  connectionRoutes,
  pairingAddresses,
  remoteRouteTitles,
  type Remote,
} from '@porcelain/client/access/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Text } from '../../../components/ui/text';
import { useAddWayIn } from '../commands/add-way-in';

export function OtherWaysIn({
  connection,
  remote,
  disabled,
}: {
  connection: EnvironmentConnection;
  remote: Remote;
  disabled: boolean;
}) {
  const sharing = useAtomValue(readPairedAccessOnce(connection));
  const ways = useAtomValue(readRemoteAccess(connection));
  const { result, add } = useAddWayIn(connection);
  const saved = connectionRoutes(remote).map(({ address }) => address);
  const others = Option.getOrUndefined(AsyncResult.value(sharing))
    ? pairingAddresses(
        Option.getOrUndefined(AsyncResult.value(ways)) ?? undefined,
      ).filter(({ url }) => !saved.includes(new URL(url).origin))
    : [];
  if (others.length === 0 && !AsyncResult.isFailure(result)) return null;
  return (
    <Box gap={3}>
      {others.length > 0 ? (
        <Text variant="caption" tone="muted">
          This computer can also be reached another way. Add it now, and this
          device keeps working when the first way does not.
        </Text>
      ) : null}
      {others.map(({ route, url }) => (
        <Box key={url} gap={2}>
          <Text variant="secondary" weight="medium">
            {remoteRouteTitles[route]}
          </Text>
          <Text variant="caption" tone="muted">
            {url}
          </Text>
          <Box className="flex-row">
            <Button
              variant="tonal"
              label="Add"
              accessibilityLabel={`Add ${remoteRouteTitles[route]} ${url}`}
              disabled={disabled}
              pending={result.waiting}
              onPress={() => add(url)}
            />
          </Box>
        </Box>
      ))}
      {AsyncResult.isFailure(result) ? (
        <Text accessibilityRole="alert" variant="secondary" tone="destructive">
          {connectionErrorMessage(Cause.squash(result.cause))}
        </Text>
      ) : null}
    </Box>
  );
}

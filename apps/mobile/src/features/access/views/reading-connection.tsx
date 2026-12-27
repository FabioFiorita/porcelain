import type { ReactNode } from 'react';
import { useIsFocused, useRouter } from 'expo-router';
import type {
  ReadingConnectionNotice,
  Remote,
} from '@porcelain/client/access/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { FloatingBar } from '../../../components/ui/floating-bar';
import { Icon } from '../../../components/ui/icon';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { OutdatedAppAction } from './app-update';
import { useReadingConnectionNotice } from '../queries/environments';
import { useEnvironments } from '../store';
import { usePairComputerAgain } from '../pairing-sheet';

type Placement = 'top' | 'inline';

export function ReadingConnection({
  remote,
  placement = 'top',
}: {
  remote: Remote;
  placement?: Placement;
}) {
  return useIsFocused() ? (
    <FocusedReadingConnection remote={remote} placement={placement} />
  ) : null;
}

export function ReadingFailure({
  remote,
  children,
}: {
  remote: Remote;
  children: ReactNode;
}) {
  return useIsFocused() ? (
    <FocusedReadingFailure remote={remote}>{children}</FocusedReadingFailure>
  ) : (
    children
  );
}

function FocusedReadingFailure({
  remote,
  children,
}: {
  remote: Remote;
  children: ReactNode;
}) {
  return useReadingConnectionNotice(remote)?.action ? (
    <FocusedReadingConnection remote={remote} placement="inline" />
  ) : (
    children
  );
}

function FocusedReadingConnection({
  remote,
  placement,
}: {
  remote: Remote;
  placement: Placement;
}) {
  const notice = useReadingConnectionNotice(remote);
  if (!notice) return null;
  return (
    <FloatingBar
      placement={placement}
      testID="reading-connection"
      action={
        notice.action ? (
          <NoticeAction remote={remote} action={notice.action} />
        ) : undefined
      }
    >
      <Box className="shrink flex-row items-center" gap={2}>
        {notice.interrupted ? (
          <Spinner inline />
        ) : (
          <Icon name="warning" tone="muted" size="small" />
        )}
        <Text variant="secondary" weight="medium" className="shrink">
          {notice.title}
        </Text>
      </Box>
    </FloatingBar>
  );
}

function NoticeAction({
  remote,
  action,
}: {
  remote: Remote;
  action: NonNullable<ReadingConnectionNotice['action']>;
}) {
  const router = useRouter();
  const pairAgain = usePairComputerAgain();
  if (action === 'update-app') return <OutdatedAppAction />;
  return (
    <Button
      label="Pair again"
      size="sm"
      onPress={() => {
        pairAgain(remote.environmentId);
        router.push('/pair-computer');
      }}
    />
  );
}

export function ComputerConnectionNotice({
  environmentId,
}: {
  environmentId: string | undefined;
}) {
  const remote = useEnvironments().find(
    (environment) => environment.environmentId === environmentId,
  );
  return remote ? <ReadingConnection remote={remote} /> : null;
}

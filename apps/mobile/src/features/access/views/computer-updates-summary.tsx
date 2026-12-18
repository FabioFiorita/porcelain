import { useState } from 'react';
import {
  idleRead,
  requestRead,
  requestedRead,
  type RequestedRead,
} from '../../../shared/rules/requested-read';
import { Card } from '../../../components/ui/card';
import { ErrorState } from '../../../components/ui/error-state';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import {
  useServiceUpdates,
  useUpdatesIndicator,
} from '../queries/service-updates';
import { UpdateAllButton } from './update-all-button';

export function ComputerUpdatesSummary() {
  const { running } = useUpdatesIndicator();
  const updates = useServiceUpdates();
  const { rows, checking, failed } = updates;
  const current = rows.map((row) => row.result);
  const [request, setRequest] = useState<RequestedRead>(idleRead);
  const next = requestedRead(request, { waiting: checking, failed, current });
  if (next !== request) setRequest(next);
  const check = () => {
    setRequest(requestRead(current));
    updates.check();
  };
  return (
    <>
      <Card>
        <Item
          title="Check for updates"
          leading={<Icon name="refresh" tone="muted" />}
          pending={next.kind === 'reading'}
          disabled={running || checking}
          onPress={check}
        />
        <Separator />
        <UpdateAllButton />
      </Card>
      {next.kind === 'failed' ? (
        <ErrorState
          message="Couldn't check for updates."
          retry={{ label: 'Check again', onPress: check }}
        />
      ) : null}
    </>
  );
}

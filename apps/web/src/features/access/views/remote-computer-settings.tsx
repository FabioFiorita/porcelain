import { useState } from 'react';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { Remote } from '@porcelain/client/access/rules';
import {
  connectionErrorMessage,
  remoteStatusNote,
  remoteStatusText,
} from '@porcelain/client/access/rules';
import { TruncatedText } from '@/shared/views/truncated-text';
import { PendingSpinner } from '@/shared/views/state-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from '@/components/ui/item';
import {
  SettingsGroup,
  SettingsSection,
} from '@/shared/views/settings-section';
import { useForgetRemote } from '../commands/remotes';
import {
  useRemoteEnvironment,
  useRemoteName,
  useRemoteStatus,
} from '../queries/remotes';
import { remoteStatusVariant } from '../rules/remotes';
import { useRemoteConnection, useSavedEnvironments } from '../store';
import { SavedWaysIn } from './saved-ways-in';
import { DevicesSettings } from './share-settings';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { ComputerIdentity } from './computer-identity';
import { ConnectionHistory } from './connection-history';
import { WaysIn } from './ways-in';
import { RemoteServiceUpdate } from './service-update';

export function RemoteComputerName({ remote }: { remote: Remote }) {
  const status = useRemoteStatus(remote);
  const name = useRemoteName(remote, status);
  return <TruncatedText text={name} className="block min-w-0" />;
}

export function RemoteComputerSettings({
  environmentId,
  onForgotten,
}: {
  environmentId: string;
  onForgotten: () => void;
}) {
  const { remotes, status, error } = useSavedEnvironments();
  const remote = remotes.find((item) => item.environmentId === environmentId);
  if (!remote && status !== 'ready' && !error)
    return <PendingSpinner label="Reading saved computers" />;
  if (!remote)
    return (
      <Alert
        data-unavailable-page={
          status === 'ready' ? 'Computer unavailable' : undefined
        }
      >
        <AlertDescription>
          {status !== 'ready'
            ? error
            : 'This computer is no longer saved on this app. Return to Computers to add it again.'}
        </AlertDescription>
      </Alert>
    );
  return <RemoteDetails remote={remote} onForgotten={onForgotten} />;
}

function RemoteDetails({
  remote,
  onForgotten,
}: {
  remote: Remote;
  onForgotten: () => void;
}) {
  const status = useRemoteStatus(remote);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const entry = useRemoteConnection(remote.environmentId);
  const forget = useForgetRemote(remote, onForgotten);
  const online = status.kind === 'online';
  const environment = useRemoteEnvironment(entry?.connection);
  const name = useRemoteName(remote, status);
  const note = remoteStatusNote(status);
  return (
    <>
      <SettingsSection id="overview" title="Overview">
        <SettingsGroup>
          <ComputerIdentity
            editing={
              online && entry && environment
                ? { connection: entry.connection, environment }
                : undefined
            }
            title={
              <ItemTitle className="flex-wrap">
                <span className="min-w-0 text-sm">{name}</span>{' '}
                <Badge variant={remoteStatusVariant(status)}>
                  {remoteStatusText(status)}
                </Badge>
              </ItemTitle>
            }
          >
            {note && <ItemDescription>{note}</ItemDescription>}
            {!online && (
              <p className="text-xs leading-4.5 text-muted-foreground">
                Saved details · Stale. This computer has not been verified
                online.
              </p>
            )}
            <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen}>
              <CollapsibleTrigger
                render={
                  <Button variant="ghost" size="sm" className="-ml-2 w-fit" />
                }
              >
                Details
              </CollapsibleTrigger>
              <CollapsibleContent>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 py-1 text-xs leading-4.5">
                  <dt className="text-muted-foreground">Address</dt>
                  <dd className="break-all font-mono">{remote.address}</dd>
                  <dt className="text-muted-foreground">Computer ID</dt>
                  <dd className="break-all font-mono">
                    {remote.environmentId}
                  </dd>
                  <dt className="text-muted-foreground">Porcelain version</dt>
                  <dd>
                    {online
                      ? (status.version ?? 'Not reported')
                      : 'Unavailable while this computer is not online'}
                  </dd>
                  {remote.deviceId && (
                    <>
                      <dt className="text-muted-foreground">
                        This app’s device ID
                      </dt>
                      <dd className="break-all font-mono">{remote.deviceId}</dd>
                    </>
                  )}
                </dl>
                <ConnectionHistory environmentId={remote.environmentId} />
              </CollapsibleContent>
            </Collapsible>
          </ComputerIdentity>
          {online && entry && (
            <Item>
              <ItemContent>
                <RemoteServiceUpdate connection={entry.connection} />
              </ItemContent>
            </Item>
          )}
          {!online && (
            <Item>
              <ItemContent>
                <ItemTitle>Pair again</ItemTitle>
                <ItemDescription>
                  On this computer, run porcelain pair. Return to Computers and
                  add the new link to replace this app’s saved connection.
                </ItemDescription>
              </ItemContent>
            </Item>
          )}
        </SettingsGroup>
      </SettingsSection>
      {online && entry && (
        <>
          <WaysIn connection={entry.connection} />
          <DevicesSettings connection={entry.connection} />
        </>
      )}
      <SavedWaysIn remote={remote} />
      <SettingsSection id="danger-zone" title="Danger zone">
        <SettingsGroup className="border-destructive/30">
          <Item>
            <ItemContent>
              <ItemTitle>Forget {name}</ItemTitle>
              <p className="text-xs/relaxed text-muted-foreground">
                Removes this computer from this app and ends this app’s access
                to it. Other devices keep their access.
              </p>
              {AsyncResult.isFailure(forget.result) && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {connectionErrorMessage(Cause.squash(forget.result.cause))}
                  </AlertDescription>
                </Alert>
              )}
            </ItemContent>
            <Button
              variant="destructive"
              className="shrink-0"
              disabled={forget.result.waiting}
              onClick={() => void forget.submit()}
            >
              {forget.result.waiting ? 'Forgetting…' : 'Forget on this app'}
            </Button>
          </Item>
        </SettingsGroup>
      </SettingsSection>
    </>
  );
}

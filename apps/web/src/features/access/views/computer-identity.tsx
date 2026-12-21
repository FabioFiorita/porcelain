import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { PencilIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Item, ItemActions, ItemContent } from '@/components/ui/item';
import { Alert, AlertDescription } from '@/components/ui/shadcn/alert';
import { Button } from '@/components/ui/button';
import {
  chosenEnvironmentIcon,
  connectionErrorMessage,
  environmentIcon,
} from '@porcelain/client/access/rules';
import type { Environment } from '@porcelain/client/access/rules';
import { type Connection } from '@/shared/workspace/connection';
import { usePairedAccess } from '../queries/share';
import { useSetEnvironmentIcon } from '../commands/share';
import { EnvironmentName } from './environment-name';
import { EnvironmentIconPicker } from './environment-icon-picker';

export function ComputerIdentity({
  editing,
  title,
  children,
}: {
  editing: { connection: Connection; environment: Environment } | undefined;
  title: ReactNode;
  children?: ReactNode;
}) {
  if (!editing)
    return (
      <Item>
        <ItemContent>
          {title}
          {children}
        </ItemContent>
      </Item>
    );
  return (
    <EditableIdentity {...editing} title={title}>
      {children}
    </EditableIdentity>
  );
}

function EditableIdentity({
  connection,
  environment,
  title,
  children,
}: {
  connection: Connection;
  environment: Environment;
  title: ReactNode;
  children?: ReactNode;
}) {
  const access = Option.getOrUndefined(
    AsyncResult.value(usePairedAccess(connection)),
  );
  const canEditIdentity = access?.canEditIdentity === true;
  const named = `${environment.custom}:${environment.name}`;
  const [renamingFrom, setRenamingFrom] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const renaming = renamingFrom === named;
  const [iconChange, setIcon] = useSetEnvironmentIcon(connection);

  return (
    <Item>
      <ItemContent>
        {title}
        {children}
        {access === null && (
          <p className="text-xs leading-4.5 text-muted-foreground">
            Renaming and changing the icon need sharing access on this computer.
          </p>
        )}
        {canEditIdentity && AsyncResult.isFailure(iconChange) && (
          <Alert variant="destructive" className="mt-2 max-w-160">
            <AlertDescription>
              {connectionErrorMessage(Cause.squash(iconChange.cause))}
            </AlertDescription>
          </Alert>
        )}
        {canEditIdentity && renaming && (
          <div className="mt-2">
            <EnvironmentName
              connection={connection}
              environment={environment}
              onCancel={() => setRenamingFrom(null)}
            />
          </div>
        )}
      </ItemContent>
      {canEditIdentity && !renaming && (
        <ItemActions>
          <span className="flex items-center gap-1 text-muted-foreground">
            <EnvironmentIconPicker
              icon={environmentIcon(environment)}
              pending={iconChange.waiting}
              onChange={(icon) => setIcon(chosenEnvironmentIcon(icon))}
            />
            <Button
              variant="ghost"
              size="sm"
              ref={
                returning
                  ? (element: HTMLButtonElement | null) => {
                      if (!element) return;
                      element.focus();
                      setReturning(false);
                    }
                  : undefined
              }
              onClick={() => {
                setReturning(true);
                setRenamingFrom(named);
              }}
            >
              <PencilIcon />
              Rename
            </Button>
          </span>
        </ItemActions>
      )}
    </Item>
  );
}

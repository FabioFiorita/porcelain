import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/shadcn/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription } from '@/components/ui/shadcn/field';
import { Input } from '@/components/ui/shadcn/input';
import { Label } from '@/components/ui/shadcn/label';
import { ENVIRONMENT_NAME_MAX_LENGTH } from '@/config/limits';
import { submitForm } from '@/shared/lib/submit-form';
import { useRenameEnvironment } from '../commands/share';
import {
  connectionErrorMessage,
  environmentNameForm,
} from '@porcelain/client/access/rules';
import type { Environment } from '@porcelain/client/access/rules';
import { type Connection } from '@/shared/workspace/connection';

export function EnvironmentName({
  connection,
  environment,
  onCancel,
}: {
  connection: Connection;
  environment: Environment;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focus] = useState(
    () => (element: HTMLInputElement | null) => element?.focus(),
  );
  const [renaming, rename] = useRenameEnvironment(connection);
  const { value, placeholder, unchanged, saved } = environmentNameForm(
    environment,
    draft,
  );
  return (
    <form
      className="flex max-w-160 flex-col gap-2"
      onSubmit={(event) => submitForm(event, async () => rename(saved))}
    >
      <Field>
        <Label htmlFor="environment-name">Name of this computer</Label>
        <div className="flex gap-2">
          <Input
            ref={focus}
            id="environment-name"
            className="min-w-0 flex-1"
            onKeyDown={(event) => {
              if (event.key === 'Escape') onCancel();
            }}
            placeholder={placeholder}
            maxLength={ENVIRONMENT_NAME_MAX_LENGTH}
            value={value}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={unchanged || renaming.waiting}
          >
            {renaming.waiting ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
        <FieldDescription>
          Paired devices show it so you know where they are connected. Leave it
          empty to use the host name.
        </FieldDescription>
      </Field>
      {AsyncResult.isFailure(renaming) && (
        <Alert variant="destructive">
          <AlertDescription>
            {connectionErrorMessage(Cause.squash(renaming.cause))}
          </AlertDescription>
        </Alert>
      )}
    </form>
  );
}

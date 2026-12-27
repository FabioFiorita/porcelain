import { useState } from 'react';
import { useAtomValue } from '@effect/atom-react';
import { useForm } from '@tanstack/react-form';
import { AsyncResult } from 'effect/reactivity';
import { Cause } from 'effect';
import {
  changeWriterProfile,
  readWalkthroughWriterSettings,
} from '@porcelain/client/projects';
import {
  newWriterProfile,
  type ChangeWriterProfile,
} from '@porcelain/client/projects/rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemContent,
  ItemActions,
  ItemTitle,
  ItemDescription,
} from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCommand } from '@/shared/lib/use-command';
import { submitForm } from '@/shared/lib/submit-form';
import { useProfileSave } from '../commands/walkthrough-writer';
import { PendingButton } from '@/shared/views/pending-button';
import type { Connection } from '@/shared/workspace/connection';

export function WriterProfiles({ connection }: { connection: Connection }) {
  const settings = useAtomValue(readWalkthroughWriterSettings(connection));
  const [result, change] = useCommand(changeWriterProfile(connection));
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string>();
  const save = useProfileSave(change, () => {
    setAdding(false);
    setRemoving(undefined);
  });
  if (!AsyncResult.isSuccess(settings) || !settings.value.profiles) return null;
  const error = AsyncResult.isFailure(result)
    ? Cause.squash(result.cause)
    : undefined;
  return (
    <>
      <Item>
        <ItemContent className="basis-72">
          <ItemTitle>Provider profiles</ItemTitle>
          <ItemDescription>
            Use a separate Claude or Codex account for a project’s walkthroughs,
            questions and commit drafts.
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button
            size="sm"
            variant="outline"
            disabled={adding || result.waiting}
            onClick={() => {
              setAdding(true);
              setRemoving(undefined);
            }}
          >
            Add profile
          </Button>
        </ItemActions>
        {adding && (
          <AddProfile
            pending={result.waiting}
            save={save}
            cancel={() => setAdding(false)}
          />
        )}
      </Item>
      {settings.value.profiles.map((profile) => {
        const available = settings.value.models.some(
          (model) => model.profile === profile.id,
        );
        return (
          <Item key={profile.id}>
            <ItemContent className="min-w-0 basis-60">
              <ItemTitle>{profile.name}</ItemTitle>
              <ItemDescription className="break-all">
                <span className="flex flex-wrap gap-x-3">
                  <span>{profile.home}</span>
                  <span>{profile.executable || profile.provider}</span>
                </span>
              </ItemDescription>
              {!available && (
                <ItemDescription>
                  Unavailable. Check the path and sign in on the connected
                  computer.
                </ItemDescription>
              )}
              {removing === profile.id && (
                <ItemDescription>
                  Projects using this profile will stop generating until you
                  choose another writer.
                </ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              {removing === profile.id ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={result.waiting}
                    onClick={() => setRemoving(undefined)}
                  >
                    Cancel
                  </Button>
                  <PendingButton
                    variant="destructive"
                    size="sm"
                    pending={result.waiting}
                    onClick={() =>
                      void save({ action: 'remove', id: profile.id })
                    }
                  >
                    Remove profile
                  </PendingButton>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={result.waiting}
                  onClick={() => {
                    setAdding(false);
                    setRemoving(profile.id);
                  }}
                >
                  Remove
                </Button>
              )}
            </ItemActions>
          </Item>
        );
      })}
      {error !== undefined && (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof Error
            ? error.message
            : 'Could not save the profile. Try again.'}
        </p>
      )}
    </>
  );
}

function AddProfile({
  save,
  cancel,
  pending,
}: {
  save: (input: ChangeWriterProfile) => Promise<void>;
  cancel: () => void;
  pending: boolean;
}) {
  const form = useForm({
    defaultValues: { provider: 'claude', name: '', home: '', executable: '' },
    onSubmit: ({ value }) => {
      const profile = newWriterProfile(value);
      if (profile) return save(profile);
    },
  });
  return (
    <form
      className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2"
      onSubmit={(event) => submitForm(event, () => form.handleSubmit())}
    >
      <form.Field name="name">
        {(field) => (
          <div className="grid gap-1">
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Work"
              maxLength={48}
            />
          </div>
        )}
      </form.Field>
      <form.Field name="provider">
        {(field) => (
          <div className="grid gap-1">
            <Label htmlFor="profile-provider">Provider</Label>
            <Select
              value={field.state.value}
              onValueChange={(value) => {
                if (value) field.handleChange(value);
              }}
            >
              <SelectTrigger id="profile-provider" className="w-full">
                <SelectValue>
                  {field.state.value === 'claude' ? 'Claude' : 'Codex'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="claude">Claude</SelectItem>
                <SelectItem value="codex">Codex</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </form.Field>
      <form.Field name="home">
        {(field) => (
          <div className="grid gap-1">
            <Label htmlFor="profile-home">Configuration directory</Label>
            <Input
              id="profile-home"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="~/.claude-work or ~/.codex-work"
            />
          </div>
        )}
      </form.Field>
      <form.Field name="executable">
        {(field) => (
          <div className="grid gap-1">
            <Label htmlFor="profile-command">Executable path (optional)</Label>
            <Input
              id="profile-command"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Default on the connected computer"
            />
          </div>
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values}>
        {(value) => (
          <>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Use a signed-in folder like ~/.{value.provider}-work. For a custom
              CLI, enter the full path to {value.provider} or a command starting
              with {value.provider}- on the connected computer’s PATH.
            </p>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={cancel}
              >
                Cancel
              </Button>
              <PendingButton
                type="submit"
                pending={pending}
                disabled={!newWriterProfile(value)}
              >
                Save profile
              </PendingButton>
            </div>
          </>
        )}
      </form.Subscribe>
    </form>
  );
}

import { PendingSpinner } from '@/shared/views/state-notice';
import { TruncatedText } from '@/shared/views/truncated-text';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ArrowUpIcon, FolderIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { connectionErrorMessage } from '@porcelain/client/access/rules';
import type { useProjectFolder } from '../queries/project-locations';
import { projectFolder } from '../store';
import { useAtomSet } from '@effect/atom-react';

export function ProjectFolderList({
  folder,
  directories,
  disabled,
}: {
  folder: ReturnType<typeof useProjectFolder>;
  directories: readonly { name: string; path: string }[];
  disabled: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <ScrollArea className="h-64" aria-label="Folders">
        <div className="flex flex-col p-1">
          <FolderEntries
            folder={folder}
            directories={directories}
            disabled={disabled}
          />
        </div>
      </ScrollArea>
    </div>
  );
}

function FolderEntries({
  folder,
  directories,
  disabled,
}: {
  folder: ReturnType<typeof useProjectFolder>;
  directories: readonly { name: string; path: string }[];
  disabled: boolean;
}) {
  const setPath = useAtomSet(projectFolder);
  const current = Option.getOrUndefined(AsyncResult.value(folder.value));
  if (AsyncResult.isInitial(folder.value))
    return (
      <p className="px-2 py-1.5">
        <PendingSpinner label="Reading folders" />
      </p>
    );
  if (AsyncResult.isFailure(folder.value))
    return (
      <div className="flex flex-col items-start gap-2 px-2 py-1.5">
        <p role="alert" className="text-xs text-destructive">
          {connectionErrorMessage(Cause.squash(folder.value.cause))}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={folder.refresh}
            disabled={disabled}
          >
            Try again
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setPath(undefined)}
            disabled={disabled}
          >
            Home folder
          </Button>
        </div>
      </div>
    );
  if (!current) return null;
  return (
    <>
      {current.parent && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          onClick={() => setPath(current.parent ?? undefined)}
          disabled={disabled}
        >
          <ArrowUpIcon data-icon="inline-start" />
          Up
        </Button>
      )}
      {directories.map((directory) => (
        <Button
          key={directory.path}
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          title={directory.path}
          onClick={() => setPath(directory.path)}
          disabled={disabled}
        >
          <FolderIcon data-icon="inline-start" />
          <TruncatedText text={directory.name} />
        </Button>
      ))}
      {directories.length === 0 && (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          {current.directories.length === 0
            ? 'No subfolders.'
            : 'No folder here matches that name.'}
        </p>
      )}
    </>
  );
}

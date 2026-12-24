import { useHotkey } from '@tanstack/react-hotkeys';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  hiddenPathFor,
  surfaceErrorMessage,
  type FilesScope,
} from '@porcelain/client/files/rules';
import { TEXT_SEARCH_MAX_LENGTH } from '@/config/limits';
import { useHiddenPaths } from '@/features/projects/index';
import { TruncatedText } from '@/shared/views/truncated-text';
import { PendingSpinner } from '@/shared/views/state-notice';
import type { Connection } from '@/shared/workspace/connection';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useTextSearch } from '../queries/text-search';
import {
  useFileNavigationState,
  useSearchDialog,
  useTextSearchQuery,
} from '../store';

type Props = {
  scope: FilesScope;
  connection: Connection;
  onOpen: (path: string, line: number) => void;
  bindPopup: (element: HTMLElement | null) => void;
};

export function FilesTextSearch(props: Props) {
  const { open, onOpenChange, toggle } = useSearchDialog('text');
  useHotkey(SHORTCUTS.findText, toggle);
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Find text in all files"
      description="Find text in the files of this worktree and open one at the matching line."
      className="sm:max-w-2xl"
    >
      <TextSearch {...props} />
    </CommandDialog>
  );
}

function TextSearch({ bindPopup, ...props }: Props) {
  const { close } = useSearchDialog('text');
  const { query, settledQuery, setQuery } = useTextSearchQuery();
  const text = query.trim() === '' ? '' : settledQuery.trim();
  return (
    <Command
      ref={bindPopup}
      filter={false}
      query={query}
      onQueryChange={setQuery}
      onEscape={close}
    >
      <CommandInput
        aria-label="Find text in all files"
        placeholder="Find text in all files"
        maxLength={TEXT_SEARCH_MAX_LENGTH}
        onFocus={(event) => event.currentTarget.select()}
      />
      {text === '' ? (
        <Note>Ignored, hidden and binary files are left out.</Note>
      ) : (
        <FoundText {...props} text={text} />
      )}
    </Command>
  );
}

function FoundText({
  scope,
  connection,
  text,
  onOpen,
}: Omit<Props, 'bindPopup'> & { text: string }) {
  const { close } = useSearchDialog('text');
  const search = useTextSearch(connection, scope, text);
  const hidden = useHiddenPaths(connection, scope.projectId);
  const { showHidden } = useFileNavigationState(
    `${connection.environmentId}:${scope.projectId}:${scope.worktreeId}`,
  ).state;
  const found = Option.getOrUndefined(AsyncResult.value(search.result));
  if (found === undefined)
    return (
      <Note>
        {AsyncResult.isFailure(search.result) ? (
          <span role="alert">
            {surfaceErrorMessage(undefined)}
            <Button
              variant="outline"
              size="xs"
              className="ml-2"
              onClick={() => search.refresh()}
            >
              Try again
            </Button>
          </span>
        ) : (
          <PendingSpinner label="Searching files" />
        )}
      </Note>
    );
  const files = found.files.filter(
    (file) => showHidden || hiddenPathFor(file.path, hidden) === null,
  );
  return (
    <>
      {files.length === 0 && <Note>No file contains that text.</Note>}
      <CommandList className="max-h-96">
        {files.map((file) => (
          <CommandGroup key={file.path} heading={file.path}>
            {file.lines.map((match) => (
              <TruncatedText
                key={match.line}
                text={match.text}
                className="font-mono"
                renderTrigger={(label) => (
                  <CommandItem
                    value={`${file.path}:${match.line}`}
                    aria-label={`${file.path}, line ${match.line}: ${match.text}`}
                    onSelect={() => {
                      close();
                      onOpen(file.path, match.line);
                    }}
                  >
                    <span className="w-8 shrink-0 text-right text-muted-foreground tabular-nums">
                      {match.line}
                    </span>
                    {label}
                  </CommandItem>
                )}
              >
                <Highlighted line={match.text} text={text} />
              </TruncatedText>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      {!found.complete && (
        <Note>Only the first matches are shown. Type more to narrow them.</Note>
      )}
    </>
  );
}

function Highlighted({ line, text }: { line: string; text: string }) {
  const start = line.toLowerCase().indexOf(text.toLowerCase());
  if (start === -1) return line;
  const end = start + text.length;
  return (
    <>
      {line.slice(0, start)}
      <mark className="rounded-xs bg-primary/20 text-inherit">
        {line.slice(start, end)}
      </mark>
      {line.slice(end)}
    </>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="p-3 text-xs text-muted-foreground">
      {children}
    </div>
  );
}

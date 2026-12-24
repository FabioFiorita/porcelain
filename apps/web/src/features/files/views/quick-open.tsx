import { PendingSpinner } from '@/shared/views/state-notice';
import { AsyncResult } from 'effect/reactivity';
import { Option } from 'effect';
import { FolderGitIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  hiddenPathFor,
  pinnedFileEntries,
  pinnedParentDirectories,
  quickOpenMatches,
  quickOpenPath,
  visibleFileTreePaths,
  type FilesScope,
} from '@porcelain/client/files/rules';
import { useWorktreePaths } from '../queries/paths';
import { useDirectories } from '../queries/directory';
import { useQuickOpenActions } from '../commands/quick-open';
import { useHotkey } from '@tanstack/react-hotkeys';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { type Connection } from '@/shared/workspace/connection';
import {
  useFilePreferencesRead,
  useWorktreeChoices,
} from '@/features/projects/index';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useFileNavigationState, useSearchDialog } from '../store';

type WorktreeChoices = readonly (Omit<
  ReturnType<typeof useWorktreeChoices>[number],
  'open'
> & { open: () => void })[];

const FILES_BEFORE_WORKTREES = 5;

type Props = {
  scope: FilesScope;
  connection: Connection;
  openFiles: readonly string[];
  onOpen: (path: string, line?: number) => void;
  bindPopup: (element: HTMLElement | null) => void;
};

export function FilesQuickOpen(props: Props) {
  const { open, onOpenChange, toggle } = useSearchDialog('files');
  useHotkey(SHORTCUTS.findFile, toggle);
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Find a file"
      description="Find a file by name or relative path, or another worktree by its branch, title or project."
    >
      <QuickOpen {...props} />
    </CommandDialog>
  );
}

function QuickOpen({ scope, connection, openFiles, onOpen, bindPopup }: Props) {
  const { close } = useSearchDialog('files');
  const { query, setQuery, select, leave } = useQuickOpenActions(
    onOpen,
    close,
  );
  const preferences = useFilePreferencesRead(connection, scope.projectId);
  const visibility = Option.getOrUndefined(
    AsyncResult.value(preferences.result),
  );
  const hidden = new Set(
    visibility?.preferences
      .filter((preference) => preference.hidden)
      .map((preference) => preference.path) ?? [],
  );
  const navigation = useFileNavigationState(
    `${connection.environmentId}:${scope.projectId}:${scope.worktreeId}`,
  );
  const showHidden = navigation.state.showHidden;
  const worktrees = useWorktreeChoices(query, scope.worktreeId).map(
    (choice) => ({
      ...choice,
      open: () => {
        leave();
        choice.open();
      },
    }),
  );
  return (
    <Command
      ref={bindPopup}
      filter={false}
      query={query}
      onQueryChange={setQuery}
      onEscape={close}
    >
      <CommandInput
        aria-label="Find a file by name"
        placeholder="Find a file or worktree"
        onFocus={(event) => event.currentTarget.select()}
      />
      {visibility === undefined && (
        <div className="p-3 text-xs text-muted-foreground">
          {AsyncResult.isFailure(preferences.result) ? (
            <>
              <span className="block">
                File visibility preferences could not be loaded.
              </span>
              <Button
                variant="outline"
                size="xs"
                className="mt-2"
                onClick={() => preferences.refresh()}
              >
                Try again
              </Button>
            </>
          ) : (
            <PendingSpinner label="Reading file visibility" />
          )}
        </div>
      )}
      {visibility !== undefined && query.trim() === '' && (
        <QuickOpenSuggestions
          scope={scope}
          connection={connection}
          worktrees={worktrees}
          openFiles={visibleFileTreePaths(openFiles, hidden, showHidden)}
          preferences={visibility.preferences.filter(
            (preference) =>
              showHidden || hiddenPathFor(preference.path, hidden) === null,
          )}
          onSelect={select}
        />
      )}
      {visibility !== undefined && query.trim() !== '' && (
        <QuickOpenSearch
          scope={scope}
          connection={connection}
          worktrees={worktrees}
          query={query}
          hidden={hidden}
          showHidden={showHidden}
          onSelect={select}
        />
      )}
    </Command>
  );
}

function QuickOpenSuggestions({
  scope,
  connection,
  worktrees,
  openFiles,
  preferences,
  onSelect,
}: {
  scope: FilesScope;
  connection: Connection;
  worktrees: WorktreeChoices;
  openFiles: readonly string[];
  preferences: Parameters<typeof pinnedParentDirectories>[0];
  onSelect: (path: string) => void;
}) {
  const pinned = preferences.filter((preference) => preference.pinned);
  const parents =
    pinned.length === 0 ? [] : ['', ...pinnedParentDirectories(pinned)];
  const directories = useDirectories(connection, scope, parents);
  const files = pinnedFileEntries(
    pinned.map(({ path }) => path),
    directories.states,
  )
    .filter((pin) => pin.state === 'resolved' && pin.entry.kind === 'file')
    .map(({ path }) => path);
  const suggestions = [...new Set([...openFiles, ...files])];
  return (
    <>
      <CommandList>
        <QuickOpenWorktrees worktrees={worktrees} />
        {suggestions.map((path) => (
          <QuickOpenItem key={path} path={path} onSelect={onSelect} />
        ))}
      </CommandList>
      {suggestions.length === 0 && worktrees.length === 0 && (
        <div className="p-3 text-xs text-muted-foreground">
          Type a file name or relative path.
        </div>
      )}
      {directories.states.some(
        (directory) => directory.status === 'unavailable',
      ) && (
        <div className="p-3 text-xs text-muted-foreground">
          Pinned files could not be loaded.
          <Button
            variant="outline"
            size="xs"
            className="ml-2"
            onClick={() => directories.retry()}
          >
            Try again
          </Button>
        </div>
      )}
    </>
  );
}

function QuickOpenSearch({
  scope,
  connection,
  worktrees,
  query,
  hidden,
  showHidden,
  onSelect,
}: {
  scope: FilesScope;
  connection: Connection;
  worktrees: WorktreeChoices;
  query: string;
  hidden: ReadonlySet<string>;
  showHidden: boolean;
  onSelect: (path: string) => void;
}) {
  const names = useWorktreePaths(connection, scope);
  const matches = quickOpenMatches(
    visibleFileTreePaths(
      Option.getOrUndefined(AsyncResult.value(names.result))?.paths ?? [],
      hidden,
      showHidden,
    ),
    query,
  );
  const explicit = quickOpenPath(query);
  const directPath =
    explicit !== null &&
    (showHidden || hiddenPathFor(explicit, hidden) === null) &&
    !matches.includes(explicit)
      ? explicit
      : null;
  return (
    <>
      {AsyncResult.isFailure(names.result) && (
        <div className="p-3 text-xs text-muted-foreground">
          <span className="block">Full file search could not be loaded.</span>
          <Button
            variant="outline"
            size="xs"
            className="mt-2"
            onClick={() => names.refresh()}
          >
            Try again
          </Button>
        </div>
      )}
      {AsyncResult.isInitial(names.result) && (
        <div className="p-3">
          <PendingSpinner label="Reading file names" />
        </div>
      )}
      {!AsyncResult.isInitial(names.result) &&
        !AsyncResult.isFailure(names.result) &&
        matches.length === 0 &&
        worktrees.length === 0 &&
        directPath === null && (
          <div className="p-3 text-xs text-muted-foreground">
            No file matches that name.
          </div>
        )}
      <CommandList>
        {directPath !== null && (
          <CommandItem value={directPath} onSelect={() => onSelect(directPath)}>
            Open path {directPath}
          </CommandItem>
        )}
        {matches.slice(0, FILES_BEFORE_WORKTREES).map((path) => (
          <QuickOpenItem key={path} path={path} onSelect={onSelect} />
        ))}
        {!AsyncResult.isInitial(names.result) && (
          <QuickOpenWorktrees worktrees={worktrees} />
        )}
        {matches.slice(FILES_BEFORE_WORKTREES).map((path) => (
          <QuickOpenItem key={path} path={path} onSelect={onSelect} />
        ))}
      </CommandList>
    </>
  );
}

function QuickOpenWorktrees({ worktrees }: { worktrees: WorktreeChoices }) {
  return worktrees.map(({ key, title, place, open }) => (
    <TruncatedText
      key={key}
      text={`${title} · ${place}`}
      className="min-w-0"
      renderTrigger={(label, clip) => (
        <CommandItem
          value={key}
          aria-label={`Worktree ${title}, ${place}`}
          onSelect={open}
        >
          <FolderGitIcon className="text-muted-foreground" />
          {label}
          {clip(place, 'shrink-[100] text-muted-foreground')}
        </CommandItem>
      )}
    >
      {title}
    </TruncatedText>
  ));
}

function QuickOpenItem({
  path,
  onSelect,
}: {
  path: string;
  onSelect: (path: string) => void;
}) {
  const separator = path.lastIndexOf('/') + 1;
  return (
    <TruncatedText
      text={path}
      className="min-w-0"
      renderTrigger={(label, clip) => (
        <CommandItem
          value={path}
          aria-label={path}
          onSelect={() => onSelect(path)}
        >
          {label}
          {separator > 0 &&
            clip(
              path.slice(0, separator - 1),
              'shrink-[100] text-muted-foreground',
            )}
        </CommandItem>
      )}
    >
      {path.slice(separator)}
    </TruncatedText>
  );
}

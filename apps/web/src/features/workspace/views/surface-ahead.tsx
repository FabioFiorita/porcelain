import { useAtomMount } from '@effect/atom-react';
import { AsyncResult } from 'effect/reactivity';
import { useDirectories } from '@/features/files/index';
import { useHistoryAhead } from '@/features/history/index';
import { useFilePreferencesRead } from '@/features/projects/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import type { Surface } from '@/shared/workspace/search';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import { surfaceEntry } from '../rules/documents';
import { readyEntryOwner } from '../store';

type Owner = { scope: ReviewScope; context: ConnectionContext };

export function SurfaceAhead({
  surface,
  ...owner
}: Owner & { surface: Surface | undefined }) {
  if (surface === 'files') return <FilesAhead {...owner} />;
  if (surface === 'history') return <HistoryAhead {...owner} />;
  return null;
}

function FilesAhead({ scope, context }: Owner) {
  const { connection } = context;
  const root = useDirectories(connection, scope, ['']);
  const { result } = useFilePreferencesRead(connection, scope.projectId);
  const ready = root.directories.length > 0 && AsyncResult.isSuccess(result);
  useAtomMount(readyEntryOwner(ready ? surfaceEntry('files') : undefined));
  return null;
}

function HistoryAhead({ scope, context }: Owner) {
  const ready = AsyncResult.isSuccess(
    useHistoryAhead(context.connection, scope),
  );
  useAtomMount(readyEntryOwner(ready ? surfaceEntry('history') : undefined));
  return null;
}

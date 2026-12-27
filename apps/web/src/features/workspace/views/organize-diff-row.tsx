import { ListTreeIcon } from 'lucide-react';
import type {
  BranchChangeItem,
  ReviewScope,
} from '@porcelain/client/changes/rules';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { TruncatedText } from '@/shared/views/truncated-text';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { useOrganizeDiff } from '../commands/organize-diff';
import { entryKey, type OpenDocument, ORGANIZED } from '../rules/documents';
import { filesToLookAt, organizedGroups } from '../rules/organized-diff';
import { SidebarDocumentRow } from './sidebar-section';

export function OrganizeDiffRow({
  scope,
  context,
  base,
  items,
  activeEntry,
  onOpen,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  base: string;
  items: readonly BranchChangeItem[];
  activeEntry: string | undefined;
  onOpen: OpenDocument;
}) {
  const { organized, working, organize, ready, missing } = useOrganizeDiff(
    scope,
    context,
    base,
  );
  const open = () => onOpen(ORGANIZED);
  if (organized && !working) {
    const look = filesToLookAt(organizedGroups(organized, items));
    return (
      <SidebarDocumentRow
        label="Organized diff"
        active={activeEntry === entryKey(ORGANIZED)}
        onOpen={open}
      >
        <ListTreeIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <TruncatedText className="min-w-0 flex-1" text="Organized diff" />
        <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
          {`${look} to look at`}
        </span>
      </SidebarDocumentRow>
    );
  }
  return (
    <Button
      variant="outline"
      size="sm"
      className="mb-1.5 w-full"
      disabled={!ready || working}
      focusableWhenDisabled
      aria-busy={working}
      title={
        missing
          ? 'Install the Claude or Codex command line tool to organize a diff'
          : undefined
      }
      onClick={() => {
        open();
        void organize();
      }}
    >
      {working ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <ListTreeIcon data-icon="inline-start" />
      )}
      {working ? 'Organizing the diff' : 'Organize the diff'}
    </Button>
  );
}

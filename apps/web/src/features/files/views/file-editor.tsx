import { useHotkey } from '@tanstack/react-hotkeys';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { CheckIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/shared/views/notify';
import type { FileDraftHandle } from '@porcelain/client/files';
import type { FileDraftState } from '@porcelain/client/files';
import { fileDraftSaving } from '@/features/files/commands/edit-file';
import { fileErrorMessage } from '@porcelain/client/files/rules';
import { usePierreFileEditor } from '../adapters/pierre-file-editor';

function FileEditor({
  owner,
  path,
  draft,
  state,
  active,
  writeBlock,
  changed,
  diskFingerprint,
  onDone,
  onDiscard,
  renderToolbar,
}: {
  owner: string;
  path: string;
  draft: FileDraftHandle;
  state: FileDraftState;
  active: boolean;
  writeBlock?: string | undefined;
  changed: boolean;
  diskFingerprint: string | undefined;
  onDone: () => void;
  onDiscard: () => void;
  renderToolbar?: (controls: ReactNode) => ReactNode;
}) {
  const changedOnDisk = draft.blocked;
  const [doneButton, setDoneButton] = useState<HTMLButtonElement | null>(null);
  const { copyDraft, save, saveOver, done, discard, notifyUnsaved } =
    fileDraftSaving(owner, draft, notify);
  const { initialText, attach } = usePierreFileEditor(
    owner,
    path,
    state.text,
    draft,
    notifyUnsaved,
    () => doneButton?.focus(),
  );
  const label = saveLabel(state, changedOnDisk, initialText);
  const controls = (
    <>
      <span className="flex flex-col text-right text-xs leading-tight text-muted-foreground">
        <span role="status">
          {writeBlock && state.text !== state.savedText
            ? 'Unsaved changes'
            : label}
        </span>
        <span>Esc leaves the editor</span>
      </span>
      <Button
        ref={setDoneButton}
        size="sm"
        disabled={changedOnDisk || Boolean(writeBlock)}
        focusableWhenDisabled
        aria-description={writeBlock}
        onClick={() => void done(onDone)}
      >
        <CheckIcon className="size-3.5" />
        Done
      </Button>
    </>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {active && (
        <SaveShortcut
          onSave={() => {
            if (!writeBlock) void save();
          }}
        />
      )}
      {renderToolbar?.(controls)}
      {changed && (
        <p className="border-b bg-graph-4/10 px-3.5 py-1.5 text-xs text-graph-4">
          This file has uncommitted changes. What you save is added to them.
        </p>
      )}
      {state.error !== null && state.error !== undefined && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b px-3.5 py-2 text-xs text-destructive"
        >
          <span className="min-w-48 flex-1">
            {changedOnDisk
              ? 'The file changed on disk since you opened it. Saving yours replaces that change.'
              : sentence(fileErrorMessage(state.error))}{' '}
            Your draft is kept here.
          </span>
          <Button size="xs" variant="outline" onClick={copyDraft}>
            Copy draft
          </Button>
          {changedOnDisk ? (
            <Button
              size="xs"
              variant="outline"
              disabled={Boolean(writeBlock) || !diskFingerprint}
              aria-description={writeBlock}
              onClick={() => {
                if (diskFingerprint) void saveOver(diskFingerprint);
              }}
            >
              Save mine
            </Button>
          ) : (
            <Button
              size="xs"
              variant="outline"
              disabled={Boolean(writeBlock)}
              aria-description={writeBlock}
              onClick={() => void save()}
            >
              Retry save
            </Button>
          )}
          <Button size="xs" variant="ghost" onClick={() => discard(onDiscard)}>
            {changedOnDisk ? 'Reload' : 'Discard draft and reload'}
          </Button>
        </div>
      )}
      <div ref={attach} className="min-h-0 flex-1 overflow-auto" />
    </div>
  );
}
export default FileEditor;

function saveLabel(
  state: FileDraftState,
  changedOnDisk: boolean,
  initialText: string,
) {
  if (changedOnDisk) return 'Not saving: changed on disk';
  if (state.error) return 'Not saved';
  if (state.saving) return 'Saving…';
  if (state.text !== state.savedText) return 'Unsaved changes';
  if (state.text === initialText) return 'Saves as you pause';
  return 'Saved';
}

function SaveShortcut({ onSave }: { onSave: () => void }) {
  useHotkey(SHORTCUTS.saveFile, onSave, { ignoreInputs: false });
  return null;
}

function sentence(text: string) {
  return /[.!?]$/.test(text.trim()) ? text : `${text.trim()}.`;
}

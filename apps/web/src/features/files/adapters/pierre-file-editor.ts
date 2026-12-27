import { Effect } from 'effect';
import { Virtualizer, VirtualizedFile } from '@pierre/diffs';
import { Editor } from '@pierre/diffs/edit';
import { useAtomValue } from '@effect/atom-react';
import type { FileDraftHandle } from '@porcelain/client/files';
import {
  preferenceValues,
  resolvedAppearance,
} from '@/features/preferences/index';
import { createPierreFileOptions } from '@/shared/lib/pierre';
import { atomRegistry } from '@/shared/store';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { editorFile, clearEditorFile } from '../store';

export function usePierreFileEditor(
  owner: string,
  path: string,
  initialText: string,
  draft: FileDraftHandle,
  onUnsaved: (path: string) => void,
  onLeave: () => void,
) {
  const session = editorFile(draft, owner, path, initialText);
  const registry = useAtomValue(atomRegistry);
  function attach(host: HTMLDivElement | null) {
    if (!host) return;
    const content = document.createElement('div');
    host.append(content);
    const virtualizer = new Virtualizer();
    virtualizer.setup(host, content);
    const options = () => ({
      ...createPierreFileOptions(registry.get(resolvedAppearance), {
        overflow: registry.get(preferenceValues).lineOverflow,
      }),
      onEditChange: ({
        file,
        editor,
      }: {
        file: { contents: string };
        editor: Pick<Editor<'file'>, 'getEditState'>;
      }) => {
        const takenFromDisk = file.contents === draft.state.value.text;
        if (takenFromDisk) editor.getEditState()?.document?.clearHistory();
        else Effect.runFork(draft.change(file.contents));
      },
      onEditComplete: () => 'reject' as const,
    });
    const file = new VirtualizedFile(options(), virtualizer);
    file.render({ file: session.file, containerWrapper: content });
    const editor = new Editor('file', {
      onAttach(editor) {
        if (!host.matches(':focus-within'))
          editor.focus({ lineNumber: 1, character: 0 });
      },
      onBlur() {
        if (!draft.state.value.error) Effect.runFork(draft.save());
      },
    });
    draft.attachEditor(owner);
    editor.edit(file);
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key !== SHORTCUTS.leaveEditor ||
        event.isComposing ||
        event.repeat
      )
        return;
      const target = event.composedPath()[0];
      if (!(target instanceof HTMLElement)) return;
      const root = target.getRootNode();
      if (!(root instanceof ShadowRoot)) return;
      const closeSearch = root.querySelector<HTMLButtonElement>(
        '[data-search-close]',
      );
      const { selections } = editor.getViewState();
      if (
        !closeSearch &&
        (!target.isContentEditable ||
          selections?.length !== 1 ||
          selections[0]?.direction !== 0)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (closeSearch) {
        closeSearch.click();
        editor.focus({ preventScroll: true });
      } else onLeave();
    };
    host.addEventListener('keydown', handleEscape, true);
    const update = () => {
      file.setOptions(options());
      file.rerender();
    };
    const unsubscribePreferences = registry.subscribe(preferenceValues, update);
    const unsubscribeTheme = registry.subscribe(resolvedAppearance, update);
    const unsubscribeDraft = draft.state.subscribe((state) => {
      if (
        state.text !== state.savedText ||
        state.text === session.file.contents
      )
        return;
      session.file = { name: path, contents: state.text };
      if (state.text !== editor.getText()) session.initialText = state.text;
      file.render({ file: session.file, containerWrapper: content });
    });
    return () => {
      host.removeEventListener('keydown', handleEscape, true);
      unsubscribePreferences();
      unsubscribeTheme();
      unsubscribeDraft();
      editor.cleanUp('discard');
      file.cleanUp();
      virtualizer.cleanUp();
      content.remove();
      Effect.runFork(
        draft.finishEditing(
          owner,
          () => onUnsaved(path),
          () => clearEditorFile(draft, owner, session),
        ),
      );
    };
  }
  return { initialText: session.initialText, attach };
}

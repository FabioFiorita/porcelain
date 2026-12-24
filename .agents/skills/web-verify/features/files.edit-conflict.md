# files.edit-conflict

Saving an edit to a file that changed on disk since the editor opened is refused by the server (409 `content_changed`): the editor says so, keeps the draft, disables Done, and the disk keeps the other writer's text.

## How to get to it (user POV)

- Review → Files → right-click a changed file → Open file → Edit, while another writer (an agent, a shell) changes the file on disk, then any save: Done, `Mod+S`, the 3 second autosave, closing the tab, or leaving the editor.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

None before driving. Write the file on disk after Edit opened and before the save.

`files-edit-conflict.test.tsx` edits README.md, rewrites it on disk, presses Done and checks the refusal, one write and both texts, then saves with "Save mine". `access-disconnect.e2e.ts` presses Reload.

Not in the tests:

- The alert goes on: "Saving yours replaces that change. Your draft is kept here."
- The alert offers "Copy draft", "Save mine" and "Reload", and no "Retry save".
- If the file changed once more before `Save mine`, the alert returns and the disk keeps that text.

### Observable proof

Record the alert/disabled Done, one 409 write and disk retaining the outside text.

## Gotchas

- Write disk after Edit and before save; earlier writes become the editor baseline. After refusal, Done/Mod+S/autosave send no more requests until Save mine or Reload; record exactly one POST.
- Persisted tabs can make controls ambiguous. Reset the layout/instance, and restore README after the run.

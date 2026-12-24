# git-actions.commit-draft

Without a coding CLI on the server, the Commit dialog says no model is available, keeps drafting and groups disabled, and a message typed by hand still commits.

## How to get to it (user POV)

- Group "Git controls" → button "Commit" → dialog "Commit changes": button "Generate with AI" and the line "No coding CLI available.".
- Group "Git controls" → button "Git actions" → menuitem "Commit… Commit selected files" (name `/^Commit…/`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

`git-actions-commit-draft.test.tsx` checks the dialog without a coding CLI and commits a typed message, with the button and with Mod+Enter.

### Observable proof

Read empty model list/200, disabled Generate with "No coding CLI available.", then successful typed commit on disk; action POST answers 200.

## Gotchas

- Run before adding a coding CLI. Model availability is cached for 60 seconds; a full reload refreshes it.
- Successful commit leaves a clean tree/disabled Commit; write a change before repeating.

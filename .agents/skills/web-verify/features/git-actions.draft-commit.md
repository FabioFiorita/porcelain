# git-actions.draft-commit

With a coding CLI on the server, the Commit dialog drafts the message (Generate with AI) or a sequence of commits (Use groups) with the chosen model and commits what was drafted; the server refuses a commit the worktree moved past since the draft, and refuses a draft that leaves a selected file out. With no saved model choice, Codex defaults to an available Luna model and Claude defaults to Haiku. An available explicit choice is preserved.

## How to get to it (user POV)

- Group "Git controls" → button "Commit" → dialog "Commit changes" → select "Commit model" (options grouped by provider, starting on the provider that writes this project's Walkthrough; with the fake `claude`: "Sonnet", "Haiku") → button "Generate with AI" → button "Commit selected files".
- Same dialog → tab "Use groups" → button "Generate with AI" → button "Commit groups in order".
- An empty or whitespace-only Message disables Commit with a visible reason. The keyboard submit never generates a message. Generate with AI discloses the chosen model and coding CLI, fills the editable field, and leaves committing to a separate click.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Required instance mode: `--coding-tool`.

### Setup

`start --coding-tool` puts the kit's fake `claude` on the server's PATH, without it the dialog shows "No coding CLI available.", hides "Commit model" and "Use groups", and nothing below is available. The fake drafts fixed answers: the message "Explain the change to review in the README" (paths README.md), and the groups "Explain the change to review in the README" (README.md) then "Add notes for the reviewer" (NOTES.md). It serves only the models sonnet and haiku.

`git-actions-draft-commit.test.tsx` drafts with a chosen model and commits, drafts groups and commits them in order, refuses a commit the worktree moved past until every selected file is covered, and commits an edited message without the excluded file. It also covers an empty message and no selected file.

The groups need README.md and NOTES.md changed:

```sh
git -C "$REPO" add --all && git -C "$REPO" -c user.name='Porcelain Verification' -c user.email=verify@example.invalid commit -m "Commit the sample change first"
printf 'README.md drafted in groups\n' > "$REPO/README.md"
printf 'NOTES.md drafted in groups\n' > "$REPO/NOTES.md"
```

Not in the test: while a draft is written, Generate reads "Generating…" and the submit keeps its label, disabled. In groups the status reads "Proposing commits…", each file has a combobox "Commit for <file>" set to its commit, and there is a button "Add group". In a single commit, an unchecked file reads "Excluded" and the count reads "Files (1 of 2)".

### Observable proof

Read drafted commit order from Git; refused/uncovered drafts leave history unchanged. Draft POST answers 200 or 422 for uncovered files.

## Gotchas

- If the coding CLI offers models without an automatic default, "Commit model" shows "Choose a model" and Generate stays disabled until a model is selected. Model loading or a failed catalogue read still allows a typed manual commit.
- Requires --coding-tool. Commit model is a combobox with labelled options/provider groups; both fixture models draft the same text.
- The groups need README and NOTES changed because the fixture proposes NOTES. Wait for watcher updates before opening: the dialog captures that file set.
- Generating… must finish and Message fill before submit. Each journey commits; use fresh setup for each.

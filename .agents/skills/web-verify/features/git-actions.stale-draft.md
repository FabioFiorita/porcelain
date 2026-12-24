# git-actions.stale-draft

A drafted message or group whose files no longer match what the dialog looked at is flagged stale and blocks the commit until it is generated again, so a commit never pairs a draft with content it did not describe.

## How to get to it (user POV)

- Group "Git controls" → button "Commit" → button "Generate with AI" (or tab "Use groups" then Generate with AI) → a file changes on disk → button "Commit selected files" (refused) → button "Look again".
- The stale alert reads "The worktree changed since this draft was proposed. Generate it again before committing."

## Driving it with browser

Preconditions: [surface baseline](README.md).

Required instance mode: `--coding-tool`.

### Setup

Every journey drafts with the coding CLI: `start --coding-tool` puts the kit's fake `claude` on the server's PATH. The fake drafts the message "Explain the change to review in the README" and the groups "Explain the change to review in the README" (README.md), "Add notes for the reviewer" (NOTES.md).

Below, STALE means the alert "The worktree changed since this draft was proposed. Generate it again before committing."

`git-actions-stale-draft.test.tsx` covers a draft the worktree moved past, content that changed between opening the dialog and drafting, and a later group whose file changed. For the groups, set up README.md and NOTES.md as in [git-actions.draft-commit](git-actions.draft-commit.md).

### Observable proof

STALE blocks commit until regeneration. Read unchanged Git after refusal and final ordered subjects after success; record draft/action POSTs.

## Gotchas

- Requires --coding-tool. Make staleness writes while the dialog is open, after its initial file/fingerprint read.
- Groups mode has both tab and button Single commit; distinguish roles. Each case commits and needs fresh setup.

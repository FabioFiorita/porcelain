---
screen: /walkthrough-step
selectors:
  - 'Step'
  - 'Previous step'
  - 'Next step'
  - 'Continue'
  - 'Back to all steps'
  - 'In this change'
  - 'Mark decided'
  - 'Undo'
  - 'Comment'
  - 'Copy'
  - 'Ask'
  - 'Add to review'
  - 'Added to the review'
  - 'The walkthrough changed since this step opened.'
  - 'Open walkthrough'
  - 'Another worktree is selected now.'
tests:
  - packages/client/src/features/walkthroughs/rules/walkthrough.spec.ts
  - packages/client/src/features/walkthroughs/rules/review-progress.spec.ts
  - packages/client/src/features/walkthroughs/rules/line-questions.spec.ts
  - apps/mobile/spec/screens/walkthrough.spec.tsx
api:
  - GET /api/worktrees/:worktreeId/walkthrough
  - GET /api/worktrees/:worktreeId/walkthrough/:runId/assets/:assetId
  - GET /api/worktrees/:worktreeId/walkthrough/:runId/conversations
  - POST /api/worktrees/:worktreeId/walkthrough/:runId/conversations/messages
  - PUT /api/worktrees/:worktreeId/walkthrough/:runId/steps/:step/decision
  - POST /api/worktrees/:worktreeId/comments
---

# reviews.walkthrough-step

One step of the Walkthrough: its title, a sentence or two, a warning or one line naming your call, pictures, the code worth reading with the writer's notes under their lines, the call itself, the step's other files, and questions. The button at the end marks the step's files reviewed and opens the next step.

## How to get to it (user POV)

- [Walkthrough](reviews.walkthrough-page.md) → a step row, Start, or "Continue with step N"; also Open step N on a pull request that waits for a call. Native Back returns to the list. On a wide tablet the step sits beside the list instead.
- The title bar reads "Step N of M" with Previous step and Next step.
- Each excerpt is headed by its file and lines, which open the file, and a circle that marks it reviewed ("Mark <path> reviewed" / "Unmark <path> reviewed"). Selecting lines offers Comment, as in any diff. Questions asked on lines from the browser show under those lines.
- The other files sit in rows under the writer's note; a row opens the file's diff.
- Tapping a picture opens [the screenshot](reviews.walkthrough-screenshot.md). Comment opens [the comment sheet](reviews.comment.md). Copy copies the same Markdown as the web's step copy.

## Driving it with agent-device

Preconditions: [reviews.walkthrough-page](reviews.walkthrough-page.md) after `$C walkthrough sample`.

1. Open step 1. Expect "Step 1 of 2", the call "Should an empty search show every note?" with two options, and `search.ts` with one note under line 2. Previous step is disabled.
2. Choose Show no notes: "Decided: Show no notes" with Undo and "Needs a new commit: this change does not do this yet.", and Merge keeps waiting. Undo restores the choices. With writes blocked (a revoked or offline computer) the buttons are disabled, and the button at the end only says Continue and marks nothing.
3. Press "Mark 1 file reviewed": step 2 opens at its top. Press Previous step: the button now reads Continue.
4. Step 2 has two pictures, one excerpt and two files. Mark one file by its circle; the end button counts one less.
5. Type a question and press Ask: the question, a `spinner`, then the answer with Add to review. Add to review → "Added to the review", and the list's draft count grows.
6. On the last step the button returns to the list, whose count is complete.
7. Write a new walkthrough with fewer steps while a later step is open: "The walkthrough changed since this step opened." with Open walkthrough, which returns to the page.

## Gotchas

- Marks follow the default base, like See every changed file, and cover the committed and uncommitted parts of a file together.
- Asking about chosen lines is in the browser only; on a phone or tablet the question goes to the step.

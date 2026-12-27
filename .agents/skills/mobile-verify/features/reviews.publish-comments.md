---
screen: /publish-comments
selectors:
  - 'Publish review'
  - 'Nothing is posted until you publish.'
  - 'Review on the pull request'
  - 'Preview review'
  - 'Send to an agent'
  - 'Continue'
  - 'Approve'
  - 'Request changes'
  - 'Copy Markdown'
  - 'Share'
  - 'Copied comments'
  - 'These drafts will be posted as one review if they are still open.'
  - 'Summary'
  - 'Post review'
  - 'Discard my changes'
  - 'Back'
  - 'Review posted'
  - 'Pull request approved'
  - 'Changes requested'
  - 'Open on GitHub'
  - 'Comments could not be read.'
tests:
  - packages/client/src/features/comments/rules/comments.spec.ts
  - apps/mobile/src/shared/application/notice.spec.ts
  - apps/mobile/src/shared/adapters/demo-transport.spec.ts
api:
  - GET /api/worktrees/:worktreeId/comments
  - PATCH /api/worktrees/:worktreeId/comments/:commentId
  - DELETE /api/worktrees/:worktreeId/comments/:commentId
  - GET /api/worktrees/:worktreeId/comments/review
  - POST /api/worktrees/:worktreeId/comments/review
---

# reviews.publish-comments

The open draft comments of a worktree, each with its anchor, and two ways out: post them as one pull request review (preview first, edit each body, then Post review) or send them to an agent as Markdown, copied or through the system share sheet. It follows the web's comments dialog; Share is the phone's own.

## How to get to it (user POV)

- [Walkthrough](reviews.walkthrough-page.md) → the draft comments below the steps → Publish review (or Show once everything is posted).
- Pull request → Merge → Review (no drafts, someone else's open pull request) or Publish review.
- Close returns to the page; Back inside the review returns to the drafts.

## Driving it with agent-device

Preconditions: [reviews.walkthrough-page](reviews.walkthrough-page.md) with at least one draft (see [reviews.comment](reviews.comment.md)), or the bundled demo.

1. The sheet reads "N draft comments on <branch> at <sha>. Nothing is posted until you publish.", lists each draft with its anchor label, Edit comment and Delete comment, then the two ways out. Edit comment turns that card into the comment form in place (Save, Delete comment); Save returns to the card with the new text.
2. Copy Markdown: the clipboard holds the server's Markdown (each anchor, its text and the head commit). On Android 13 and later the system confirms the copy; elsewhere Porcelain shows "Copied comments" (title only). Share opens the system share sheet with the same Markdown; closing it changes nothing.
3. While Preview review or Continue waits for GitHub, the line under "Review on the pull request" reads "Reading the pull request from GitHub…". Without a pull request (fixture or demo) it then becomes "This branch has no open pull request. Push it and open one, or copy the comments for an agent."
4. With a pull request on GitHub: Preview review shows "Review on #N · <title>", an optional Summary, "On their lines · n" and "In the review body · n", each body editable. Comments on a blank line in a hunk, or a range spanning one, appear under "On their lines". Post review stays disabled while any body is empty; posting shows "Review posted" with Open on GitHub and the included drafts turn into posted comments. Posting uses the confirmed text and current placement of the previewed drafts that are still open. A changed destination is refused. If the connected computer rejects the post with 401 and another saved connection still answers, the confirmation names both, for example “This computer refused the saved LAN connection, but Tailscale still answers. Try again.”, and the next Post review goes over that connection. When no other saved connection answers it says “This computer refused the saved LAN connection. Pair it again.”, and when every saved connection is refused it says “This computer no longer accepts the saved connections. Pair it again.” Back remains available and the drafts stay saved. When Porcelain refuses the post before it reaches GitHub (an invalid request, a refused origin with its reason, a missing review route or an oversized review), the confirmation starts “Porcelain did not send this review to GitHub” and offers no Open pull request. A post cut off before its answer (timeout, lost connection, server error) says GitHub may have received the review, beside Open pull request.

5. The review step offers Comment, Approve and Request changes and always starts on Comment; the line below says what will happen and to which commit. On your own pull request only Comment is possible, so there is no choice. When the worktree is not at the pull request's latest commit, Approve and Request changes are disabled and the line names both commits. Approve needs nothing typed; Request changes needs a summary or a comment. If the pull request gets a new commit after the preview, or this account already gave the same decision on that commit, nothing is sent and the text stays. Never approve or request changes on a real pull request from a verification run: use a stand-in `gh` like the one in `apps/server/spec/integration/comments.integration.ts`.

## Gotchas

- On the review form, a typed summary or an edited comment body is kept on the phone until the review is posted or Discard my changes is pressed. While Post review is in flight, swipe-down, Close and Back are held until it finishes.
- Comments that were started and not saved are listed first, under Unfinished, each in its own form.

- Posting needs a real GitHub pull request and gh on the connected computer; the fixture's fake GitHub does not answer the review preview.
- Editing here happens in place, so the sheet never stacks a second sheet.

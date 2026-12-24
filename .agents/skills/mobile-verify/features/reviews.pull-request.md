---
screen: /pull-request
selectors:
  - 'Open on GitHub'
  - 'Read pull request again'
  - 'The pull request could not be read.'
  - 'Merge'
  - 'Nothing on GitHub blocks the merge.'
  - 'Checks'
  - 'Re-run failed jobs'
  - 'Re-run this job'
  - 'Full log'
  - 'Copy'
  - 'Description'
  - 'Conversation'
  - 'Comment on GitHub'
  - 'Try again'
  - 'spinner'
  - 'Archive'
  - 'Image unavailable'
tests:
  - apps/mobile/src/features/workspace/rules/pull-request-checks.spec.ts
  - apps/mobile/src/shared/application/notice.spec.ts
  - apps/mobile/src/shared/adapters/demo-transport.spec.ts
  - packages/client/src/features/projects/rules/pull-request.spec.ts
  - packages/client/src/features/projects/commands/pull-requests.spec.ts
  - packages/client/src/features/projects/rules/pull-request-checks.spec.ts
api:
  - GET /api/projects/:projectId/pull-requests/:number
  - GET /api/projects/:projectId/pull-requests/:number/status
  - GET /api/projects/:projectId/pull-requests/:number/jobs/:jobId/log
  - GET /api/projects/:projectId/pull-requests/:number/artifacts
  - POST /api/projects/:projectId/pull-requests/:number/rerun
  - POST /api/projects/:projectId/pull-requests/:number/comments
  - POST /api/projects/:projectId/pull-requests/:number/archive
  - GET /api/worktrees/:worktreeId/comments
---

# reviews.pull-request

A pull request reads as one page scoped to its project, number and computer, matching the web's pull request page inside the native bars: header, Merge, Checks, Description and Conversation, with Open on GitHub in the top bar. Status polls only while the screen is focused and the app is in the foreground.

## How to get to it (user POV)

- Changes tab → Pull request #n row (shown when the worktree's branch has a pull request). Back returns to Changes.
- Worktree drawer → a worktree's PR number, the Pull request row on Changes, or Open #n at the end of the Walkthrough.

## Driving it with agent-device

Preconditions: [surface baseline](README.md). Run `$C walkthrough sample` for branch `walkthrough-sample` with a ready Walkthrough on pull request #423 (origin `example/sample`). Its `gh` answers only a bare pull request; checks with steps and logs, reviews, merge and re-run need a `gh` on the sandbox's `bin` folder (the server manifest's `bin`, under `fixtures.projectHome`) that answers `gh api` for `repos/example/sample/pulls/423`, its status GraphQL, `actions/jobs/:id/logs`, re-runs, merge and issue comments for that branch and head. Install it after `$C walkthrough sample`, which writes its own `gh` into the same folder. The bundled demo answers the same page without a server: Settings → Try the demo → Changes → Pull request #7.

1. Header: `#n` and title, the state badge (Open, Draft, Merged, Closed), author, `base ← head`, updated time and labels.
2. Merge: the heading shows `No conflicts`/`Conflicts`/`Not known yet` and the short head. Each blocker is one line with its state icon: failed checks name their failing step and `· required`, a running check its step, conflicts, behind base, review required, changes requested, a branch rule. `Nothing on GitHub blocks the merge.` when none. With the pull request's branch selected as the worktree and a Walkthrough at the same head, an undecided call adds `Your call in Walkthrough step n is not decided yet. Merge waits for it.` and a call decided against the change adds `Your call in Walkthrough step n needs a new commit. Merge waits for it.`, each with Open step n, which pushes that step inside the current tab so Back returns to the pull request. A Walkthrough at another head adds the covers/at line with Open Walkthrough, which selects the Walkthrough tab and shows its overview, as re-tapping the tab does. Draft comments on the branch add `n draft comments are not published yet.` with Publish review. Uncommitted work never blocks. Merge is disabled while anything blocks, reviews included, drawn as a muted bordered button at full opacity, with the shared reason beside it (`Merge waits for: 2 checks failing, review required, 1 decision open.`, the same list as the Walkthrough's status line). With checks passing and every call decided, `review required` alone still holds it (`Merge waits for: review required.`); it opens the [Merge sheet](reviews.merge-pull-request.md). A merged or closed pull request says so and offers Archive ([archive](projects.archive-pull-request.md)).
3. Checks: counts (failed, running, passed, skipped; zeros are left out), then one card per workflow run (`run n`) with failed and running jobs first and the rest folded under one row, `n passed, m skipped`. Tap a job: its steps with durations; the failing step opens a list with one row per failure (`n failures`, title, file and line; tap a row for its original error, a single one starts open), Copy, and `Show the log`, which switches to `Step n, m lines` with Copy (notification `Copied the log lines`), Show the failures and Full log. A log that names no failure opens on its lines. A missing log explains why with Full log and annotations. External checks show their summary. Re-run failed jobs (per run) starts at once; Re-run this job asks first when it would re-run finished sibling jobs. A refusal reason (not Actions, no permission, run still busy, not open) shows under the disabled button. After a re-run the job shows `Re-run requested` until GitHub reports it running.
4. Artifacts lists the Markdown and HTML documents attached to the pull request on GitHub, with who updated each, when, and `Made for an older commit, <sha>` when it describes another commit. Without artifacts the section is absent. A row opens [the artifact](reviews.pull-request-artifact.md).
5. Description renders Markdown text (headings, lists, code, links; images as links). Conversation lists comments and reviews with their review comments nested, each with its GitHub link; comments of a resolved thread fold under their review as `N resolved comments on <file>`, and `Older comments and reviews are on GitHub.` sits above the first entry when GitHub has more than the newest 50 of either; Comment on GitHub posts a comment (notification `Commented on #n`), and a refusal shows under the composer. Typed text stays when the page refreshes, when GitHub refuses it and after leaving the page; posting it clears it. When a later read fails, the page stays with `Showing the last read.`, the reason and Try again above the composer.
6. Leave the screen or background the app: the server's call log shows status reads stop; return and one read happens at once.

Verify loading (one delayed spinner), missing PR, rate limit and disconnected states, then retry after recovery. Verify an Android phone and a tablet in landscape and portrait (one column, capped width). Report iOS proof separately.

To check comment refusal, have the fake serve the same PR number from two repositories. Type a draft, switch the checkout origin and send. The composer keeps the text, explains that the checkout points to a different GitHub repository and sends no POST to the fake. Reopen the current PR and send a new draft. Check that the fake records one POST to the new repository.

For a renamed repository, keep the checkout origin at the old name and have the fake return the new GitHub URL. Confirm the comment appears in the conversation and the fake records a POST through the same alias the server read.

Have the fake accept a discussion comment and lose its reply. Check that the draft stays, the composer asks the developer to check the conversation before posting again, the refreshed conversation shows the comment, and the fake records one POST. A definite refusal still shows GitHub's reason.

## Description evidence

Seed the pull request description with a heading, a list, inline code, a fenced block, a link, a Markdown image with a reachable URL, one unreachable image with a meaningful alt label and one image with an unsafe URL scheme. Description shows them as text inside the page: headings, bullets, code and a tappable link; reachable images fit the content width and keep their aspect ratio, and tapping one opens it; an unreachable or rejected image shows `Image unavailable: <alt>`. Repeat with light and dark appearance.

## Gotchas

- The status poll backs off from 20 seconds to 2 minutes while checks run and stops when none run; the GitHub budget is shared across projects.
- Open step n and Publish review appear only when the pull request's branch is the selected worktree.

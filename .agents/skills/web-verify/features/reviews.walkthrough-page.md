# reviews.walkthrough-page

Every worktree opens on the document tab "Walkthrough", whether or not one is written, pinned at the left of the first pane. A worktree can have one Walkthrough for its whole change since the base branch, committed or uncommitted: a fresh read-only agent reads the change and the conversations it came from, and writes a short tour for the developer who owns the work. The page shows one step at a time, with a sentence or two above the real code, and reading it is reviewing the pull request: every step counts its files, and finishing a step marks them reviewed.

## How to get to it (user POV)

- Every worktree opens on tab "Walkthrough"; there is no separate Changes or step tab. Its address is `entry=review`; in the right pane (`side=review`) it is dropped, so it only ever sits in the left pane. The window title is the Walkthrough's title once one is ready, otherwise "Walkthrough — <project>" (also while a run is writing or failed).
- Without a run, the page shows one bar: heading "Changes to review", its scope ("1 commit · 3 files since main · 2 uncommitted", only the parts that exist), the writer button ("Claude / Opus 5.6, medium") and one action, "Write walkthrough". When this branch only has a Walkthrough saved in an older format, one sentence there says it was written by an older version of Porcelain and can’t be shown. Below it sits group "Code: Every changed file" (regions "Every changed file: branch" and "Every changed file: uncommitted"), whose headings read "Branch" and "Uncommitted" and fold. While writing or after a failure, the status or failure sits above the same code. With no available coding CLI the bar says to sign in to Claude Code or Codex and its one action is Check again; an unavailable chosen writer offers Project walkthrough settings (or the Settings link) instead of Write walkthrough. A missing saved project writer is never replaced with the default. A Walkthrough saved in an older format counts as not written.
- A worktree with no change since the base and no run shows the one line "No changes to review." with one Files button. A branch with no commits yet shows its local files with no comparison error.
- The page reads quietly: local files show without waiting for the branch comparison, code already shown stays while a newer patch is read, and no loading words or placeholders appear inside it (the writer's status stays). Each Uncommitted section shows its first 25 files, then "Read N more of <total files>". While another tab is shown, it keeps its place but reads no patches; it catches up when shown again.
- A ready Walkthrough opens on the step you were reading, or step 1. On a wide page the left column holds the title, one or two sentences, facts Porcelain checked in Git ("Already inside #N."), "N of M files reviewed" with its bar and navigation "Steps"; below them the Merge status with the pull request, who wrote it and "Update". A narrow page shows the title above step 1 only, and the rest opens from button "Step 2 of 5".
- Each entry in Steps (button "Step N: <title>", with ", reviewed" when done) shows its number or a tick, its file count, and an amber "Your call" or the concern's name (such as "Data") where the writer wants the developer to slow down. At most two steps of a tour have one.
- The sticky bar (group "Step navigation") has "Reviewed" for the step's files, "Copy this step for an agent", "Previous step" and "Next step". J and the right arrow go forward, K and the left arrow go back, R toggles the step's files, C goes to the comment box. The arrows leave a sideways-scrolling diff alone.
- A step (article named by its title) reads top to bottom: title, one or two sentences, a warning (such as "Data: …") or one line "Your call: <question>" that jumps to the call, pictures, the excerpts, the call itself, "Other files", then questions and comments. Pictures are kept short; pressing one enlarges it. An excerpt shows its file name, folder, lines, "Continues in step N" when a later step shows the same file, "Open file", checkbox "<path> reviewed" and the saved lines, with the writer's notes under the line they explain. Hovering a line offers the same comment box as any diff, which also asks the agent about those lines; the answer stays under the code.
- "Other files" lists every other file of the step under the writer's one-line note. "Show the diff of <path>" opens its diff in place, committed and uncommitted parts apart; the checkbox marks it.
- The button of a step stays at the bottom of the page while its code scrolls. It reads "Mark N files reviewed" and marks what is left before moving on, or "Continue" when nothing is left. While the server is not answering it only says "Continue" and marks nothing; on the last step it stays "Mark N files reviewed" and is off. A file shown in several steps counts in the last one. The last step is followed by "Before you merge": calls still open, "N changed files outside these steps", draft comments with Publish review, earlier questions, and Merge.
- "Copy this step for an agent" copies Markdown with the step's number, title and summary; the branch, base and head commit; the call with its options and whether it is decided; and every path and line range, with no code. The toast says "Copied step".
- The side panel starts closed beside a Walkthrough, so the page has the one list of steps, and each browser remembers its choice there apart from other worktrees. Changes opens on Uncommitted when there are local files and no committed files, otherwise Branch (an explicit tab choice wins): "All changes" with its count, then "By step". Pressing "Step N" shows that step in the Walkthrough. Each step (group "Step N") expands to its files: status dot, name, +/− counts on Branch and checkbox "<path> reviewed". A file of the step that lives on the other tab shows muted, labelled "Uncommitted" (on Branch) or "Committed" (on Uncommitted), and opens that file's diff. Files the Walkthrough never read are under "Other changed files". A step's actions menu marks its files.

## Driving it with browser

Preconditions: [surface baseline](README.md), started with `$C start --coding-tool`, which installs the fake writer. The fake answers from a scenario file in the repository's Git directory: no file writes a ready walkthrough; `hold` waits until the file changes; `signed-out` fails signed out.

For a ready synthetic page without running the fake writer, start with `$C start --walkthrough-sample` and open the initial worktree. Step 1, "Titles are matched in any case", has a call with two options (the one in this change carries "In this change"), and `src/search.ts` with one note under line 2. "Choose Show no notes" shows "Needs a new commit: this change does not do this yet." and keeps Merge waiting; Undo removes it. Step 2 has a before and after picture, one excerpt and two files under "Other files".

### Setup

```sh
git -C "$REPO" switch -c feature
printf 'first line\nsecond line\n' > "$REPO/notes.md"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add notes"
```

### 1. Writing and reading

1. Navigate to `/`. Expect the only document tab "Walkthrough", selected, and title "Walkthrough — repository"; the bar "Changes to review" with "1 commit · 1 file since main" and "Write walkthrough", and below it the diff of notes.md in region "Every changed file: branch".
2. `printf hold > "$REPO/.git/porcelain-fake-walkthrough"`, click "Write walkthrough". Expect status "Writing the walkthrough" with the diffs still below.
3. `rm "$REPO/.git/porcelain-fake-walkthrough"`. Expect heading "Teach the sample to explain itself" and step 1 with its call. Open the notes.md step, press "Show the diff of notes.md" and expect "first line". The title becomes the Walkthrough's title. With text or focus in a comment box when the Walkthrough finishes (a first one or an update), the page stays as it is and a bar at the bottom says "The walkthrough is ready." with "Open walkthrough"; neither the text nor the box being typed in moves or is covered.
4. Press "Mark 1 file reviewed". Expect the count to grow, a tick in Steps and in the Changes panel, and the next step. Press K, then the checkbox: the step is unreviewed again.

### 2. Uncommitted and out of date

5. Edit a file the walkthrough covers and add a new one, then choose tab "Uncommitted" in the panel. Expect "All changes", every step, with edits in the corresponding groups, and "Other changed files" listing the new file. The edited file is no longer reviewed.
6. Commit exactly the content already explained: the page stays fresh, and an explicit Update answers "Already up to date." Edit a file or commit different content. Expect "Written before the latest changes." with "Update" above the step; the excerpts keep showing the captured code until then.

For each of uncommitted-only, committed-only, and committed plus a later edit to the same file, open the file's diff under "Other files". Expect "<path>: uncommitted", "<path>: branch", or both with Branch first. Marking the file covers both parts.

### 3. Failure

7. During an update, the last ready page, its conversations and composer and the Changes grouping stay available with "Writing the walkthrough" above the step. A failed update keeps that page and shows the failure using the failed attempt's writer, with "Try again". The sidebar keeps the last ready title for the current branch; a ready title from another branch never replaces it.
8. `printf signed-out > "$REPO/.git/porcelain-fake-walkthrough"`, press Update or Write. Expect one line "Sign in to Claude again with claude auth login, then try again." (Codex names `codex login`) beside one action, Try again; after removing the file, "Try again" writes the walkthrough.

After a ready page, add an untracked `.gitattributes` with `*.secret filter=example` and an untracked `new.secret`. Reload: the saved page remains visible with no notice about the failed freshness check. Update reports "This change uses Git conversion filters, which Porcelain will not execute." without removing the saved page.

A later commit outside the steps shows as "1 changed file outside these steps" after the last step, with its diff inside.

### 4. Conversations

9. Under a step, "Comment" (or Ctrl/Cmd+Enter, as on a line) saves a draft review comment, and only the button "Ask" asks the agent, because asking uses the person's plan. Enter adds a line. The question shows at once, then "Working…", then what the agent is doing, such as "Reading notes.md", then the answer. Another draft typed meanwhile survives. A failed answer shows the plain failure and "Try again". The stock fake writer answers any question with the same text.
10. Each step, worktree and branch keeps its own draft, and an update keeps it while the step keeps its title. A call has no composer; asking never decides it.
11. A call is decided with its option's button (or "Mark decided" without options); it then reads "Decided: <option>" with when and "Undo". Reload: the decision stays (server-stored per run and step). Merge #N names what it waits for ("Merge waits for: 1 decision open."), as do the Merge status at the top and the pull request page, whose "Open step N" opens that step.
12. An agent answer offers "Add to review", which saves it as a draft comment on the step; everything reaches the pull request only through "Publish review". Preview shows the confirmed text. A diff line in the PR appears inline, drafts on the same line arrive as one GitHub comment, and whole-file, step and outdated anchors belong in the review body. A fork's pull request with the same branch name is never the destination, and closing the tab once GitHub has the review still leaves the drafts posted. A refused preview or post keeps the drafts and gives a reason. When Porcelain refuses the post before GitHub, the confirmation starts “Porcelain did not send this review to GitHub”; a post cut off before its answer says GitHub may have received it, beside Open pull request. When a remote computer rejects the post with 401 and another saved connection still answers, the confirmation names both and the next Post review goes over that connection.
13. After a later walkthrough drops a step, its questions appear under "Earlier questions".
14. With two ready walkthroughs on different branches in one checkout, read A's comment and switch to B: B's heading and comments replace A's.
15. Reject the send request using [failure injection](../references/failure-injection.md). Switch worktrees and return. The draft and send error stay together. Editing the text or displaying a new revision clears the error.

Conversation browser proof: `apps/web/spec/integration/walkthrough-conversations.test.tsx`, using the isolated fake CLI against the real server. Sweep at desktop and 414 × 896, light and dark.

### Pull request evidence at another commit

With a PR behind the local captured head, write a walkthrough. It becomes ready and keeps the PR target for comments, with no PR pictures. The line under the writer says once: "Screenshots and checks are not shown: the pull request is at another commit. Push, then update." Push that head, then Update: the new run clears the notice. Missing GitHub accounts and GitHub read failures likewise leave the page ready with their own notice. A walkthrough without a PR needs no notice.

A successfully loaded list supplies the open PR for the current branch, matched by repository and branch so a fork's branch of the same name never counts. If no open PR for this branch is known from that list, retain the displayed run's PR. With neither, the write has no PR target.

### Progress and writing log

The stages, bar and "Writing log" show only while a run is written or after it fails. "Walkthrough stages" is a progress bar with named stages; it counts stages, not estimated time. Reload while the fake is held: the same stage and events remain. A failed update keeps the saved content, the failed attempt's log and "Try again".

### Labels in the sidebar

A worktree's sidebar row says where its Walkthrough stands, left of the age: "Writing"; then "New" until it is opened, or "Failed" until the failure is seen; then "1 call" or "2 calls" while decisions are open; then nothing. The row's accessible name carries "Writing walkthrough", "New walkthrough", "Walkthrough failed" or "1 call to make". The server keeps what was opened, so a second browser shows the same label; Walkthroughs from before this record count as opened. Opening one on the phone does not clear "New".

Hold the fake writer, press "Write walkthrough", choose another worktree, then release the fake. Expect the notice "Walkthrough ready" with the branch and "Open", and "New" on the row. "Open" shows the Walkthrough and the row changes to its open calls; deciding them clears it. With `signed-out` instead, expect "Walkthrough failed" and "Failed". Staying on the page while it finishes shows no notice, and neither does a Walkthrough written automatically or started in another browser. Test: `apps/web/spec/integration/walkthroughs-sidebar-state.test.tsx`.

## Gotchas

- The fake never produces pictures, because the fixture has no pull request; prove them with the sample or the real writer.
- Provider credentials are stripped from verification instances; the real writer cannot run through this skill.
- The Walkthrough stays mounted (hidden) after you leave it, so its reading position survives; scope text checks to the shown document (`tabpanel`) because the hidden page can hold the same code text. Opening a file directly (`entry=file:…`) does not mount it until it is shown.
- A picture shows a small spinner while it is read; a failed one says "This screenshot could not be loaded.", with Try again in the enlarged dialog.

# changes.merge-review

A change too large to read file by file is reviewed as the claims its agent made. Each claim owns files, Git supplies its counts and code, and another agent compares it with the code. The number of files left falls to 0.

## How to get to it (user POV)

- Overview → "Merge review N left", or Side panel → "Changes" → "Branch" → "Merge review". Its address is `entry=merge-review`, and one claim is `entry=merge-review:<claim id>`.
- The front page shows the files left, "Start" or "Next claim", the line about the second look, and the claims in two groups: "The code you release" and "Never reaches your users". A file no claim names is counted in a last claim of its own.
- A claim shows "They say", "In the code" and "Second look" ("It holds.", "Only partly true.", "Not proven by the code.", or that no other agent has checked it yet), things to check, decisions with their places before and now, and tabs "By part | All the code".
- "Looks right, N fewer" marks its files reviewed and returns to the front page. "Something is off" keeps a note; "Copy N notes for the agent" gathers them.
- A line under the count says when the claims were written before the latest commits, or compare with a different base branch than the one shown. "Remove these claims" at the end takes them away and keeps the page.
- At 0, "Go to merge" opens the merge on the Overview.

## Driving it with browser

Preconditions: [surface baseline](README.md). `apps/web/spec/e2e/walkthroughs-overview.e2e.ts` passes two claims and reads the marks from the server. `apps/server/spec/integration/walkthroughs-overview.integration.ts` proves the counts, the code of each place and the check against real Git.

### Observable proof

Reviewed marks are the branch's own: the count agrees with "N of M files reviewed" in the side panel, and a later commit to a file adds it back.

## Gotchas

- The check uses the project's writer and takes minutes on a large branch. A failed check says why with "Try again", and the claims stay usable. An answer that leaves out a claim is a failed check.

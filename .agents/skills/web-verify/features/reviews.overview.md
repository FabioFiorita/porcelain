# reviews.overview

The Walkthrough opens on one page about the branch: its pull request, a page the building agent wrote, the ways to review the code, then the merge, checks, description and conversation. The step by step tour is the tab beside it.

## How to get to it (user POV)

- Tab "Walkthrough" → tabs "Overview | Step by step" (list "How to read this branch"). They appear when the branch has an open pull request or a page from the agent. Overview is shown first. With neither, the Walkthrough shows only its steps.
- Buttons under the title (navigation "Ways to review"): "Merge review N left" when the agent wrote claims, otherwise "Organized diff"; "All branch changes N files"; "Merge and checks", which scrolls to the merge.
- Region "Your agent's page" holds it. Its links open the claim, diff, file or merge they name. Below it: when it was added, "Copy prompt" and "Remove". ", before the latest commits" follows the time once the branch has moved on.
- "Copy prompt" copies the request to paste to the building agent. Its command reaches the server that shows the page: `porcelain` for the Linux service, otherwise `npx` with that version, plus the data directory when it is not the usual one, as in the Mac app. It also sits beside "Write walkthrough", and in the empty merge review.
- The agent adds the page with `porcelain walkthrough add page.html --claims claims.json` in the worktree; `porcelain walkthrough guide` explains both files, and `porcelain walkthrough remove` takes them back. `--base origin/<branch>` compares a stacked branch with its own base.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`apps/web/spec/e2e/walkthroughs-overview.e2e.ts` adds a page and one claim through the owner route, opens the claim from the page, and passes every claim.

By hand: write a page with an image next to it and a link `porcelain:file/README.md#L1`, add it with the installed CLI's `--data-directory`, and expect it to appear without a reload. While "Step by step" is being read, a bar says "Your agent added a page." with "Open it", and the steps stay.

### Observable proof

The page has no scroll of its own, follows the light and dark theme, and its scripts do not run. Remove takes the page away in every open window and leaves the claims.

## Gotchas

- The page sits in two nested frames: "From your agent" → "Preview content".
- Its height is reported to the top window, so the integration runner, itself a frame, never leaves the loading shape. Prove the page in the e2e suite.

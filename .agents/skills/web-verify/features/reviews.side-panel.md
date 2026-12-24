# reviews.side-panel

At 1280px and wider a 44px rail stands at the far right of the worktree: buttons Files (`Alt+1`), Changes (`Alt+2`) and History (`Alt+3`), then a bottom button that hides or shows the panel (`Alt+Shift+R`). The selected view docks as a resizable panel (320px by default) between the page and the rail, with a 48px header that holds the view's name and its actions, and the page gives up that width. Without a `surface` selection it opens on Changes when the worktree has uncommitted or branch changes and on Files when it has neither; it chooses once per visit, so later edits do not switch it. Beside a ready Walkthrough the panel starts closed and keeps its own choice. Clicking the pressed view hides the panel and leaves no view pressed. Below 1280px there is no rail: button "Side panel" in the bar, `Alt+Shift+R` or `Alt+1`/`Alt+2`/`Alt+3` open the same views in the "Worktree review" sheet, whose header holds the view tabs (role tab) and the view's actions.

The History view names the branch and counts ahead and behind against its named upstream ("No upstream" when it has none), lists "Uncommitted changes" with a file count that opens All changes, draws the commits on their graph line and ends with "Open graph". The Files view uses Pierre's default 30px rows; its header holds "Create file or folder" and "Collapse all".

## How to get to it (user POV)

- Desktop: the rail at the far right; its tooltips name each view and its key.
- Phone: button "Side panel" in the bar, then the sheet's tabs.
- Keyboard: `Alt+1`, `Alt+2`, `Alt+3` open a view (and the panel or sheet); `Alt+Shift+R` hides or shows it.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`reviews-side-panel.test.tsx` opens and hides the panel with Alt+1, Alt+2, Alt+3 and Alt+Shift+R, opens the phone's sheet on History, and opens the uncommitted changes from History. Not in the test:

1. At 1280 × 800 in a fresh profile the panel starts on Changes, because README.md is uncommitted, and the bar has no visible button "Side panel". Click the pressed rail button "Changes": the panel closes, no view button is pressed and button "Show side panel" has `aria-expanded="false"`. Click that: the panel returns on the last view.
   A cold panel shows nothing until its first read arrives (the review beside it owns the page's one spinner). Returning to recently read History keeps confirmed rows visible during revalidation.
2. In History, with an upstream, region "Branch" reads `n ahead, n behind` and `against <upstream>`. Click "Open graph": tab "Commit graph" opens.
3. Measure the page (region "Review content") with the panel shown and hidden; it widens by the panel plus its 8px gap.
4. At 414 × 896 switch views through button "Side panel" and the sheet's tabs.
5. Change `src/a/index.ts` and `src/b/index.ts`, and run `git mv lib/greeting.ts src/greeting.ts`. In Changes the two rows read `index.ts in a` and `index.ts in b`, and the moved one `greeting.ts was in lib`; their open tabs start with `a/` and `b/`. A name that appears once stands alone.
6. At 414 × 896 open a change whose path is wider than the screen: the start of the path is cut and both counts stay whole, also beside "Changed since reviewed".

## Gotchas

- Clicking the pressed rail button closes the panel; select a different view, or use `Alt+1`/`Alt+2`/`Alt+3`, when a journey needs the panel open.
- The selected view is the `surface` search parameter. Panel visibility is a saved browser-profile preference, shared across worktrees; changing worktrees, Settings/Escape and reload retain the user's open or closed choice.
- Widening past 1280px while the phone sheet is open docks the panel on the same view.

## Linked pull request recovery

Open a linked PR from its sidebar action or Review panel, then make GitHub return a missing-PR error or null response. The PR document says in one line that GitHub could not find it, with one Try again button, and does not report a network failure or alter the worktree. Restore GitHub and retry: the same PR opens without changing the workspace. Repeat at 1440 and 414. GitHub checks remain in the PR document.

Discovery lists use only the authoritative GitHub check rollup; individual check details are fetched on PR opening. At up to50open+50recent PRs, listing must not request nested check contexts.

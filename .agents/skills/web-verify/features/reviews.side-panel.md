# reviews.side-panel

At 1280px and wider a 44px rail stands at the far right of the worktree: buttons Files (`Alt+1`), Changes (`Alt+2`) and History (`Alt+3`), then a bottom button that hides or shows the panel (`Alt+Shift+R`). The selected view docks as a resizable panel (320px by default) between the page and the rail, with a 48px header that holds the view's name and its actions, and the page gives up that width. Without a `surface` selection it opens on Changes when the worktree has uncommitted or branch changes and on Files when it has neither; it chooses once per visit, so later edits do not switch it. Beside a ready Walkthrough the panel starts closed and keeps its own choice. Clicking the pressed view hides the panel and leaves no view pressed. Below 1280px there is no rail: button "Side panel" in the bar, `Alt+Shift+R` or `Alt+1`/`Alt+2`/`Alt+3` open the same views in the "Worktree review" sheet, whose header holds the view tabs (role tab) and the view's actions.

The History view names the branch and counts ahead and behind against its named upstream ("No upstream" when it has none), lists "Uncommitted changes" with a file count that opens All changes, draws the commits on their graph line and ends with "Open graph". The Files view uses Pierre's default 30px rows; its header holds "Create file or folder" and "Collapse all".

## How to get to it (user POV)

- Desktop: the rail at the far right; its tooltips name each view and its key.
- Phone: button "Side panel" in the bar, then the sheet's tabs.
- Keyboard: `Alt+1`, `Alt+2`, `Alt+3` open a view (and the panel or sheet); `Alt+Shift+R` hides or shows it.

## Driving it with browser

Preconditions: [surface baseline](README.md).

1. At 1280 × 800 open the worktree in a fresh profile. The fixture has an uncommitted README.md, so expect navigation "Side panel" with Changes pressed and complementary "Review sidebar" showing Changes: the panel starts open. The bar has no visible button "Side panel". Click "Changes": the panel closes. Click it again: the panel returns with heading "Changes".
2. Click "Files" and "History": the heading follows. Click the pressed button again: the panel closes, no view button is pressed and button "Show side panel" has `aria-expanded="false"`. Click it: the panel returns on the last view.
   A cold panel shows nothing until its first read arrives (the review beside it owns the page's one spinner). Returning to recently read History keeps confirmed rows visible during revalidation.
3. Press `Alt+Shift+R`: the panel closes and focus lands on "Show side panel". Press `Alt+3`, `Alt+2`, `Alt+1`: each opens its view.
4. In History, check region "Branch" (branch name, `n ahead · n behind`, `against <upstream>`), write a file in `REPO`, then click "Uncommitted changes 1 file": tab "All changes" opens. Click "Open graph": tab "Commit graph" opens.
5. Measure the page (region "Review content") with the panel shown and hidden; it widens by the panel plus its 8px gap.
6. At 414 × 896 repeat 2–4 through button "Side panel" and the sheet's tabs.

## Gotchas

- Clicking the pressed rail button closes the panel; select a different view, or use `Alt+1`/`Alt+2`/`Alt+3`, when a journey needs the panel open.
- The selected view is the `surface` search parameter. Panel visibility is a saved browser-profile preference, shared across worktrees; changing worktrees, Settings/Escape and reload retain the user's open or closed choice.
- Widening past 1280px while the phone sheet is open docks the panel on the same view.

## Linked pull request recovery

Open a linked PR from its sidebar action or Review panel, then make GitHub return a missing-PR error or null response. The PR document says in one line that GitHub could not find it, with one Try again button, and does not report a network failure or alter the worktree. Restore GitHub and retry: the same PR opens without changing the workspace. Repeat at 1440 and 414. GitHub checks remain in the PR document.

Discovery lists use only the authoritative GitHub check rollup; individual check details are fetched on PR opening. At up to50open+50recent PRs, listing must not request nested check contexts.

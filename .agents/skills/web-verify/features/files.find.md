# files.find

Find in file counts the matches of a case-insensitive query and scrolls a match far below the fold into view, in the read-only file view (Porcelain's find bar) and in the editor (the editor's own search panel).

## How to get to it (user POV)

- With a file open as source (code files, or Markdown/HTML switched to "Source"), not editing: `Mod+F` (find shortcut) opens the find bar, a search region with textbox "Find in file", a status "N of M", and buttons "Previous match", "Next match", "Close find". `Enter` goes to the next match, `Shift+Enter` the previous one, `Escape` closes and returns focus to the code view, so the arrow keys scroll the file.
- In the editor (after Edit): `Mod+F` opens the editor's search panel, textbox "Search"; `Enter` goes to the next match.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

A 4002-line file with one match near the top and one near the end:

```sh
awk 'BEGIN{for(i=0;i<4000;i++){if(i==20)print "an early NEEDLE"; if(i==3900)print "the needle line near the end"; print "filler " i}}' > "$REPO/long.txt"
```

`files-find.test.tsx` finds the match near the end in the file view and in the editor, steps back and closes the bar.

Not in the test: the editor's search panel has buttons "Match Case", "Whole Word" and "Regexp". The aria snapshot does not print the editor's lines, so capture a screenshot of the highlighted match.

### Observable proof

Verify navigation to far line 3902 in reader/editor. Only the text GET occurs; zero file-write POSTs.

## Gotchas

- `Mod+F` opens the find bar only while the file shows as source and is not being edited; on a Markdown file in Reader or an HTML file in Preview it does nothing until you click tab "Source". It works with focus anywhere in the page (it is not ignored in inputs).
- In the editor, the editor itself must hold focus for `Mod+F` to open its panel (click it first); otherwise nothing opens.
- Matching is case-insensitive ("needle" matches "NEEDLE"); the count caps at 10,000 and then reads "N of 10000+". An empty result reads "No results".
- A single click on `long.txt` (untracked, so a change) opens its diff, not the file; use the tree menu's "Open file".

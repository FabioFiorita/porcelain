# reviews.by-keyboard

A change is read, marked reviewed and commented on without the mouse. Every move puts focus somewhere visible and says where it landed, so a screen reader follows along.

## How to get to it (user POV)

- In any code document (All changes, a single change, a file, the Walkthrough), outside text fields. The keys are listed under "Code review" in the shortcuts dialog, `Mod+/`.
- `J` / `K` move focus to the next or previous file's header, a group named "second.txt, file 2 of 2".
- `N` / `P` select the next or previous line of that file, starting at its first change; `Shift+N` / `Shift+P` add lines to the selection. A hidden status line says "Added line 3: green" or "Lines 3 to 4 selected".
- `C` opens the comment box on the selected lines, or says "Select a line first with N or P.". Closing the box returns focus to the file header, and `N` goes on from the commented line.
- `R` toggles reviewed and says so.
- `Alt+1`, `Alt+2`, `Alt+3` open Files, Changes and History and, in the docked layout, move focus to the top of that panel, so the next Tab enters it.

## Driving it with browser

Preconditions: [surface baseline](README.md), at 1280 × 800, with changes in at least two files.

`reviews-by-keyboard.test.tsx` walks files and lines, writes a comment on two lines and returns to the file. Not in the test:

1. Each focused file group has a visible ring. `n`, then `Shift+n`, highlights one line, then two; the comment sits under the last.
2. Press `Alt+2`, then `Tab`
   Expect: focus on the group "Changes", then on the panel's first control.

## Gotchas

- Screen readers use single letters in browse mode; switch to focus mode (forms mode) before using these keys.
- Line keys walk only the lines shown. Lines still hidden between two changes are skipped.

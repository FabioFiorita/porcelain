# changes.whitespace

"Hide whitespace" leaves changes to spaces and tabs out of the diffs in Changes, a branch and a commit. The choice is one preference saved on the device: it applies to every diff and survives a reload. A file with nothing else to show says "Only whitespace changed". Line counts follow the shorter diff; Reviewed marks do not change. While whitespace is hidden, selecting lines offers no Discard, because the lines on screen are not the whole change; discarding the whole file still works. The Walkthrough always shows whitespace.

## How to get to it (user POV)

- All changes, a branch or a commit → button "Hide whitespace" in the heading; it then reads "Show whitespace".
- A single file's diff → the same button in the tab bar, an icon until whitespace is hidden.
- Settings → General → Code → "Whitespace changes".

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
printf 'first\nsecond\nthird\n' > "$REPO/indent.txt"; printf 'only spaces\n' > "$REPO/spaces.txt"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add two files"
printf '  first\n  changed\n  third\n' > "$REPO/indent.txt"; printf 'only  spaces\n' > "$REPO/spaces.txt"
```

1. Navigate to `/`, open the side panel and click `All changes`
   Expect: rows "indent.txt +3 −3" and "spaces.txt +1 −1".
2. Click button `Hide whitespace`
   Expect: row "indent.txt +1 −1"; listitem "spaces.txt: Only whitespace changed"; button "Show whitespace".
3. Click line number 2 of indent.txt
   Expect: no button "Discard line 2 of indent.txt".
4. Reload the page
   Expect: whitespace still hidden.
5. Click button `Show whitespace`, then line number 2 of indent.txt
   Expect: row "indent.txt +3 −3"; button "Discard line 2 of indent.txt".

### Observable proof

`git -C "$REPO" diff -w --stat` lists only indent.txt with one line added and one removed. Turning whitespace off and on again sends no request for files that did not change.

Automated coverage: `changes-hide-whitespace.test.tsx`.

## Gotchas

- The preference is shared by every tab of the same browser profile. Turn it back on before driving another map.

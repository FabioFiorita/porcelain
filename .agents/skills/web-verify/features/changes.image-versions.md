# changes.image-versions

A changed image shows "Before" and "After" side by side: in Changes, in a branch and in a commit. An added image shows only After and a deleted one only Before. In Changes, After is the file on disk now, and an untracked image shows as "Current worktree image". An image Git treats as text, such as most SVG files, shows its text diff instead.

## How to get to it (user POV)

- All changes, a branch, a commit or a single changed image → the picture is under the file's name, in the list of files without a diff.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Copy any two different PNG files as `$ONE` and `$TWO`:

```sh
cp "$ONE" "$REPO/logo.png"; git -C "$REPO" add logo.png && git -C "$REPO" commit -m "Add a logo"
cp "$TWO" "$REPO/logo.png"
```

1. Navigate to `/`, open the side panel and click `All changes`
   Expect: images "Before: logo.png" and "After: logo.png" that differ.
2. On disk: `git -C "$REPO" commit -am "Change the logo"`, then open that commit from History
   Expect: the same two images.
3. On disk: `git -C "$REPO" rm logo.png`, then open `All changes`
   Expect: only "Before: logo.png".

### Observable proof

Before sends `GET /api/worktrees/<worktreeId>/asset` with an `objectId`, answered 200; its bytes equal `git -C "$REPO" show <objectId>`.

Automated coverage: `changes-image-versions.test.tsx`, `files-read-file-asset.integration.ts`.

## Gotchas

- The page width decides whether the two images sit side by side or stacked.

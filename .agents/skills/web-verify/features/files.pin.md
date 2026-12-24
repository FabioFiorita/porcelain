# files.pin

Pinning a file or folder lists it under "Pinned" above the file tree; the plain section heading shows the count; sections stay visible and individual folders expand and collapse. There it opens the file, and its menu offers the same commands as the tree, with "Unpin file" in place of "Pin file". The server keeps the pin for the project until the file is unpinned.

## How to get to it (user POV)

- Review (phone width) → tab Files → right-click a file row → menuitem "Pin file" or a folder row → menuitem "Pin folder".
- Unpin: button "Unpin <path>" on the pinned row, or right-click the pinned row or the tree row → menuitem "Unpin file".

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
printf '# Guide\n\nPinned reading\n' > "$REPO/guide.md"
```

`files-pin.test.tsx` pins a file, compares both menus, opens it from Pinned and unpins it. It also covers a file pinned in a folder that can no longer be read, a pinned folder and a hidden pinned file.

Not in the test: after a full reload, region "Pinned files" still holds the file.

### Observable proof

Reload with pin: Pinned files remains. Unpin and reload: region is absent; read server preferences independently.

## Gotchas

Pin, unpin and the menus open nothing, so the sheet stays open. Opening a file closes it.

- Address the pinned row with the exact name "guide.md". A pattern such as `/guide\.md/` also matches button "Unpin guide.md" and fails as ambiguous. The tree row has role treeitem, so it does not collide with role button.
- Pins belong to the project and stay on the server for the life of the instance. Unpin before driving again, or the region is there from the start.

## Pinned folders and unavailable entries

`files-pin.test.tsx` covers the pinned folder, which reads its children only when opened, and the hidden pinned file.

Not in the test: pins resolve against actual parent directory listings. Pins still being read (shown without a label), Missing and Unavailable entries cannot open a guessed file; Unavailable has Try again, and every row retains its Unpin button. Hiding a folder above a pinned file also removes its Pinned row. Symlinks and submodules are not followed.

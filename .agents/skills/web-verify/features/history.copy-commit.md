# history.copy-commit

A commit's full id or its whole message (subject plus body) is copied from its History row's context menu and from its commit document's toolbar, and a toast confirms what was copied.

## How to get to it (user POV)

- Review → History → right-click (long-press on touch) a commit row → menuitem "Copy commit id" or "Copy message".
- The commit document (click the row) → toolbar buttons "Copy hash" and "Copy message".
- The same row context menu exists on rows of the Commit graph document.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
git -C "$REPO" commit -am "Explain the change to review"
git -C "$REPO" rev-parse HEAD
```

Keep the 40-character id the second line prints for the clipboard comparison.

`history-copy-commit.test.tsx` copies the id and the message from the row's menu and from the commit's toolbar, and reads the clipboard after each.

### Observable proof

Compare clipboard text with Git. The Copied… toast shows the title only. Failure shows Could not copy commit id/message; a toast alone does not establish exact contents.

## Gotchas

- Read clipboard and compare with Git; toast alone does not prove its contents. Inspect Notifications immediately: toasts expire after five seconds and repeated titles may coexist.
- Full OID also appears in commit detail; scope its copy control rather than matching OID text alone.

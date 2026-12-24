# history.open-commit

Opening a commit from History shows its document: the message, author, full id and parent, how many files it changed, the diff of each text file, and a binary change listed under "Changes without code preview" with the reason "Binary change" instead of a code preview.

## How to get to it (user POV)

- Review → History → click a commit row (at phone width the sheet closes and the commit opens as a document tab named by its 7-character id and subject).
- A row of the Commit graph document (see history.graph).
- URL `entry=commit:<full id>` on the workspace route.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`history-open-commit.test.tsx` opens the root commit, a commit with two files, one with a binary file, and checks the branch and tag names shown. Not in the test:

1. Commit README.md with `git -C "$REPO" commit -am "Explain the change to review"` and open it from Side panel → History.
   Expect: "1 file changed" directly above README.md's diff, with no list "Changed files"; the full 40-character id in the hash tooltip and "parent <7-character id>" under the heading; title "<7-character id> — repository"; buttons "Copy hash" and "Copy message".
2. Commit a binary file (`printf 'PNG\000\001\002binary' > "$REPO/logo.bin"`) and open that commit.
   Expect: while its patch is read, the item shows only "added"; then "added Binary change".

### Observable proof

Compare subject/count/binary path with `git -C "$REPO" show --stat HEAD`; files GET/diffs POST answer 200.

## Gotchas

- Row names include all metadata; use anchored regex. Reopen the phone Review sheet to select another commit.
- Both fixture commits remain; reset before maps expecting one commit/unstaged README.

## Commit presentation

The document starts with a Commit/hash/branch eyebrow, its subject and an author avatar with age and parent. Text file summaries include added and removed line counts from the loaded patches; the total appears only when all files have known counts. Binary files say Binary, and unread or omitted patches leave line counts incomplete rather than implying zero. The bounded Read more control continues to load large commits. Diffs use rounded cards. Copy hash and Open in graph use compact pane controls.

# files.markdown-preview

A Markdown file opened from the file tree reads as formatted text ("Preview") and switches to its source without writing anything; one larger than the server's 1 MiB text limit is not shown and says why. Relative repository images, audio, video and posters load through file-scoped preview URLs.

## How to get to it (user POV)

- Review → Files → right-click a changed `.md`/`.mdx` file → Open file (a single click on a changed file opens its diff; on an unchanged file the menu item is "Open" and a single click opens the file).
- In the file toolbar, tabs "Preview" and "Source"; Preview is the default unless Settings → General → Documents open as is Source.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

The sample `README.md` ("# Sample repository\n\nA change to review.\n", modified) serves the Preview journey. The refusal needs a Markdown file over the 1 MiB limit (1048576 bytes):

```sh
{ printf '# Large\n\n'; yes 'A long line of notes.' | head -c 1100000; } > "$REPO/large.md"
```

`files-markdown-preview.test.tsx` opens README.md in Preview, switches to Source and checks that nothing was written, then opens `large.md` and reads the message. It does not cover media. Not in the test: `large.md` has no Preview/Source tabs and no button "Edit".

### A repository video plays and seeks

1. Add a Markdown file that references a repository image and a video larger than 10 MiB. Open it in Preview from Files.
   Expect: the image renders, and the video starts and seeks to a position beyond the initially loaded buffer.
2. Inspect HTTP traffic.
   Expect: the asset batch returns a ticket for each supported media file. Media GETs use the preview-file route. A byte range returns 206 with Content-Range. A ticket presented for another file or after expiry returns 401.

### Observable proof

Preview/source show the same unchanged disk content; the oversize notice corresponds to 422. Retain the media requests and the successful seek position for the large-video case.

## Gotchas

- The display default is a per-browser preference: if an earlier feature in this instance set Documents open as to Source in Settings, the file opens on "Source"; click "Preview".
- The limit is the server's 1 MiB limit; a file just under it opens normally.
- The desktop app uses inline previews for files on remote computers. Its media policy only allows the app origin and inline sources.

Preview styles headings, lists, quotes, tables and code as a reading document. Open a Markdown file with those elements and an inline repository image. Verify the rendered roles and media, then switch to Source and verify the original markup and unchanged file contents.

# files.html-preview

An HTML page opened from the file tree renders in a sandboxed frame with its repository images and media served through file-scoped preview URLs. Stylesheets, fonts and supported scripts are inlined. The preview names unavailable references and switches to its source.

## How to get to it (user POV)

- Review → Files → click an `.html`/`.htm` file: a single click opens the page itself, even when it is a change (the tree menu's "Open file" or "Open" does the same).
- In the file toolbar, tabs "Preview" and "Source"; Preview is the default unless Settings sets HTML files to open as source.
- Follow an HTML link inside Preview. If the linked file cannot be read, Preview shows "Could not read <file>. Try again." Back returns to the previous page and Reload retries the link.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

A page with one local image that exists and one that does not:

```sh
printf '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="teal"/></svg>\n' > "$REPO/logo.svg"
printf '<!doctype html><html><body><h1>Preview heading</h1><img src="logo.svg" alt="Preview logo"><img src="missing.png" alt="Missing picture"></body></html>\n' > "$REPO/page.html"
```

### 1. The preview, its missing files and its source

`files-html-preview.test.tsx` opens the page from Files, reads "Not loaded: missing.png", switches to Source, and covers an empty document, external resources and an HTTP LAN address.

Not in the test: a screenshot shows the heading "Preview heading" and the teal 48 px square inside the frame, which some accessibility snapshots omit. `POST /api/worktrees/<id>/preview-assets` answers 200, and there is no media GET for `missing.png`.

### Observable proof

Capture the missing.png notice, the teal logo and its streamed GET. Add a video larger than 10 MiB and verify playback, a seek and a 206 response. Source shows raw markup.

### 2. Scripts cannot send the document through navigation or resources

`files-html-preview.e2e.ts` runs each way out of the page (location, HTTP, same host, a link, a refresh tag, fetch, an image, a frame) and checks that no request leaves, that local scripts work, that `parent.document` throws, that changing the appearance does not run scripts again, and that returning from Source starts a fresh document.

By hand, intercept `https://audit-exfil.invalid/**`, `http://audit-exfil.invalid/**` and the disposable app origin's `/preview-capture` path in the browser context before opening a probe. Fulfill locally or abort; record only whether each request was a navigation and contained the synthetic marker. Never send real repository content to an external destination.

Not in the test: 1440 pixels, a production browser build and the desktop renderer with its actual response CSP; record restrictions inherited from that policy rather than assuming browser results apply. Android uses a native renderer with scripts disabled, blocked network loads and a request interceptor; verify its static preview and navigation separately with the mobile lifecycle.

### 3. Repository links work with page scripts off

`files-html-preview-links.e2e.ts` turns Scripts off, follows a link inside Preview and goes Back, in a browser without `crypto.randomUUID`. `files-html-preview.e2e.ts` covers a linked file that cannot be read, with Back and Reload.

Not in the tests: repeat on an HTTP LAN address. In Linux Porcelain Dev the Scripts control is absent, the page's own script stays inactive and a line says that scripts are off in the Mac app. A page without a script shows no such line.

### 4. A rewrite keeps the reader's place

`files-html-preview.e2e.ts` rewrites a page of 100 rows and checks that the same row stays in view.

Not in the test: the old page stays until the new one is painted, with no spinner or blank frame, and form input and script state start again. Opening another tab and returning keeps the position.

## Gotchas

- While assets are read the panel shows nothing for 400 ms, then one small spinner labelled "Preparing the preview".
- A trusted outer frame embeds the document in a second `srcdoc` frame. Both are sandboxed (`allow-scripts` only, no same origin). The outer document's `frame-src 'none'` blocks the inner frame's network navigation, and its inherited image and media policies allow inline URLs and the specific preview-file endpoint for the worktree. That endpoint validates the file ticket on every request. Preview scripts cannot access or weaken the outer policy. The page reports two things to Porcelain, a clicked link and a scroll position; it receives its starting position through the frame's name and no messages. External URLs and references that leave the repository are reported as missing.
- The display default is a per-browser preference: if an earlier feature in this instance set Documents open as to Source in Settings, the page opens on "Source"; click "Preview".
- The desktop app keeps HTML media inline because its custom protocol refuses requests from an opaque iframe origin.

On Linux Porcelain Dev, open an HTML page with a repository stylesheet, a custom font, a raster image and a repository video. Verify computed styling, the loaded font, nonzero image and video dimensions and local playback in the inner preview. A script that would visibly alter the page must leave the initial text in place under the desktop content security policy.

---
screen: /component-preview
selectors:
  - 'Add example'
  - 'Disabled field'
  - 'Long names'
  - 'Narrow width'
tests: []
api: []
---

# app.catalog-preview

Development preview samples exercise file renderers and primitive interactions.

## How to get to it (user POV)

- Drawer → Settings → Development → Component library → primitive sample.

## Driving it with agent-device

Preconditions: [surface baseline](README.md).

1. IconButton: enabled increments Actions once; disabled/pending do not. Input: Name updates Value, multiline accepts lines, disabled cannot edit, invalid field shows its state.
2. Badge: inspect default, secondary, outline, destructive, brand, brand-soft, open, draft, merged and closed. Open uses add colours, Draft muted, Merged brand-soft and Closed delete colours. Check 22pt pills with 12pt labels in light/dark.
3. CodeView/DiffView: long-press a line, extend to a second, clear/reselect: new range starts at the new line. DiffView switches unified/side-by-side and expands unchanged gaps.
4. MarkdownView: inspect headings/emphasis/fenced code/links; source and reader toggle; safe link returns to caller.
5. ImagePreview: zoom/pan/reset; invalid data shows readable failure. HtmlPreview: scripts leave sentinel unchanged; external images/styles do not load; safe link returns to caller; source/preview toggle.
6. States, FileTree and History share a scenario bar: Typical, Long names, Many rows, Slow server, Empty, Failed and Offline, plus a width chip (Narrow: 320pt). For each scenario check text wraps or ellipsizes inside its row, badges stay inside the row, Slow server shows a spinner (no blank screen), Failed shows the raw server message with a retry, and Offline keeps stale rows with a pending retry. Switch Slow server → Typical and watch for a jump.
7. Native Back returns to catalog, then Settings.

Automated coverage: none named; retain the live action and readback evidence.

## Gotchas

- Development-only. Confirm sandbox absence through the sentinel/network observation, not only a screenshot.

---
route: /component-library
selectors:
  - 'Component library'
  - 'Scenario'
  - 'Long names'
  - 'Narrow: 320px'
tests:
  - apps/web/spec/e2e/app-component-library.e2e.ts
api: []
---

# app.component-library

The development component library shows shared web primitives and state views (Item list, Badge, Notices, Field, Message, Buttons, Truncated path) under one scenario at a time: Typical, Long names, Many rows, Slow server, Empty, Failed and Offline, at full width or 320px. It needs no server or pairing and is absent from production builds.

## How to get to it (user POV)

- Development builds only: open `WEB/component-library` directly.

## Driving it with browser

Preconditions: plain `$C start` (no pairing needed), or any Vite+ dev server for `apps/web`.

1. Open `/component-library` at 1280 × 800. Press each button in the Scenario toolbar; it reports `aria-pressed`. Check every section stays inside its dashed frame: long text wraps or ends in an ellipsis, badges never cross their container, and Slow server shows one delayed spinner in a pending region rather than a blank page.
2. Press Narrow: 320px and repeat. Item titles wrap without losing characters; actions move below the content.
3. Failed shows the raw server message with Try again; Offline keeps stale rows under an alert whose Try again is waiting.
4. In a production build (`vp build`), the bundle contains no `Narrow: 320px` text and the route redirects to `/`.

Automated coverage: `app-component-library.e2e.ts` checks every section keeps its content inside its frame for each scenario at both widths; retain screenshots for visual review.

## Gotchas

- Development-only. Slow server shows a single spinner by design: the pending indicator owns one region at a time, after a short delay.

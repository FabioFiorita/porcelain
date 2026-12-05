---
route: /pair
selectors:
  - 'Side panel'
  - 'Review content'
  - 'Checking the link with your computer'
  - 'This pairing link is not usable. Ask for a new one.'
tests:
  - apps/web/spec/e2e/access-pairing-states.e2e.ts
  - apps/web/spec/e2e/access-pairing.e2e.ts
  - apps/web/spec/e2e/access-pair-open-page.e2e.ts
api:
  - GET /api/health
  - GET /api/session
  - GET /api/inventory
  - POST /api/pair
---

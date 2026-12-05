---
route: /pair
selectors:
  - 'Side panel'
  - 'This browser is not paired'
  - 'Review content'
tests:
  - apps/web/spec/e2e/access-pair-open-page.e2e.ts
api:
  - GET /api/health
  - GET /api/inventory
  - POST /api/pair
---

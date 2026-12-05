---
route: /pair
selectors:
  - 'This browser is not paired'
  - 'This link was made for a different Porcelain installation.'
tests:
  - apps/web/spec/e2e/access-foreign-link.e2e.ts
api:
  - GET /api/health
---

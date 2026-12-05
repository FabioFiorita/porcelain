---
route: /settings/$section
shell: desktop
selectors:
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Ways in'
  - 'Local network'
  - 'Local network warning'
  - 'Not encrypted'
  - 'Tailscale'
  - 'Set up'
  - 'Tailscale name'
  - 'Save name'
  - 'Copy the tailscale serve command'
  - 'Cloudflare tunnel'
  - 'Public hostname'
  - 'Save hostname'
  - 'Check again'
tests:
  - apps/web/spec/integration/access-remote-access.test.tsx
api:
  - GET /api/remote-access
  - PATCH /api/remote-access
---

---
screen: /pull-request-artifact
selectors:
  - 'Open on GitHub'
  - 'Try again'
  - 'spinner'
tests:
  - packages/client/src/features/projects/rules/pull-request-artifacts.spec.ts
  - apps/server/spec/integration/projects-pull-request-artifacts.integration.ts
api:
  - GET /api/projects/:projectId/pull-requests/:number
  - GET /api/projects/:projectId/pull-requests/:number/artifacts
  - GET /api/projects/:projectId/pull-requests/:number/artifacts/:artifact
---

# reviews.pull-request-artifact

One document attached to a pull request on GitHub. Markdown reads as text with its images; an HTML page is drawn in the native preview with scripts and the network off, because someone else wrote it.

## How to get to it (user POV)

- Pull request page → Artifacts → a row. Back returns to the pull request.

## Driving it with agent-device

Preconditions: [surface baseline](README.md) with the pull request fixture of [the pull request page](reviews.pull-request.md), whose `gh` also answers `repos/<owner>/<repo>/pulls/<n>/artifacts` with a list and `/artifacts/<number>` with `{ type, body }`. The demo's Pull request #7 has one Markdown artifact.

1. The title is the artifact's name. Under it: its kind, who updated it and when, and `Made for an older commit, <sha>` when it describes another commit than the pull request's head.
2. A Markdown artifact shows headings, lists and images. A link opens the browser.
3. An HTML artifact shows as a page. One with a script or an outside image says `Scripts and outside images do not load here. Open it on GitHub to see everything.`, and the script's effect never appears.
4. Open on GitHub in the top bar opens the artifact there.
5. An artifact deleted meanwhile, or one over 8 MB, says so with Try again.

Check a phone, and a tablet in landscape.

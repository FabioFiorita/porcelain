---
name: release
description: Release a new Porcelain version (the npm package and the notarized Mac app) by bumping the version and pushing a tag. Use when asked to release, publish or cut a version.
---

# Release

The version in the root `package.json` is the one version for the npm package `@fabiofiorita/porcelain`, the Mac app and its server. Pushing a tag `v<version>` runs `.github/workflows/release.yml`: it builds the notarized Mac disk image and the update files, creates the GitHub release with them and generated notes, then checks the packed npm package and publishes it. A final, separate job installs the published package from npm. When the release workflow succeeds, `.github/workflows/release-notes.yml` rewrites the release body into user-facing notes drafted by an OpenAI model from the release's pull requests, keeping the full pull request list; if it fails, the generated notes stay and it can be re-run. The owner approves every release.

1. **Bump.** Set `version` in the root `package.json` (minor for features, patch for fixes). Open a pull request `Release <version>`. The landing workflow marks it `decision`; ask the owner, and after their yes add the `approved` label, which merges it once CI is green.
2. **Promote.** Before opening a PR, look up CI for the current `main` commit on GitHub.

   ```sh
   repo=FabioFiorita/porcelain
   candidate=$(gh api "repos/$repo/git/ref/heads/main" --jq .object.sha) &&
     gh run list --repo "$repo" --workflow ci.yml --event push --branch main --commit "$candidate"
   ```

   Open the run from the list with `gh run view <run-id> --repo "$repo"` and confirm both the workflow and its `main checks` job succeeded. If the run is missing, queued, or in progress, check again later. If it fails, inspect the failed jobs and fix the failure on `main` or rerun a transient failure. Recheck the GitHub `main` SHA just before opening the PR. If it changed, check CI for the new SHA first.

   Open the PR from this repository’s `main` into `release`. The `release checks` gate links to the successful run for the exact PR head when the promotion merge has the same tree. If that run is unavailable or the merge has a different tree, the promotion runs the same full suites. `Release verdict` runs a hosted agent review against the previous promotion. Fix failures on main. The workflow merges the promotion with a merge commit after `release checks` and `Release verdict` pass.

   While the promotion qualifies, merge only fixes it waits for into `main`. A new head runs its checks and can use one of the three hosted review rounds. In rounds one and two, priorities 0 through 2 block. To accept a priority 2 finding, the owner checks that the verdict names the current head and adds `approved` to the promotion PR. If the head changes, check the new verdict and remove and reapply the label to approve the new head. In round three, only priority 0 blocks and priorities 1 through 3 remain visible as advisory findings. Later heads use the third review, with its reviewed commit identified in the verdict. When a fix made during qualification fails review twice, restore the previous release's behavior for that area instead of patching again, and redesign it on `main` after the tag.
3. **Pin the tested candidate.** Read the merged promotion’s `headRefOid` from `gh pr view "$promotion" --json state,baseRefName,headRefName,headRefOid,mergeCommit`. Confirm the PR merged from main into release and its head passed both required checks. Set `candidate` to that head, verify its root package version, and confirm its tree matches the promotion merge with `git diff --exit-code "$candidate" "$merge"`.

   In an isolated checkout at `$candidate`, use the relevant verification skills to drive the journeys that changed since the previous release. For mobile, use the affected device class and platform, including both orientations for shared tablet changes. Record the candidate SHA, CI link, journeys driven and any outstanding proof.
4. **Rehearse build or release changes.** Use `gh workflow run release.yml --ref main` when the build or release workflow changed. Dispatch while `main` points at `$candidate`, then verify the rehearsal's `headSha` and successful `mac` job. If `main` advanced before rehearsal, qualify the new candidate with the owner. The tag workflow verifies signing, notarization and Gatekeeper acceptance before publishing the Mac artifacts.
5. **Tag.** Tag the qualified SHA with `git tag -a "v$version" "$candidate" -m "Porcelain $version"`, then push that tag with `git push origin "refs/tags/v$version"`. The workflow validates the version, the merged promotion and the exact qualified tree. Re-runs preserve an existing GitHub release and skip an npm version that is already published.
6. **Confirm.** Watch `gh run list --workflow release.yml`. The release is done when `npm view @fabiofiorita/porcelain dist-tags` shows the version as `latest` and the GitHub release carries `Porcelain-<version>-arm64.dmg`, `Porcelain-<version>-arm64-mac.zip` and `latest-mac.yml`.

## When it fails

- **Before anything publishes** (the version or mac job): fix on `main` and qualify the corrected commit with the owner. Delete the tag (`git push origin :refs/tags/v<version>`) and tag the newly qualified SHA.
- **GitHub release job:** inspect whether the release was created, then re-run the failed jobs for a transient failure. A re-run finishes uploading and publishing an interrupted draft, or keeps an already published release and its assets, then continues to npm.
- **npm job:** the GitHub release and Mac update feed are already available. Re-run the failed jobs for a transient failure; the packed package is checked before publishing and the publish step skips a version npm already has.
- **npm-check job:** the GitHub release and npm publication have finished. This job waits up to 30 minutes for npm processing and propagation, then checks the installed CLI version. If it still fails, inspect npm availability or the reported CLI error and re-run only the failed job after resolving it. This failure cannot block the GitHub release or Mac updates.
- **After either GitHub or npm publishes:** never move the tag or reuse the version for different code; bump instead if a code change is needed.

## What it relies on

- Repository secrets: `CSC_LINK` and `CSC_KEY_PASSWORD` (the Developer ID certificate as a base64 `.p12`), `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`.
- An npm trusted publisher on `@fabiofiorita/porcelain` for this repository and `release.yml`. npm needs no token.

Installed services update through Settings → Update or `porcelain service update`. The Mac app updates itself from Settings → Update: it reads `latest-mac.yml` from the newest GitHub release, downloads the zip of the signed app it names, and restarts into it. Only release builds carry the update feed; a local build (`pnpm desktop:build`, `pnpm dev --desktop`) reports updates as unavailable. Apps from 0.65.1 and earlier have no updater: install the first self-updating version from its disk image once.

## Signed local verification

For packaged-app verification without Apple submission, run
`pnpm desktop:build --signed-verification` from an isolated checkout at the exact
candidate commit on macOS. It requires the existing
`PORCELAIN_MAC_SIGNING_IDENTITY` and optionally uses `PORCELAIN_MAC_KEYCHAIN`.
A missing, blank or ad-hoc (`-`) identity is refused before staging; the signer
validates the configured identity normally. No Apple ID, app-specific password
or team environment is required.

This mode uses the same hardened runtime, project release entitlements, ASAR
layout and locked Electron fuses as `--release`. It returns only the signed app
under `dist/desktop`, with no notarization, stapling, update feed, disk image,
update archive or publication. It proves signed packaged runtime behavior;
notarization and Gatekeeper distribution acceptance remain separate release
proofs. Do not install the candidate into Applications or use installed app data:
launch its absolute executable with a disposable profile and fixture repository.
The default development build and notarized `--release` path retain their
existing behavior. `--signed-verification` and `--release` are mutually exclusive.

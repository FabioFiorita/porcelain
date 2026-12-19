---
name: release
description: Release a new Porcelain version (the npm package and the notarized Mac app) by bumping the version and pushing a tag. Use when asked to release, publish or cut a version.
---

# Release

The version in the root `package.json` is the one version for the npm package `@fabiofiorita/porcelain`, the Mac app and its server, and the iOS and Android app. Version 1.0.0 is already live on the App Store and Google Play, so a release that delivers a new mobile store binary must be 1.0.1 or later. Pushing a tag `v<version>` runs `.github/workflows/release.yml`: it builds the notarized Mac disk image and the update files, creates the GitHub release with them and generated notes, then checks the packed npm package and publishes it. A final, separate job installs the published package from npm. The releasing agent then rewrites those notes for users (step 7). The owner approves every release.

1. **Bump.** Set `version` in the root `package.json` (minor for features, patch for fixes). Open a pull request `Release <version>`. It is a one-way door: merge it once the owner approves and CI is green.
2. **Promote.** Before opening a PR, look up CI for the current `main` commit on GitHub.

   ```sh
   repo=FabioFiorita/porcelain
   candidate=$(gh api "repos/$repo/git/ref/heads/main" --jq .object.sha) &&
     gh run list --repo "$repo" --workflow ci.yml --event push --branch main --commit "$candidate"
   ```

   Open the run from the list with `gh run view <run-id> --repo "$repo"` and confirm both the workflow and its `main checks` job succeeded. If the run is missing, queued, or in progress, check again later. A newer `main` push cancels a queued run, so a cancelled run means `main` moved: check CI for the new SHA. If it fails, inspect the failed jobs and fix the failure on `main` or rerun a transient failure. Recheck the GitHub `main` SHA just before opening the PR. If it changed, check CI for the new SHA first.

   Open the PR from this repository’s `main` into `release`. The `release checks` gate links to the successful run for the exact PR head when the promotion merge has the same tree. If that run is unavailable or the merge has a different tree, the promotion runs the same full suites. Either way it also runs the Mac desktop suite, which no merge to `main` runs. When `desktop-e2e-mac` is cancelled without starting, no Mac runner picked it up: rerun that job. Fix failures on main. Once `release checks` passes on the PR head, merge it with `gh pr merge "$promotion" --merge --match-head-commit <head>`.

   While the promotion qualifies, merge only fixes it waits for into `main`. When a fix made during qualification fails twice, restore the previous release's behavior for that area instead of patching again, and redesign it on `main` after the tag.

3. **Pin the tested candidate.** Read the merged promotion’s `headRefOid` from `gh pr view "$promotion" --json state,baseRefName,headRefName,headRefOid,mergeCommit`. Confirm the PR merged from main into release and its head passed `release checks`. Set `candidate` to that head, verify its root package version, and confirm its tree matches the promotion merge with `git diff --exit-code "$candidate" "$merge"`.

   In an isolated checkout at `$candidate`, use the relevant verification skills to drive the journeys that changed since the previous release. For mobile, use the affected device class and platform, including both orientations for shared tablet changes. Record the candidate SHA, CI link, journeys driven and any outstanding proof.

4. **Rehearse build or release changes.** Use `gh workflow run release.yml --ref main` when the build or release workflow changed. Dispatch while `main` points at `$candidate`, then verify the rehearsal's `headSha` and successful `mac` job. If `main` advanced before rehearsal, qualify the new candidate with the owner. The tag workflow verifies signing, notarization and Gatekeeper acceptance before publishing the Mac artifacts.
5. **Tag.** Tag the qualified SHA with `git tag -a "v$version" "$candidate" -m "Porcelain $version"`, then push that tag with `git push origin "refs/tags/v$version"`. The workflow validates the version, the merged promotion and the exact qualified tree. Re-runs preserve an existing GitHub release and skip an npm version that is already published.
6. **Confirm.** Watch `gh run list --workflow release.yml`. The release is done when `npm view @fabiofiorita/porcelain dist-tags` shows the version as `latest` and the GitHub release carries `Porcelain-<version>-arm64.dmg`, `Porcelain-<version>-arm64-mac.zip` and `latest-mac.yml`.
7. **Write the notes.** Read the release body with `gh release view "v$version" --json body --jq .body` and each listed pull request's "What and why". Write notes for Porcelain's users, not its contributors: one sentence on what matters most, then `### New`, `### Improved` and `### Fixed` with one short plain sentence per change people will notice, each citing its pull requests as `([#123](https://github.com/FabioFiorita/porcelain/pull/123))`. Leave out release, CI, test and internal tooling changes unless users would notice them. Keep GitHub's generated list below them inside `<details><summary>Every pull request</summary>`. Publish with `gh release edit "v$version" --notes-file <file>`.

## When it fails

- **Before anything publishes** (the version or mac job): fix on `main` and qualify the corrected commit with the owner. Delete the tag (`git push origin :refs/tags/v<version>`) and tag the newly qualified SHA.
- **GitHub release job:** inspect whether the release was created, then re-run the failed jobs for a transient failure. A re-run finishes uploading and publishing an interrupted draft, or keeps an already published release and its assets, then continues to npm.
- **npm job:** the GitHub release and Mac update feed are already available. Re-run the failed jobs for a transient failure; the packed package is checked before publishing and the publish step skips a version npm already has.
- **npm-check job:** the GitHub release and npm publication have finished. This job waits up to 30 minutes for npm processing and propagation, then checks the installed CLI version. If it still fails, inspect npm availability or the reported CLI error and re-run only the failed job after resolving it. This failure cannot block the GitHub release or Mac updates.
- **Mobile delivery** (`mobile-delivery.yml`, started by a successful tagged release): its iOS and Android production jobs run independently, publishing an OTA update or building a new binary when the native runtime changed and submitting new production binaries to TestFlight and Google Play internal testing. Re-run a failed job only when its build failed; the re-run starts a new build or waits for a matching one still in progress. When only the store submission failed, run the `eas submit` command from the job summary instead, because a re-run would find the finished build and publish an OTA update without submitting it. It cannot block the GitHub release or npm.
- **After either GitHub or npm publishes:** never move the tag or reuse the version for different code; bump instead if a code change is needed.

## What it relies on

- Repository secrets: `EXPO_TOKEN` for mobile delivery, `CSC_LINK` and `CSC_KEY_PASSWORD` (the Developer ID certificate as a base64 `.p12`), `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`.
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

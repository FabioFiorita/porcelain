# Release operations

## When it fails

- **No Mac runner** (a Mac job is cancelled after 15 minutes without running a step): `restart-mac.yml` restarts the release or promotion run up to eight times, about two hours. After that, re-run the failed jobs by hand. To stop the restarts, cancel the run while it is in progress. Do that before tagging another version, or the old one can publish after the new one.
- **Before anything publishes** (the version or mac job): fix on `main` and qualify the corrected commit with the owner. Delete the tag (`git push origin :refs/tags/v<version>`) and tag the newly qualified SHA.
- **GitHub release job:** inspect whether the release was created, then re-run the failed jobs for a transient failure. A re-run finishes uploading and publishing an interrupted draft, or keeps an already published release and its assets, then continues to npm.
- **npm job:** the GitHub release and Mac update feed are already available. Re-run the failed jobs for a transient failure; the packed package is checked before publishing and the publish step skips a version npm already has.
- **npm-check job:** the GitHub release and npm publication have finished. This job waits up to 30 minutes for npm processing and propagation, then checks the installed CLI version. If it still fails, inspect npm availability or the reported CLI error and re-run only the failed job after resolving it. This failure cannot block the GitHub release or Mac updates.
- **Mobile delivery** (`mobile-delivery.yml`, started by a successful tagged release): its iOS and Android production jobs run independently and cannot block the GitHub release or npm. Each publishes an OTA update when a finished build has the same native runtime, and otherwise builds a new binary. Then it submits that binary to TestFlight or Google Play internal testing, unless the store already has it. Re-run a failed job after fixing the cause: it submits the finished build or waits for one in progress. After a forced build, start the workflow from the tag without **force_build** instead, because a re-run would build again. EAS keeps a build for 30 days. After that it can't be submitted, the summary says so, and only **force_build** makes one that can.
- **After either GitHub or npm publishes:** never move the tag or reuse the version for different code; bump instead if a code change is needed.

## Withdraw a bad release

A withdrawal stops the spread. Most installed copies stay on the bad version, so also revert the change on `main` and release the next version. Every step is public and needs the owner's approval. `<bad>` and `<previous>` are versions.

1. **Runs in progress** (never tried): list the bad version's runs with `gh run list --branch v<bad>` and `gh run list --workflow mobile-delivery.yml`, and cancel any still going with `gh run cancel <id>`. A late npm job would move `latest` again, and a late delivery would still reach phones. Cancelling a run may leave its build or submission going on EAS, so cancel that on expo.dev too.
2. **GitHub and Mac app** (never tried): run `gh release edit v<bad> --draft`. The previous release becomes the latest one, and with it the Mac app's update feed. A Mac that already updated never goes back. Do not re-run the bad version's Release workflow, because it publishes the draft again.
3. **npm** (never tried): the owner, signed in to npm, runs `npm dist-tag add @fabiofiorita/porcelain@<previous> latest`. New installs then get the previous version, and servers stop offering the bad one.
4. **Servers that already updated** (covered by the installer's tests, never tried on a real server): on each machine run `npx @fabiofiorita/porcelain@<previous> service update --allow-downgrade`. If the bad version changed the database, the previous one refuses it and the updater puts the bad version back. The way out loses everything saved since the update, so ask first: stop `porcelain.service`, move `inventory.sqlite` and its `-wal` and `-shm` files out of the data directory (`~/.porcelain` by default), keep them, copy in the ones from `~/.local/share/porcelain/service/database-backups/<date>-<previous>-<id>`, and run the command again. The last three updates have a backup.
5. **Phones** (never tried): after step 2, run `gh workflow run mobile-delivery.yml --ref v<previous>`. It publishes the previous version as an OTA update, which phones apply on a later cold launch. This only helps when both versions share a native runtime. A new store binary cannot be taken back, so fix it with the next release.

### Rehearse it with the next release

Ask for this together with the release approval, and do it once the new version is confirmed, healthy and has no runs in progress. Here `<bad>` is the new version.

1. Draft it. Check that `gh api repos/FabioFiorita/porcelain/releases/latest --jq .tag_name` names the previous version and that a Mac still on that version is offered nothing.
2. Move npm's `latest` back, and check it with `npm view @fabiofiorita/porcelain dist-tags`.
3. If `git diff v<previous> v<bad> -- packages/storage/src/db/migrate.ts` adds no migration, take one server back with `--allow-downgrade` and check that its projects and comments open. Otherwise skip this: never swap in a database backup for a rehearsal, because it loses what was saved since the update.
4. If both versions share a native runtime, deliver the previous version to phones and check the version in the app's settings after two cold launches.
5. Undo it all: `gh release edit v<bad> --draft=false --latest`, `npm dist-tag add @fabiofiorita/porcelain@<bad> latest`, `porcelain service update`, and `gh workflow run mobile-delivery.yml --ref v<bad>`.
6. For each step you ran, replace "never tried" above with the version and date. Correct whatever went differently.

The same release is also the first real run of the delivery script's store check. Google Play got Android build 7 (1.1.0) by hand and EAS recorded only a failed submission, so if that build still matches, expect the Android summary to say that the store already has it, or from 5 January that the build has expired. That submission failed because its EAS service account key belonged to a deleted Google Cloud project. The key was replaced the same day, but no submission has used the new one yet.

## What it relies on

- The GitHub environment `production`, which admits only `main` and `v*` tags. The Mac, npm and mobile delivery jobs run in it, so a rehearsal runs only from `main`. It holds `EXPO_TOKEN` for mobile delivery, `CSC_LINK` and `CSC_KEY_PASSWORD` (the Developer ID certificate as a base64 `.p12`), and `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_PRIVATE_KEY_B64` for notarization: a separate App Store Connect team key with the Developer role, its `.p8` file as base64. `APPLE_TEAM_ID` is there for the Apple ID password below.
- Repository secrets, which a workflow on any branch can read:
  - Older copies of `EXPO_TOKEN`, `CSC_LINK`, `CSC_KEY_PASSWORD` and `APPLE_TEAM_ID`. After the first release that runs in `production`, delete the last three. Keep `EXPO_TOKEN` until v1.7.1 is no longer the version you would take phones back to: delivering that tag runs its own workflow, which doesn't use the environment.
  - `APPLE_ID` and `APPLE_APP_SPECIFIC_PASSWORD`. The Mac job notarizes with them only while none of the three `ASC_` secrets is set. With only some of the three set, it fails. After the first release notarized with the key, remove this fallback from the Mac job and `scripts/desktop-build-settings.ts`, delete both secrets and the environment's `APPLE_TEAM_ID`, and revoke the password at account.apple.com.
- An npm trusted publisher on `@fabiofiorita/porcelain` for this repository and `release.yml`. npm needs no token. The current publisher predates the `production` environment. Every rehearsal asks npm whether it accepts the publishing job, shows yes or no on the run's page and publishes nothing.
  - A yes means npm recognises a publisher for this job. It doesn't check that the publisher allows `npm publish`. The one that published v1.7.1 does.
  - After a yes the release can go ahead. A publisher that names `production` is still safer, because without it a changed `release.yml` on any branch could publish. That only helps once the old publisher is deleted, since any one that matches is enough.
  - After a no, the owner adds a publisher on npmjs.com that names `production` and allows `npm publish`, which is off by default, and keeps the old one. The release must publish within two days of that, or the new publisher expires. Re-run only the `npm` job of the rehearsal until it says yes: others report that npm can take hours to accept a new publisher. After the publish, delete the old one.
  - If the npm job is refused, correct the publisher and rerun the failed job.

Installed services update through Settings → Update or `porcelain service update`. The Mac app updates itself from Settings → Update: it reads `latest-mac.yml` from the newest GitHub release, downloads the zip of the signed app it names, and restarts into it. Only release builds carry the update feed; a local build (`pnpm desktop:build`, `pnpm dev --desktop`) reports updates as unavailable. Apps from 0.65.1 and earlier have no updater: install the first self-updating version from its disk image once.

## Signed local verification

For packaged-app verification without Apple submission, run
`pnpm desktop:build --signed-verification` from an isolated checkout at the exact
candidate commit on macOS. It requires the existing
`PORCELAIN_MAC_SIGNING_IDENTITY` and optionally uses `PORCELAIN_MAC_KEYCHAIN`.
A missing, blank or ad-hoc (`-`) identity is refused before staging; the signer
validates the configured identity normally. No notarization credentials are
required.

This mode uses the same hardened runtime, project release entitlements, ASAR
layout and locked Electron fuses as `--release`. It returns only the signed app
under `dist/desktop`, with no notarization, stapling, update feed, disk image,
update archive or publication. It proves signed packaged runtime behavior;
notarization and Gatekeeper distribution acceptance remain separate release
proofs. Do not install the candidate into Applications or use installed app data:
launch its absolute executable with a disposable profile and fixture repository.
The default development build and notarized `--release` path retain their
existing behavior. `--signed-verification` and `--release` are mutually exclusive.

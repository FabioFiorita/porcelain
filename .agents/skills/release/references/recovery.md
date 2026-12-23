# Release operations

## When it fails

- **Before anything publishes** (the version or mac job): fix on `main` and qualify the corrected commit with the owner. Delete the tag (`git push origin :refs/tags/v<version>`) and tag the newly qualified SHA.
- **GitHub release job:** inspect whether the release was created, then re-run the failed jobs for a transient failure. A re-run finishes uploading and publishing an interrupted draft, or keeps an already published release and its assets, then continues to npm.
- **npm job:** the GitHub release and Mac update feed are already available. Re-run the failed jobs for a transient failure; the packed package is checked before publishing and the publish step skips a version npm already has.
- **npm-check job:** the GitHub release and npm publication have finished. This job waits up to 30 minutes for npm processing and propagation, then checks the installed CLI version. If it still fails, inspect npm availability or the reported CLI error and re-run only the failed job after resolving it. This failure cannot block the GitHub release or Mac updates.
- **Mobile delivery** (`mobile-delivery.yml`, started by a successful tagged release): its iOS and Android production jobs run independently and cannot block the GitHub release or npm. Each publishes an OTA update when a finished build has the same native runtime, and otherwise builds a new binary. Then it submits that binary to TestFlight or Google Play internal testing, unless the store already has it. Re-run a failed job after fixing the cause: it submits the finished build or waits for one in progress. After a forced build, start the workflow from the tag without **force_build** instead, because a re-run would build again.
- **After either GitHub or npm publishes:** never move the tag or reuse the version for different code; bump instead if a code change is needed.

## Withdraw a bad release

A withdrawal stops the spread. Most installed copies stay on the bad version, so also revert the change on `main` and release the next version. Every step is public and needs the owner's approval. `<bad>` and `<previous>` are versions.

1. **GitHub and Mac app** (never tried): run `gh release edit v<bad> --draft`. The previous release becomes the latest one, and with it the Mac app's update feed. A Mac that already updated never goes back. Do not re-run the bad version's Release workflow, because it publishes the draft again.
2. **npm** (never tried): the owner, signed in to npm, runs `npm dist-tag add @fabiofiorita/porcelain@<previous> latest`. Trusted publishing cannot move a tag. New installs then get the previous version, and servers stop offering the bad one.
3. **Servers that already updated** (covered by the installer's tests, never tried on a real server): on each machine run `npx @fabiofiorita/porcelain@<previous> service update --allow-downgrade`. If the bad version changed the database, the previous one refuses it and the updater puts the bad version back. The way out loses everything saved since the update, so ask first: stop `porcelain.service`, move `inventory.sqlite` and its `-wal` and `-shm` files out of the data directory (`~/.porcelain` by default), copy in the ones from `~/.local/share/porcelain/service/database-backups/<date>-<previous>-<id>`, and run the command again. The last three updates have a backup.
4. **Phones** (never tried): after step 1, run `gh workflow run mobile-delivery.yml --ref v<previous>`. It publishes the previous version as an OTA update, which phones apply on a later cold launch. This only helps when both versions share a native runtime. A new store binary cannot be taken back, so fix it with the next release.

### Rehearse it with the next release

Ask for this together with the release approval, and do it once the new version is confirmed and healthy. Here `<bad>` is the new version.

1. Draft it. Check that `gh api repos/FabioFiorita/porcelain/releases/latest --jq .tag_name` names the previous version and that a Mac still on that version is offered nothing.
2. Move npm's `latest` back, and check it with `npm view @fabiofiorita/porcelain dist-tags`.
3. Take one real server back with step 3, then check that its projects and comments open.
4. If both versions share a native runtime, deliver the previous version to phones and check the version in the app's settings after two cold launches.
5. Undo it all: `gh release edit v<bad> --draft=false --latest`, `npm dist-tag add @fabiofiorita/porcelain@<bad> latest`, `porcelain service update`, and `gh workflow run mobile-delivery.yml --ref v<bad>`.
6. Replace "never tried" above with the version and date, and correct whatever went differently.

The same release is also the first real run of the delivery script's store check. Google Play got Android build 7 (1.1.0) by hand and EAS recorded only a failed submission, so if that build still matches, expect the Android summary to say that the store already has it.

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

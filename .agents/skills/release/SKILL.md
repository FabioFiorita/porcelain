---
name: release
description: Qualify and publish a Porcelain release to npm and GitHub, including the notarized Mac app and follow-up mobile delivery.
---

# Release

Get owner approval for every release and fresh review before approval of each one-way PR head. Check [credentials, signed local verification and recovery](references/recovery.md) before starting. The root `package.json` version covers npm, Mac, server and mobile.

## Qualify main

1. Bump the root version (minor for features, patch for fixes). Open `Release <version>` as a one-way PR. Merge after owner approval and green CI.
2. Check the latest main push before opening the promotion.

```sh
repo=FabioFiorita/porcelain
candidate=$(gh api "repos/$repo/git/ref/heads/main" --jq .object.sha) &&
  gh run list --repo "$repo" --workflow ci.yml --event push --branch main --commit "$candidate"
```

Use `gh run view <run-id> --repo "$repo"` to confirm workflow and `main checks` success. Wait for pending or missing runs. Recheck main immediately before opening and after cancellation. Qualify any newer SHA. Fix failures on main or rerun transient failures.

3. Promote this repository's main into release. Identical trees can reuse successful main CI. Otherwise full suites run. Both require Mac desktop tests. A Mac job cancelled before runner pickup restarts itself up to eight times. During qualification merge only required fixes to main. After two failed fixes restore the previous behavior and redesign after tagging. Once `release checks` passes on the approved head use `gh pr merge "$promotion" --merge --match-head-commit <head>`.
4. Run `gh pr view "$promotion" --json state,baseRefName,headRefName,headRefOid,mergeCommit`. Confirm merged main into release and passing release checks on that head. Set `candidate` to headRefOid and `merge` to the merge SHA. Check the root version and `git diff --exit-code "$candidate" "$merge"`.
5. In an isolated checkout at that candidate, drive changed journeys since the previous release with the relevant verification skills. Cover affected mobile platforms and device classes, both orientations for shared tablet changes. Record SHA, CI link, journeys and gaps.
6. For build or release workflow changes run `gh workflow run release.yml --ref main` while main equals the candidate. Verify rehearsal headSha and successful mac job, and read on the run's page whether [npm lets the job publish](references/recovery.md#what-it-relies-on). If main moved, qualify the new candidate with the owner.

## Publish and confirm

Tag only the qualified head. The tag workflow verifies signing, notarization and Gatekeeper before publishing Mac assets, then publishes and checks npm.

```sh
git tag -a "v$version" "$candidate" -m "Porcelain $version"
git push origin "refs/tags/v$version"
gh run list --workflow release.yml
npm view @fabiofiorita/porcelain dist-tags
```

Confirm the version is latest and GitHub carries `Porcelain-<version>-arm64.dmg`, `Porcelain-<version>-arm64-mac.zip` and `latest-mac.yml`. After GitHub or npm publishes, never move the tag or reuse the version for changed code. Follow [job recovery](references/recovery.md) for failures, including mobile delivery. [Withdraw a bad release](references/recovery.md#withdraw-a-bad-release) only with owner approval.

Read `gh release view "v$version" --json body --jq .body` and each listed PR's What and why. Lead with the most important user change. Under `### New`, `### Improved` and `### Fixed` give one short sentence per visible change with links like `([#123](https://github.com/FabioFiorita/porcelain/pull/123))`. Omit internal work. Keep the generated list below in `<details><summary>Every pull request</summary>`. Publish with `gh release edit "v$version" --notes-file <file>`.

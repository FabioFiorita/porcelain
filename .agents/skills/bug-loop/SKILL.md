---
name: bug-loop
description: Take one reported Porcelain bug from triage to a draft pull request, reproducing it twice before any fix and proving the fix with a test and before-and-after evidence; every stage can stop the line. Use when asked to work a bug report or issue end to end. Runs on demand, never on a schedule.
---

# Bug loop

From the repository root, `L=.agents/skills/bug-loop/scripts/cli`. The CLI keeps a case per issue outside the checkout and refuses any step whose gate is not met; run `$L status <issue>` for the next step. A stop is a good outcome: it keeps unproven work out of the next stage.

Work in your own clean worktree on the commit the report is about; the CLI keeps one set of cases per worktree. If an open pull request already references the issue, the case is a verification of that pull request, not a second fix.

## 1. Triage

`$L open <issue>` records the base commit and writes `context.md`: the report, comments, pull requests that reference it, similar issues and candidate feature maps. Read it, the selected map and the recent history of the code the map names (`git log -p` on the owning files).

Decide one verdict with `$L triage <issue> --verdict ... --reason ...`:

- `bug`: a mapped surface fails a promise the product makes. Name the `--surface`, the `--map`, the correct final state (`--expected`) and the broken one (`--broken`) where they diverge. A loading state or a setup step is never the broken state.
- `expected`, `duplicate`, `existing-fix`, `unclear`: stop, and say why on the issue.
- `needs-decision`: the fix changes product behaviour the report leaves open (the issue says "decide", or two reasonable behaviours conflict). Stop and bring the question to the owner with a recommendation.

For the server, the route's contract in `packages/contracts/src` is the map. No map covers the feature: stop as `unclear` rather than inventing a path.

## 2. Reproduce twice

Start the surface's verification (the `web-verify` or `server-verify` CLI, or the `desktop-verify` or `mobile-verify` skill) on the base and follow the map to the reported path. Drive what a person does; state inspection may confirm the broken state, never cause it. Capture the final state that tells correct from broken: a screenshot, a recording, or for the server the HTTP transcript.

Record it with `$L repro <issue> --evidence <file>... --observed "<what the evidence shows>"`. Reset the fixture (restart the instance or undo the setup) and repeat the same path for the second attempt; evidence older than the previous attempt is refused. The CLI refuses attempts off the clean base.

After a fair attempt with the reported steps, the reporter's platform and the map's states, stop with `$L stop <issue> --reason "could not reproduce: <what you saw>"`. Do not widen the search until something breaks.

## 3. Fix and prove

Trace the broken state to the first place the system went wrong, then make the smallest fix that changes that outcome. Write the regression test at the cheapest layer that states the promise (AGENTS.md, Testing), new or changed with the fix.

`$L prove <issue> --test <file>... --fails-with "<text>"` puts every non-test file back to the base, runs the tests (they must fail and print `<text>`), restores the fix and runs them again (they must pass), and records both outputs. Make `<text>` part of the failing assertion's message, such as `Received element with focus`, so a crash, a missing browser or a compile error cannot pass for the bug. Pass `--command` when the test needs another runner, for example `"pnpm --dir apps/web exec vp test run --config vitest.config.ts spec/integration/<file> -t '<test name>'"`. When no automated test can state the promise, `--untestable "<why>"` records the reason for the reviewer instead.

If the fix grows past the bug, touches a contract other clients follow or needs a product choice, stop with the reason; that is a fixer's verdict, like triage's.

## 4. After, twice

Restart the instance on the fix, drive the same path, and record `$L after <issue> --evidence ... --observed ...` twice. The evidence must show the correct final state named in triage.

## 5. Draft pull request

`$L report <issue>` writes `body.md` from the template with the repro, both test runs and the before-and-after evidence, and prints the `gh pr create --draft` command with its attachments. Fill the placeholders (what changed and why, surfaces, risks), then open the pull request as a draft. The owner reviews the evidence before the code.

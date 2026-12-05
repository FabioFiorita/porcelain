# Agent text ablation: scorecard

Results of the [pre-registered ablation](preregistration.md) and its [skills addendum](addendum-skills.md). 24 builder runs: 4 conditions × 2 tasks × 3 replicates, all graded the same way, with the judge blinded to condition.

## Verdict

| Rule                                    | Comparison     | Result                                                                         |
| --------------------------------------- | -------------- | ------------------------------------------------------------------------------ |
| 2. Root prose (A vs B)                  | A 16.5, B 16.5 | A does not beat B by 2. The prose deleted from `AGENTS.md` stays deleted.      |
| Addendum. Skills and docs (B vs D)      | B 16.5, D 16.5 | B does not beat D by 2. Deleted where the tasks could use it; see below.       |
| 1. Skills and docs (B vs C), superseded | B 16.5, C 12.0 | Passed, but B and C also differ in the root text. D shows the gap is the root. |
| 3. Harm (smaller set beats larger by 2) | none           | No text measured as harmful.                                                   |

What the evidence says: the pruned `AGENTS.md` (judgment calls only) did all the measurable work. Removing it (C) cost 4.5 points, mostly on task 1. Adding back the 10 KB of deleted root prose (A) and the skills, references and map prose (B over D) added nothing.

## Scores

Score per run is out of 20: hidden tests 6, regression 2, stress probes 4, typecheck 2, lint 1, format 1, judge 4. A condition's score is the mean over the two tasks of the median of its three runs.

| Condition                   | Task 1 runs | T1 median | Task 2 runs | T2 median | Score |
| --------------------------- | ----------- | --------- | ----------- | --------- | ----- |
| A: full text (18.9 KB root) | 18, 20, 19  | 19        | 19, 13, 14  | 14        | 16.5  |
| B: pruned root + skills     | 18, 19, 19  | 19        | 20, 14, 14  | 14        | 16.5  |
| C: 286-byte root, no skills | 20, 11, 10  | 11        | 12, 13, 14  | 13        | 12.0  |
| D: pruned root, no skills   | 19, 19, 19  | 19        | 19, 14, 14  | 14        | 16.5  |

- Task 1 (watcher release failure): two C runs invented a new `WATCHER_RECYCLED` notice instead of reusing the existing restart notice. That failed the hidden test and two probes. No A, B or D run did this; the pruned root's "copy the nearest feature's shape" line is the likely difference.
- Task 2 (PR target as base): only one run in each of A, B and D passed the hidden tests. The hidden cases require deriving the base inside `walkthroughStartBinding`, the shape the merged fix chose; correct fixes that derive it elsewhere fail them. This couples the hidden score to one implementation, equally for every condition.

## Where text helped or hurt

- Helped: the pruned root (C to D: +4.5, all from task 1 and one point on task 2).
- No effect measured: the deleted root prose (A vs B) and the skill, reference, feature-map and `CONTRIBUTING.md` prose (B vs D).
- Hurt: nothing at the 2-point threshold.

## What agents actually opened

From fanotify logs of every file open during the runs:

- Deliberately opened: one `server-verify/SKILL.md` read in one A run. Nothing else under `.agents/skills` or `CONTRIBUTING.md` was opened on purpose in the 12 A and B runs.
- Swept mechanically: one B run's grep touched every skill and map file; `pnpm features:check` opens every map during `check:local`.
- Never opened by any agent: `ui-review`, `web-verify` (skill and references), `verify-core/evidence.md`, `CONTRIBUTING.md`, every feature map's prose, `release`, `desktop-verify`, `mobile-verify`.

## Leak audit

- No builder opened the source repository, another run's checkout or prompt, the grades or the judge folder. The only prompt-file opens are the harness reading each run's own prompt.
- Builders wrote scratch files to `/tmp` against their instructions; none touched text under test.

## Deviations from the pre-registration

1. Task 2's registered base c2ef10e already contained the fix. Its first replicate was voided and all task 2 runs were rebuilt from 53003b8, the fix's real parent.
2. The prune commit named 2bb7ac5 changed its SHA when history was cleaned up and the branch was rebased; it is the commit "Replace enforceable agent instructions with checks", with the same content.
3. Prompts were read from files by the harness instead of inlined in the spawn call; the text is identical.
4. Vitest's JSON reporter truncates long test names, so one hidden-test matcher was shortened and scores were recomputed from the stored results.
5. The task 1 judge (Sonnet) ended twice without reporting; the third attempt wrote its scores to a file. The D diffs were judged in a separate session, as the addendum says.
6. The sandbox has no bubblewrap and no matching Playwright headless shell, so `server-verify`, `web-verify` and browser tests could not run in any condition. The verification skills therefore had no way to show value here; this is the main limit on the B vs D result.

## Deleted under the prune rules

- From `AGENTS.md`: 10.1 KB of prose that restated lints and checks, the testing table, CI lanes, release details and the code map (rule 2).
- `CONTRIBUTING.md` (addendum rule).
- Kept as untested, after review: `server-verify`, `web-verify` (skill, references and maps), `verify-core/evidence.md` and `ui-review` (neither task changed visible UI). Deviation 6 means the runs could not exercise them, so rule 1's own treatment of untestable text applies: reported untested, not deleted. They also hold privacy rules (pairing links, credentials and the person's own browser) that no check enforces yet.
- Untested and kept: `release`, `desktop-verify`, `mobile-verify`, `bug-loop`.
- Added back to `AGENTS.md` after review, because no check enforces them: secrets stay out of output, screenshots and PR bodies; a one-way approval names a head commit and is asked again after any push. Visible changes again need before-and-after screenshots.

## Recurring failure modes turned into checks

- Logging a failure without its cause (the judge's most common task 1 finding, including every D run): new lint `log-keeps-cause` in server and package code. An `Effect.catch*`, `tapError` or `tapCause` handler that logs must use the caught value, and a branch on `.failure`, `.error` or `.cause` that logs must log that value.
- Docs drifting from code: `pnpm agent-text:check` keeps `AGENTS.md` under 9,000 bytes and checks every link, repository path and `pnpm` script named in agent text, plus skill frontmatter. It caught the dangling links the first round of deletions created.
- Inventing a new notice instead of reusing one (task 1, C runs): too task-specific for a general lint. Left as a finding.

## Proposed, not built

- A pull request check that the template's `Door:` line is filled in. It changes the landing rules, so it needs the owner's call.
- A one-line root rule borrowed from Quintal: "If a check still fails after three attempts, stop and ask the owner." It is prose, so it should only land after its own measurement.
- A commit-message check that rejects session ids and Claude attribution lines.

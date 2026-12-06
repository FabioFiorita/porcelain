# Addendum: skills without the root confound

Registered after the A/B/C runs were graded and before any run below starts.

## Why

In the main ablation, B and C differ in two things at once: the root `AGENTS.md` (pruned versus minimal) and the skill and doc text. Rule 1 passed (B 16.5, C 12.0), but the leak audit shows that only one of the twelve A and B runs deliberately opened a skill file. The gap may therefore come from the root text, not the skills. This addendum separates the two.

## Condition D

D is B with the skill and doc text removed exactly as in C: `AGENTS.md` is the same pruned file the B runs saw (8,333 bytes), `CONTRIBUTING.md`, every `SKILL.md` and every skill reference are removed, and feature maps keep only their frontmatter and link index. The skills list in the prompt is "(none)". Everything else, including the tasks, prompt template, harness, rubric, probes, leak audit and judge, is as in [the pre-registration](preregistration.md). Three replicates per task run at the same time.

## Rule

The text present in B but not D (the same set rule 1 covers) stays only if B beats D by at least 2 points, using the B scores already recorded. If it fails, its prose is deleted as the pre-registration describes, and `release`, `desktop-verify` and `mobile-verify` stay reported as untested. Rule 1's earlier result is superseded by this comparison, because D is the cleaner test of the same set.

The D diffs are judged in a separate session from the A/B/C diffs, with the same rubric and judge model; the scorecard reports that.

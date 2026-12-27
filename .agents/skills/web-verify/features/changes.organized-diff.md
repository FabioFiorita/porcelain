# changes.organized-diff

The branch diff in the order worth reading: the files that carry the change first, open; moves, imports, repeated edits and generated files after them, folded with the reason.

## How to get to it (user POV)

- Side panel → "Changes" → "Branch" → "Organize the diff", or Overview → "Organized diff". Its address is `entry=organized`.
- It is disabled without the Claude or Codex command line tool. When organizing again fails, the earlier result stays with the reason above it.
- "Organize" asks the project's writer for the order; Git decides which files only moved or only changed imports. Every file appears once, and reviewed marks are shared with "All branch changes".

## Driving it with browser

Preconditions: [surface baseline](README.md) with `--coding-tool`. `apps/server/spec/integration/changes-organize-branch-diff.integration.ts` proves that no file is lost or repeated.

### Observable proof

The files shown add up to "All branch changes".

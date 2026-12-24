import { expect, it } from 'vite-plus/test';
import { checkFailures } from './check-failures.ts';

const places = (log: string) =>
  checkFailures(log.split('\n')).found.map(
    ({ path, line, title }) => `${path}:${line ?? '-'} ${title}`,
  );

it('splits Vitest failures by test, with the line inside the test file and the original error', () => {
  const log = `
 ✓ src/ok.spec.ts (3 tests)
 FAIL guardrail planted rule: not a test file
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯

 FAIL   @app/server  apps/server/src/total.spec.ts > cart > adds up
AssertionError: expected 3 to be 4

- Expected
+ Received

 ❯ helper apps/server/src/helper.ts:3:1
 ❯ apps/server/src/total.spec.ts:12:20
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/3]⎯

 FAIL  |web (chromium)| spec/open.test.tsx > opens
 FAIL  |web (chromium)| spec/open.test.tsx > closes
Error: Test timed out in 5000ms.
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/3]⎯

 FAIL  |web (chromium)| spec/open.test.tsx > opens
Error: Second try failed too.
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/3]⎯

 FAIL  |web (chromium)| spec/broken.test.tsx [ spec/broken.test.tsx ]
Error: Failed to import test file
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/4]⎯
 Test Files  3 failed (4)
 stray last line`;
  expect(places(log)).toEqual([
    'apps/server/src/total.spec.ts:12 cart > adds up',
    'spec/open.test.tsx:- opens',
    'spec/open.test.tsx:- closes',
    'spec/broken.test.tsx:- Error: Failed to import test file',
  ]);
  const { found } = checkFailures(log.split('\n'));
  expect(found[0]?.summary).toBe('AssertionError: expected 3 to be 4');
  expect(found[0]?.lines.at(-1)).toBe(' ❯ apps/server/src/total.spec.ts:12:20');
  expect(found[1]?.lines).toEqual([
    'Error: Test timed out in 5000ms.',
    '',
    'Error: Second try failed too.',
  ]);
});

it('splits Playwright failures and leaves out the ones that passed on a retry', () => {
  const log = `
  1) [web] › spec/e2e/shell.e2e.ts:6:3 › shell › keeps its place ────────

    Error: expect(received).toBeCloseTo(expected)

        at /home/runner/work/app/app/apps/web/spec/e2e/shell.e2e.ts:64:38

    attachment #1: screenshot (image/png) ─────────────
    test-results/shell.png

  2) [web] › spec/e2e/flaky.e2e.ts:9:1 › sometimes ──────────────────────

    Error: not this time

  1 failed
    [web] › spec/e2e/shell.e2e.ts:6:3 › shell › keeps its place ─────────
  1 flaky
    [web] › spec/e2e/flaky.e2e.ts:9:1 › sometimes ───────────────────────
  30 passed (4.5m)`;
  expect(places(log)).toEqual([
    'spec/e2e/shell.e2e.ts:64 shell › keeps its place',
  ]);
  expect(checkFailures(log.split('\n')).found[0]?.lines).toEqual([
    'Error: expect(received).toBeCloseTo(expected)',
    '',
    '    at /home/runner/work/app/app/apps/web/spec/e2e/shell.e2e.ts:64:38',
  ]);
});

it('splits types, lint, format and architecture, once per place and without warnings', () => {
  const log = `
src/cart.ts(3,5): error TS2322: Type 'A' is not assignable to type 'B'.
  Types of property 'x' are incompatible.
src/cart.ts(3,5): error TS2322: Type 'A' is not assignable to type 'B'.
src/pretty.ts:7:2 - error TS2304: Cannot find name 'y'.
src/cart.ts(9,1): warning TS377136: unstable
apps/web/src/a.ts:49:26: error porcelain(no-comments): Remove the comment.
apps/web/src/a.ts:50:1: warning style(x): Later.
/home/runner/work/app/app/src/b.ts
  12:5   error    'z' is never used  no-unused-vars
  13:1   warning  Prefer const       prefer-const

Checking formatting...

packages/files/src/search.ts (13ms)

Format issues found in above 1 files. Run without \`--check\` to fix.
Checking formatting...
All matched files use the correct format.
Checking formatting...
[warn] src/old style.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
lane-per-table: 5
  why: One lane per table, so writes never race.
  apps/server/src/run.ts:77 -> calls the store outside its lane
  apps/server/src/run.ts -> apps/server/src/other.ts
  ... 3 more (use --all)
5 violations; 3353 source files scanned; 26099 dependencies`;
  expect(places(log)).toEqual([
    "src/cart.ts:3 TS2322: Type 'A' is not assignable to type 'B'.",
    "src/pretty.ts:7 TS2304: Cannot find name 'y'.",
    'apps/web/src/a.ts:49 porcelain(no-comments): Remove the comment.',
    "src/b.ts:12 no-unused-vars: 'z' is never used",
    'packages/files/src/search.ts:- Not formatted',
    'src/old style.ts:- Not formatted',
    'apps/server/src/run.ts:77 lane-per-table: calls the store outside its lane',
    'apps/server/src/run.ts:- lane-per-table: apps/server/src/other.ts',
  ]);
  const { found, unlisted } = checkFailures(log.split('\n'));
  expect(unlisted).toBe(3);
  expect(found[0]?.lines).toHaveLength(2);
});

it('bounds the list and each error, and says how much it left out', () => {
  const many = Array.from(
    { length: 60 },
    (_, index) => `src/a.ts:${index + 1}:1: error rule(x): Wrong.`,
  );
  const long = [
    ' FAIL  src/a.spec.ts > prints a lot',
    ...Array.from({ length: 100 }, (_, index) => `line ${index}`),
    '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯',
  ];
  const { found, unlisted } = checkFailures([...long, ...many]);
  expect(found).toHaveLength(50);
  expect(unlisted).toBe(11);
  expect(found[0]?.lines).toHaveLength(80);
  expect(found[0]?.omitted).toBe(20);
  expect(checkFailures(['PASS everything', 'exit code 1'])).toEqual({
    found: [],
    unlisted: 0,
  });
});

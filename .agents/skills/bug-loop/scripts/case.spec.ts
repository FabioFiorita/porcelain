import { describe, expect, it } from 'vite-plus/test';
import {
  type Case,
  type Checkout,
  type Evidence,
  proved,
  reproduce,
  stop,
  triage,
  verifyAfter,
} from './case.ts';

const base = 'a'.repeat(40);
const fix = 'b'.repeat(40);
const opened: Case = {
  issue: 897,
  repository: 'owner/repo',
  title: 'Reviewed is enabled before every comparison loads',
  url: 'https://github.com/owner/repo/issues/897',
  base,
  opened: '2026-12-05T10:00:00.000Z',
  stage: 'triage',
  before: [],
  after: [],
};
const onBase: Checkout = { head: base, clean: true, changed: false };
const onFix: Checkout = { head: base, clean: false, changed: true };
const shot = (captured: string): Evidence[] => [
  { file: 'shot.png', sha256: captured, captured },
];
const bug = {
  verdict: 'bug' as const,
  reason: 'the header control saves while a comparison loads',
  surface: 'web' as const,
  map: '.agents/skills/web-verify/features/reviews.mark-file.md',
  expected: 'Reviewed is disabled until every comparison has loaded',
  broken: 'Reviewed is enabled while the untracked comparison loads',
};
const anyMap = () => true;

function reproduced(): Case {
  const triaged = triage(opened, bug, anyMap, '2026-12-05T10:01:00.000Z');
  const once = reproduce(
    triaged,
    onBase,
    shot('2026-12-05T10:02:00.000Z'),
    'Reviewed enabled',
    '2026-12-05T10:02:30.000Z',
  );
  return reproduce(
    once,
    onBase,
    shot('2026-12-05T10:03:00.000Z'),
    'Reviewed enabled again',
    '2026-12-05T10:03:30.000Z',
  );
}

describe('triage', () => {
  it.each([
    'expected',
    'duplicate',
    'existing-fix',
    'needs-decision',
    'unclear',
  ] as const)(
    'stops the line on a %s verdict and keeps the reason',
    (verdict) => {
      const record = triage(
        opened,
        { verdict, reason: 'see #12' },
        anyMap,
        'now',
      );
      expect(record.stage).toBe('stopped');
      expect(record.stopped).toEqual({
        stage: 'triage',
        reason: `triage: ${verdict}: see #12`,
        at: 'now',
      });
    },
  );

  it('refuses a bug without the correct and broken final states', () => {
    expect(() =>
      triage(
        opened,
        { ...bug, expected: undefined, broken: ' ' },
        anyMap,
        'now',
      ),
    ).toThrow(
      'a bug verdict needs --expected, --broken: the repro follows a feature map and must name the correct and the broken final state',
    );
  });

  it('refuses a bug whose feature map does not exist', () => {
    expect(() => triage(opened, bug, () => false, 'now')).toThrow(
      'feature map .agents/skills/web-verify/features/reviews.mark-file.md does not exist',
    );
  });

  it('moves a mapped bug to reproduce', () => {
    expect(triage(opened, bug, anyMap, 'now').stage).toBe('reproduce');
  });
});

describe('repro', () => {
  const triaged = triage(opened, bug, anyMap, '2026-12-05T10:01:00.000Z');

  it.each([
    [{ head: fix, clean: true, changed: true }, `HEAD is ${fix.slice(0, 12)}.`],
    [onFix, 'with uncommitted changes'],
  ])('refuses an attempt off the unmodified base', (checkout, detail) => {
    expect(() =>
      reproduce(
        triaged,
        checkout,
        shot('2026-12-05T10:02:00.000Z'),
        'seen',
        'now',
      ),
    ).toThrow(detail);
  });

  it('needs two attempts before the fix starts', () => {
    const once = reproduce(
      triaged,
      onBase,
      shot('2026-12-05T10:02:00.000Z'),
      'seen',
      '2026-12-05T10:02:30.000Z',
    );
    expect(once.stage).toBe('reproduce');
    expect(reproduced().stage).toBe('fix');
  });

  it('refuses evidence captured before the previous attempt', () => {
    const once = reproduce(
      triaged,
      onBase,
      shot('2026-12-05T10:02:00.000Z'),
      'seen',
      '2026-12-05T10:02:30.000Z',
    );
    expect(() =>
      reproduce(once, onBase, shot('2026-12-05T10:02:00.000Z'), 'seen', 'now'),
    ).toThrow(
      'shot.png was captured before the last recorded step (2026-12-05T10:02:30.000Z)',
    );
  });

  it('refuses an attempt without evidence', () => {
    expect(() => reproduce(triaged, onBase, [], 'seen', 'now')).toThrow(
      'repro needs at least one --evidence file',
    );
  });
});

describe('prove', () => {
  const proof = {
    command: 'pnpm test a.spec.ts',
    failsWith: 'expected disabled',
    tests: ['a.spec.ts'],
    fixFiles: ['a.ts'],
  };

  it('stays at fix when the test passes without the fix', () => {
    const record = proved(reproduced(), {
      ...proof,
      red: { exit: 0, output: 'passed', matched: false },
      green: { exit: 0, output: 'passed', matched: false },
    });
    expect(record.stage).toBe('fix');
  });

  it('stays at fix when the test fails with the fix', () => {
    const record = proved(reproduced(), {
      ...proof,
      red: { exit: 1, output: 'expected disabled', matched: true },
      green: { exit: 1, output: 'expected disabled', matched: true },
    });
    expect(record.stage).toBe('fix');
  });

  it('stays at fix when the test fails without the fix for another reason', () => {
    const record = proved(reproduced(), {
      ...proof,
      red: { exit: 1, output: 'browserType.launch failed', matched: false },
      green: { exit: 0, output: 'passed', matched: false },
    });
    expect(record.stage).toBe('fix');
  });

  it('moves to after when the test fails without the fix and passes with it', () => {
    const record = proved(reproduced(), {
      ...proof,
      red: { exit: 1, output: 'expected disabled', matched: true },
      green: { exit: 0, output: 'passed', matched: false },
    });
    expect(record.stage).toBe('after');
  });

  it('refuses to prove before the bug reproduced twice', () => {
    expect(() =>
      proved(triage(opened, bug, anyMap, 'now'), {
        ...proof,
        untestable: 'no',
      }),
    ).toThrow('prove needs the fix stage; issue #897 is at reproduce');
  });
});

describe('after', () => {
  const fixing = proved(reproduced(), {
    command: '',
    failsWith: '',
    tests: [],
    fixFiles: ['a.ts'],
    untestable: 'only a native gesture shows it',
  });

  it('refuses an attempt on the unchanged base', () => {
    expect(() =>
      verifyAfter(
        fixing,
        onBase,
        shot('2026-12-05T11:00:00.000Z'),
        'fixed',
        'now',
      ),
    ).toThrow('after needs the fix applied');
  });

  it('is ready after two attempts on the fix and cannot be stopped then', () => {
    const once = verifyAfter(
      fixing,
      onFix,
      shot('2026-12-05T11:00:00.000Z'),
      'disabled while loading',
      '2026-12-05T11:00:30.000Z',
    );
    const ready = verifyAfter(
      once,
      onFix,
      shot('2026-12-05T11:01:00.000Z'),
      'disabled again',
      '2026-12-05T11:01:30.000Z',
    );
    expect([once.stage, ready.stage]).toEqual(['after', 'ready']);
    expect(() => stop(ready, 'late', 'now')).toThrow(
      'issue #897 is already ready; open a new case to start again',
    );
  });
});

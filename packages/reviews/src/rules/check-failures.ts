import type { CheckFailure, CheckFailures } from '../models/pull-request.ts';
import { utf8Length } from './check-log.ts';

const FAILURES = 50;
const FAILURE_LINES = 80;
const FAILURE_BYTES = 256 * 1024;

type Failure = Omit<CheckFailure, 'omitted'>;
type Reading = {
  readonly failures: readonly (Failure & { readonly key?: string })[];
  readonly unlisted?: number;
  readonly next: number;
};
type Reader = (lines: readonly string[], at: number) => Reading | undefined;

const RUNNER_FOLDER = /^\/(?:home|Users)\/runner\/work\/[^/]+\/[^/]+\//;
const SCRIPT = /\.[cm]?[jt]sx?$/;
const TEST_HEADING = /^ ?FAIL\s+(\S.*)$/;
const TEST_END = /^\s*⎯{3}/;
const JOURNEY_HEADING =
  /^\s{1,3}\d+\) (?:\[([^\]]+)\] › )?(\S.*?):(\d+):\d+ › (.+?)[\s─]*$/;
const JOURNEY_TOTAL =
  /^\s{1,3}\d+ (?:failed|flaky|passed|skipped|interrupted|did not run)\b/;
const JOURNEY_EXTRAS = /^\s+(?:attachment #\d+:|Error Context:)/;
const TYPE_ERROR =
  /^(\S[^()]*?)(?:\((\d+),\d+\):|:(\d+):\d+ -) error (TS\d+: .+)$/;
const LINT_ERROR = /^([^\s:][^:]*):(\d+):\d+: error:? (.+)$/;
const LINT_FILE = /^\S.*\.\w+$/;
const LINT_ROW = /^\s+(\d+):\d+\s+(error|warning)\s+(.+?)(?:\s{2,}(\S+))?$/;
const UNFORMATTED = /^(?:\[warn\] )?(\S.*?\.\w+)(?: \(\d+m?s\))?$/;
const UNFORMATTED_END = /^(?:\[warn\] )?(?:Format|Code style) issues/;
const RULE_HEADING = /^([a-z][a-z\d-]*): \d+$/;
const RULE_REASON = /^ {2}why: /;
const RULE_ROW = /^ {2}(\S+?)(?::(\d+))? -> (.+)$/;
const RULE_REST = /^ {2}\.\.\. (\d+) more\b/;

const inRepository = (path: string) => path.replace(RUNNER_FOLDER, '');

function endOf(
  lines: readonly string[],
  from: number,
  ends: (line: string) => boolean,
) {
  const found = lines.findIndex((line, index) => index >= from && ends(line));
  return found === -1 ? lines.length : found;
}

function trimmed(lines: readonly string[]) {
  const first = lines.findIndex((line) => line.trim() !== '');
  if (first === -1) return [];
  return lines.slice(
    first,
    lines.findLastIndex((line) => line.trim() !== '') + 1,
  );
}

function lineIn(path: string, lines: readonly string[]) {
  for (const line of lines) {
    const frame = /(?:❯|\bat) (?:.*[\s(])?(\S+?):(\d+):\d+\)?$/.exec(line);
    if (frame?.[1] !== undefined && inRepository(frame[1]).endsWith(path))
      return Number(frame[2]);
  }
  return undefined;
}

function testHeading(line: string | undefined) {
  const heading = TEST_HEADING.exec(line ?? '')?.[1];
  if (heading === undefined) return undefined;
  const [place = '', ...names] = heading.split(' > ');
  const path = place
    .replace(/ \[ .* \]$/, '')
    .split(/\s{2,}|\| /)
    .at(-1);
  if (path === undefined || !SCRIPT.test(path)) return undefined;
  return { key: heading, path: inRepository(path), title: names.join(' > ') };
}

const readTests: Reader = (lines, at) => {
  const headings = [];
  let start = at;
  for (
    let heading = testHeading(lines[start]);
    heading;
    heading = testHeading(lines[++start])
  )
    headings.push(heading);
  if (headings.length === 0) return undefined;
  const next = endOf(
    lines,
    start,
    (line) => TEST_END.test(line) || testHeading(line) !== undefined,
  );
  const error = trimmed(lines.slice(start, next));
  return {
    next,
    failures: headings.map(({ key, path, title }) => ({
      key,
      title: title || (error[0] ?? path),
      ...(title && error[0] ? { summary: error[0] } : {}),
      path,
      line: lineIn(path, error),
      lines: error,
    })),
  };
};

const journeyKey = (heading: string) => heading.replace(/[\s─]+$/, '').trim();

const readJourneys: Reader = (lines, at) => {
  const heading = JOURNEY_HEADING.exec(lines[at] ?? '');
  if (!heading) return undefined;
  const [, , place = '', line = '', title = ''] = heading;
  const path = inRepository(place);
  const next = endOf(
    lines,
    at + 1,
    (row) => JOURNEY_HEADING.test(row) || JOURNEY_TOTAL.test(row),
  );
  const extras = endOf(lines, at + 1, (row) => JOURNEY_EXTRAS.test(row));
  const error = trimmed(lines.slice(at + 1, Math.min(next, extras))).map(
    (row) => row.replace(/^ {4}/, ''),
  );
  return {
    next,
    failures: [
      {
        key: journeyKey((lines[at] ?? '').replace(/^\s*\d+\)/, '')),
        title,
        ...(error[0] ? { summary: error[0] } : {}),
        path,
        line: lineIn(path, error) ?? Number(line),
        lines: error,
      },
    ],
  };
};

const readTypes: Reader = (lines, at) => {
  const error = TYPE_ERROR.exec(lines[at] ?? '');
  if (!error) return undefined;
  const [, path = '', plain, pretty, title = ''] = error;
  const next = endOf(lines, at + 1, (line) => !/^\s+\S/.test(line));
  return {
    next,
    failures: [
      {
        title,
        path: inRepository(path),
        line: Number(plain ?? pretty),
        lines: lines.slice(at, next),
      },
    ],
  };
};

const readLint: Reader = (lines, at) => {
  const row = lines[at] ?? '';
  const error = LINT_ERROR.exec(row);
  if (error) {
    const [, path = '', line, title = ''] = error;
    return {
      next: at + 1,
      failures: [
        { title, path: inRepository(path), line: Number(line), lines: [row] },
      ],
    };
  }
  if (!LINT_FILE.test(row) || !LINT_ROW.test(lines[at + 1] ?? ''))
    return undefined;
  const next = endOf(lines, at + 1, (line) => !LINT_ROW.test(line));
  return {
    next,
    failures: lines.slice(at + 1, next).flatMap((text) => {
      const [, line, level, message = '', rule] = LINT_ROW.exec(text) ?? [];
      if (level !== 'error') return [];
      return [
        {
          title: rule ? `${rule}: ${message}` : message,
          path: inRepository(row),
          line: Number(line),
          lines: [text.trim()],
        },
      ];
    }),
  };
};

const readFormat: Reader = (lines, at) => {
  if (lines[at] !== 'Checking formatting...') return undefined;
  const end = endOf(
    lines,
    at + 1,
    (line) => line.trim() !== '' && !UNFORMATTED.test(line),
  );
  if (!UNFORMATTED_END.test(lines[end] ?? '')) return undefined;
  return {
    next: end + 1,
    failures: lines.slice(at + 1, end).flatMap((line) => {
      const path = UNFORMATTED.exec(line)?.[1];
      if (path === undefined) return [];
      return [
        { title: 'Not formatted', path: inRepository(path), lines: [line] },
      ];
    }),
  };
};

const readRules: Reader = (lines, at) => {
  const rule = RULE_HEADING.exec(lines[at] ?? '')?.[1];
  const start = RULE_REASON.test(lines[at + 1] ?? '') ? at + 2 : at + 1;
  if (rule === undefined || !RULE_ROW.test(lines[start] ?? ''))
    return undefined;
  const end = endOf(lines, start, (line) => !RULE_ROW.test(line));
  const rest = RULE_REST.exec(lines[end] ?? '')?.[1];
  return {
    next: rest === undefined ? end : end + 1,
    unlisted: Number(rest ?? 0),
    failures: lines.slice(start, end).map((text) => {
      const [, path = '', line, message = ''] = RULE_ROW.exec(text) ?? [];
      return {
        title: `${rule}: ${message}`,
        path,
        ...(line === undefined ? {} : { line: Number(line) }),
        lines: [text.trim()],
      };
    }),
  };
};

const readers = [
  readTests,
  readJourneys,
  readTypes,
  readLint,
  readFormat,
  readRules,
];

function readAt(lines: readonly string[], at: number) {
  for (const read of readers) {
    const reading = read(lines, at);
    if (reading) return reading;
  }
  return undefined;
}

function passedOnRetry(lines: readonly string[]) {
  const start = lines.findIndex((line) => /^\s{1,3}\d+ flaky$/.test(line));
  if (start === -1) return new Set<string>();
  const end = endOf(lines, start + 1, (line) => !/^\s{4}\S/.test(line));
  return new Set(lines.slice(start + 1, end).map(journeyKey));
}

export function checkFailures(lines: readonly string[]): CheckFailures {
  const flaky = passedOnRetry(lines);
  const failures = new Map<string, Failure>();
  let unlisted = 0;
  for (let at = 0; at < lines.length;) {
    const reading = readAt(lines, at);
    for (const { key, ...failure } of reading?.failures ?? []) {
      if (key !== undefined && flaky.has(key)) continue;
      const id = key ?? [failure.path, failure.line, failure.title].join('\n');
      const earlier = failures.get(id);
      if (!earlier) failures.set(id, failure);
      else if (key !== undefined)
        failures.set(id, {
          ...earlier,
          lines: [...earlier.lines, '', ...failure.lines],
        });
    }
    unlisted += reading?.unlisted ?? 0;
    at = reading?.next ?? at + 1;
  }
  const found: CheckFailure[] = [];
  let bytes = 0;
  for (const failure of failures.values()) {
    const kept = failure.lines.slice(0, FAILURE_LINES);
    bytes += kept.reduce((total, line) => total + utf8Length(line) + 1, 0);
    if (found.length === FAILURES || bytes > FAILURE_BYTES) break;
    found.push({
      ...failure,
      lines: kept,
      omitted: failure.lines.length - kept.length,
    });
  }
  return { found, unlisted: unlisted + failures.size - found.length };
}

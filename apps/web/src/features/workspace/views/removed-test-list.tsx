import { useState } from 'react';
import {
  basename,
  counted,
  type PiledFile,
  removedTests,
} from '@porcelain/client/changes/rules';
import { Fold, FoldIcon } from '@/shared/views/fold';
import { TruncatedText } from '@/shared/views/truncated-text';
import { BarAction } from '@/shared/workspace/bar-action';
import { FileDiffIcon } from 'lucide-react';
import type { OpenDocument } from '../rules/documents';
import { ChangeCounts } from './change-counts';

export function RemovedTestList({
  files,
  gone,
  onOpen,
}: {
  files: readonly PiledFile[];
  gone: readonly PiledFile[];
  onOpen: OpenDocument;
}) {
  const removed = removedTests(files, gone);
  return (
    <>
      <dl className="flex flex-wrap gap-x-10 gap-y-4">
        <Figure value={removed.tests} label="tests removed" />
        <Figure value={removed.kept} label="still exist in another file" />
        <Figure value={removed.added} label="tests added" />
      </dl>
      <p className="mt-4 max-w-reading text-ui text-muted-foreground">
        Tests are matched by their exact name. A test that moved to another file
        or got a new name counts as one removed and one added.
      </p>
      <h2 className="mt-8 text-section font-semibold">
        {`${counted(removed.files, 'test file')} removed`}
      </h2>
      {removed.gone.map(({ folder, files: inside, tests }) => (
        <section key={folder} aria-label={folder} className="mt-4">
          <h3 className="flex min-w-0 items-baseline gap-3 px-2 pb-1 text-caption text-muted-foreground">
            <TruncatedText
              className="min-w-0 font-mono"
              cut="start"
              text={folder || 'Project folder'}
            />
            <span className="ml-auto shrink-0 tabular-nums">
              {counted(tests, 'test')}
            </span>
          </h3>
          <TestFiles files={inside} name={basename} onOpen={onOpen} />
        </section>
      ))}
      {removed.trimmed.length > 0 && (
        <section aria-label="Removed from files that stayed">
          <h2 className="mt-8 mb-2 text-section font-semibold">
            Removed from files that stayed
          </h2>
          <TestFiles
            files={removed.trimmed}
            name={(path) => path}
            onOpen={onOpen}
          />
        </section>
      )}
    </>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-subpage-title font-semibold">{value}</dd>
    </div>
  );
}

function TestFiles({
  files,
  name,
  onOpen,
}: {
  files: readonly PiledFile[];
  name: (path: string) => string;
  onOpen: OpenDocument;
}) {
  return (
    <ul className="divide-y border-y">
      {files.map((file) => (
        <li key={file.path}>
          <TestFile file={file} name={name(file.path)} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function TestFile({
  file,
  name,
  onOpen,
}: {
  file: PiledFile;
  name: string;
  onOpen: OpenDocument;
}) {
  const [open, setOpen] = useState(false);
  const tests = file.edit?.removedTests ?? [];
  return (
    <>
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          disabled={tests.length === 0}
          onClick={() => setOpen(!open)}
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-caption transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-accent"
        >
          <FoldIcon
            open={open}
            className={
              tests.length === 0
                ? 'invisible size-3'
                : 'size-3 text-muted-foreground'
            }
          />
          <TruncatedText
            className="min-w-0 flex-1 font-mono"
            cut="start"
            text={name}
          />
          <ChangeCounts
            counts={{
              additions: file.edit?.added ?? 0,
              deletions: file.edit?.removed ?? 0,
            }}
          />
          <span className="w-16 shrink-0 text-right text-muted-foreground tabular-nums">
            {tests.length > 0 ? counted(tests.length, 'test') : 'No tests'}
          </span>
        </button>
        <BarAction
          label={`Open ${basename(file.path)}`}
          iconOnly
          icon={FileDiffIcon}
          onClick={() => onOpen({ kind: 'branch-file', path: file.path })}
        />
      </div>
      <Fold open={open}>
        <ul aria-label={`Tests removed from ${name}`} className="pb-3 pl-7">
          {tests.map((test, index) => (
            <li key={`${test.name}:${index}`} className="py-0.5 text-ui">
              <span className="wrap-anywhere">{test.name}</span>
              {test.nowIn && (
                <button
                  type="button"
                  className="block rounded-sm text-left font-mono text-caption wrap-anywhere text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() =>
                    onOpen({ kind: 'file', path: test.nowIn ?? '' })
                  }
                >
                  Now in {test.nowIn}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Fold>
    </>
  );
}

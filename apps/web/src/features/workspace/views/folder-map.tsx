import { useState } from 'react';
import {
  basename,
  counted,
  folderMoves,
  type PiledFile,
} from '@porcelain/client/changes/rules';
import { Fold, FoldIcon } from '@/shared/views/fold';
import { TruncatedText } from '@/shared/views/truncated-text';
import type { OpenDocument } from '../rules/documents';

const ROW = 32;
const LINK = 72;
const THICKEST = 10;

type Group = ReturnType<typeof folderMoves<PiledFile>>['groups'][number];

const edited = ({ edit }: PiledFile) =>
  edit?.edit === 'edited' || edit?.edit === 'repeated';

export function FolderMap({
  files,
  onOpen,
}: {
  files: readonly PiledFile[];
  onOpen: OpenDocument;
}) {
  const moved = files.filter(({ status }) => status === 'renamed');
  const { root, groups } = folderMoves(moved);
  const changed = moved.filter(edited).length;
  const most = Math.max(
    1,
    ...groups.flatMap(({ to }) => to.map((target) => target.files.length)),
  );
  return (
    <>
      <p className="max-w-reading text-prose">
        {`${counted(moved.length, 'file')} moved${root ? ` inside ${root}` : ''}.`}
        {changed > 0 &&
          ` ${changed} of them also changed, so they stay under Code to read or Tests to read until you review them there.`}
      </p>
      <div
        aria-hidden
        className="mt-6 hidden text-caption text-muted-foreground @2xl/pane:flex"
      >
        <span className="flex-1">Before</span>
        <span style={{ width: LINK }} />
        <span className="flex-1">After</span>
      </div>
      <ul aria-label="Folder moves" className="mt-2 divide-y border-y">
        {groups.map((group) => (
          <li key={group.from} className="py-2">
            <MoveGroup group={group} most={most} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </>
  );
}

function MoveGroup({
  group,
  most,
  onOpen,
}: {
  group: Group;
  most: number;
  onOpen: OpenDocument;
}) {
  const [shown, setShown] = useState<string>();
  const height = group.to.length * ROW;
  const from = group.from || 'Project folder';
  return (
    <>
      <div className="flex flex-col @2xl/pane:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-3 px-2 @2xl/pane:px-0">
          <TruncatedText
            className="min-w-0 flex-1 font-mono text-caption"
            cut="start"
            text={from}
          />
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
            {counted(group.count, 'file')}
          </span>
        </div>
        <Links group={group} height={height} most={most} />
        <ul
          aria-label={`Where ${from} went`}
          className="min-w-0 flex-1 pl-4 @2xl/pane:pl-0"
        >
          {group.to.map(({ folder, files }) => (
            <li key={folder} style={{ height: ROW }}>
              <button
                type="button"
                aria-expanded={shown === folder}
                aria-label={`${folder || 'Project folder'}, ${counted(files.length, 'file')} from ${from}`}
                onClick={() => setShown(shown === folder ? undefined : folder)}
                className="flex h-full w-full min-w-0 items-center gap-2 rounded-md px-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-selection"
              >
                <FoldIcon
                  open={shown === folder}
                  className="size-3 text-muted-foreground"
                />
                <TruncatedText
                  className="min-w-0 flex-1 font-mono text-caption"
                  cut="start"
                  text={folder || 'Project folder'}
                />
                <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                  {files.length}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {group.to.map(({ folder, files }) => (
        <Fold key={folder} open={shown === folder}>
          <ul
            aria-label={`Files moved from ${from} to ${folder}`}
            className="pt-2 pb-1"
          >
            {files.map((file) => (
              <li key={file.path}>
                <MovedFile file={file} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </Fold>
      ))}
    </>
  );
}

function Links({
  group,
  height,
  most,
}: {
  group: Group;
  height: number;
  most: number;
}) {
  const start = height / 2;
  return (
    <svg
      aria-hidden
      width={LINK}
      height={height}
      className="hidden shrink-0 text-graph-1 @2xl/pane:block"
    >
      {group.to.map(({ folder, files }, index) => {
        const end = index * ROW + ROW / 2;
        return (
          <path
            key={folder}
            d={`M12 ${start} C ${LINK / 2} ${start} ${LINK / 2} ${end} ${LINK - 6} ${end}`}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.45}
            strokeLinecap="round"
            strokeWidth={Math.max(1.5, (files.length / most) * THICKEST)}
          />
        );
      })}
    </svg>
  );
}

function MovedFile({
  file,
  onOpen,
}: {
  file: PiledFile;
  onOpen: OpenDocument;
}) {
  const before = basename(file.oldPath ?? file.path);
  const name = basename(file.path);
  const changed = edited(file) ? 'also changed' : undefined;
  const note = file.edit?.edit === 'imports' ? 'only imports changed' : changed;
  return (
    <button
      type="button"
      title={`${file.oldPath}\n${file.path}`}
      onClick={(event) =>
        onOpen(
          { kind: 'branch-file', path: file.path },
          { toSide: event.altKey },
        )
      }
      className="flex h-7 w-full min-w-0 items-center gap-3 rounded-md px-2 text-left text-caption transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <TruncatedText className="min-w-0 font-mono" text={name} />
      {before !== name && (
        <TruncatedText
          className="min-w-0 text-muted-foreground"
          text={`was ${before}`}
        />
      )}
      {note && (
        <span className="ml-auto shrink-0 text-muted-foreground">{note}</span>
      )}
    </button>
  );
}

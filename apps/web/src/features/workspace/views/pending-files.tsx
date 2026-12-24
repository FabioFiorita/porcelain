import {
  PendingCodeCard,
  PendingCodeLines,
  PendingShape,
} from '@/shared/views/pending-shapes';

const CARD_LINES = [14, 9, 12, 7];
const CARDS = 6;

export function PendingFiles({
  paths,
  column = true,
}: {
  paths: readonly string[];
  column?: boolean;
}) {
  if (paths.length === 0) return null;
  return (
    <PendingShape code label="Loading review" className="w-full flex-1">
      {column ? (
        <div className="flex flex-col gap-3 pt-3">
          {[...new Set(paths)].slice(0, CARDS).map((path, index) => (
            <PendingCodeCard
              key={path}
              path={path}
              lines={CARD_LINES[index % CARD_LINES.length] ?? 0}
            />
          ))}
        </div>
      ) : (
        <div className="pt-14">
          <PendingCodeLines count={28} />
        </div>
      )}
    </PendingShape>
  );
}

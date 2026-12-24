import { useState } from 'react';
import { AsyncResult } from 'effect/reactivity';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type {
  WalkthroughPicture,
  WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { PendingSpinner, StateNotice } from '@/shared/views/state-notice';
import { useWalkthroughAssetUrl } from '../queries/walkthrough';
import { cn } from '@/shared/lib/utils';
import { RichText } from './rich-text';
import { StepButton } from './step-button';

const WIDE_STRIP = 3;

type Source = {
  scope: ReviewScope;
  context: ConnectionContext;
  run: WalkthroughRun;
};

function Picture({
  scope,
  context,
  run,
  item,
  className,
  opened = false,
  height,
}: Source & {
  item: WalkthroughPicture;
  className: string;
  opened?: boolean;
  height?: number | undefined;
}) {
  const { url, retry } = useWalkthroughAssetUrl({
    scope,
    context,
    runId: run.id,
    assetId: item.assetId,
  });
  if (AsyncResult.isSuccess(url))
    return (
      <img
        src={url.value}
        alt=""
        loading="lazy"
        decoding="async"
        className={className}
        style={height === undefined ? undefined : { height }}
      />
    );
  if (AsyncResult.isFailure(url) && !url.waiting)
    return opened ? (
      <StateNotice
        role="alert"
        message="This screenshot could not be loaded."
        action={
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        }
      />
    ) : (
      <span
        role="alert"
        className="grid aspect-video w-full place-items-center rounded-md border bg-muted px-3 text-center text-caption text-muted-foreground"
      >
        This screenshot could not be loaded.
      </span>
    );
  return (
    <span className="grid aspect-video w-full place-items-center rounded-md border bg-muted">
      <PendingSpinner label="Reading the screenshot" />
    </span>
  );
}

function Caption({ item }: { item: WalkthroughPicture }) {
  return (
    <span className="text-caption text-muted-foreground">
      <span className="font-medium text-foreground">{item.label}</span>{' '}
      <RichText text={item.shows} />
    </span>
  );
}

function Enlarged({
  source,
  pictures,
  open,
  onOpen,
}: {
  source: Source;
  pictures: readonly WalkthroughPicture[];
  open: number | null;
  onOpen: (index: number | null) => void;
}) {
  const shown = open === null ? undefined : pictures[open];
  return (
    <Dialog
      open={shown !== undefined}
      onOpenChange={(next) => {
        if (!next) onOpen(null);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-[min(92vw,72rem)]">
        <DialogTitle>
          {shown && (
            <>
              {shown.label}: <RichText text={shown.shows} />
            </>
          )}
        </DialogTitle>
        {shown && (
          <Picture
            {...source}
            item={shown}
            className="mx-auto max-h-[76vh] rounded-lg border"
            opened
          />
        )}
        {pictures.length > 1 && open !== null && (
          <div className="flex items-center justify-center gap-3 text-caption text-muted-foreground">
            <StepButton
              label="Previous screenshot"
              icon={<ChevronLeftIcon />}
              disabled={open === 0}
              onClick={() => onOpen(open - 1)}
            />
            {open + 1} of {pictures.length}
            <StepButton
              label="Next screenshot"
              icon={<ChevronRightIcon />}
              disabled={open === pictures.length - 1}
              onClick={() => onOpen(open + 1)}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function WalkthroughPictures({
  pictures,
  ...source
}: Source & { pictures: readonly WalkthroughPicture[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (pictures.length === 0) return null;
  return (
    <section
      aria-label="Pictures"
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-4"
    >
      {pictures.map((picture, index) => (
        <button
          key={picture.assetId}
          type="button"
          aria-label={`Enlarge ${picture.label}`}
          onClick={() => setOpen(index)}
          className="group flex min-w-0 flex-col gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Picture
            {...source}
            item={picture}
            className="max-h-56 w-auto max-w-full self-start rounded-md border group-hover:opacity-90"
          />
          <Caption item={picture} />
        </button>
      ))}
      <Enlarged
        source={source}
        pictures={pictures}
        open={open}
        onOpen={setOpen}
      />
    </section>
  );
}

export function ComparedPicture({
  item,
  ...source
}: Source & { item: WalkthroughPicture }) {
  const [open, setOpen] = useState<number | null>(null);
  const [height, setHeight] = useState<number>();
  return (
    <>
      <button
        type="button"
        aria-label={`Enlarge ${item.label}: ${item.shows}`}
        onClick={() => setOpen(0)}
        onLoadCapture={({ target }) => {
          if (target instanceof HTMLImageElement)
            setHeight(
              target.naturalWidth > target.naturalHeight * WIDE_STRIP
                ? target.naturalHeight
                : undefined,
            );
        }}
        className="mt-1.5 flex min-w-0 cursor-zoom-in text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Picture
          {...source}
          item={item}
          height={height}
          className={cn(
            'max-h-96 w-full rounded-md border bg-card',
            height === undefined
              ? 'object-contain'
              : 'object-cover object-left',
          )}
        />
      </button>
      <Enlarged
        source={source}
        pictures={[item]}
        open={open}
        onOpen={setOpen}
      />
    </>
  );
}

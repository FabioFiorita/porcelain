import * as Schema from 'effect/Schema';

export const readingSchema = Schema.Struct({
  run: Schema.String,
  step: Schema.Int,
  read: Schema.Array(Schema.Int),
});
export type WalkthroughReading = typeof readingSchema.Type;

export function readingOfRun(
  saved: WalkthroughReading | undefined,
  run: string,
  total: number,
): WalkthroughReading {
  if (saved?.run !== run) return { run, step: 1, read: total === 1 ? [1] : [] };
  return { ...saved, step: Math.min(Math.max(saved.step, 1), total) };
}

export function readingAt(
  reading: WalkthroughReading,
  target: number,
  total: number,
): WalkthroughReading {
  const step = Math.min(Math.max(target, 1), total);
  const read = new Set(reading.read);
  if (step > reading.step) read.add(reading.step);
  if (step === total) read.add(total);
  return { ...reading, step, read: [...read] };
}

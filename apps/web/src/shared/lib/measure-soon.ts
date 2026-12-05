const pending = new Set<() => void>();
const fontWatchers = new Set<() => void>();

function flush() {
  const reads = [...pending];
  pending.clear();
  for (const read of reads) read();
}

export function measureSoon(read: () => void) {
  if (pending.size === 0) requestAnimationFrame(flush);
  pending.add(read);
}

export function cancelMeasure(read: () => void) {
  pending.delete(read);
  fontWatchers.delete(read);
}

export function measureWhenFontsLoad(read: () => void) {
  fontWatchers.add(read);
}

document.fonts.addEventListener('loadingdone', () => {
  for (const read of fontWatchers) measureSoon(read);
});

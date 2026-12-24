export function focusWhenShown(id: string, frames = 30) {
  const element = document.getElementById(id);
  if (element) element.focus({ preventScroll: true });
  else if (frames > 0)
    requestAnimationFrame(() => focusWhenShown(id, frames - 1));
}

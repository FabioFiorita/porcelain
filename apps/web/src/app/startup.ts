function showLoadFailure() {
  const root = document.getElementById('root');
  if (!root || root.hasChildNodes()) return;
  document.documentElement.style.colorScheme = 'light dark';
  const notice = document.createElement('div');
  notice.setAttribute('role', 'alert');
  notice.style.cssText =
    'display:grid;place-content:center;justify-items:center;gap:12px;min-height:100svh;padding:16px;font:14px system-ui,sans-serif;background:Canvas;color:CanvasText';
  const message = document.createElement('p');
  message.textContent = 'Porcelain could not load.';
  message.style.margin = '0';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.style.cssText =
    'font:inherit;padding:6px 12px;border:1px solid GrayText;border-radius:8px;background:Canvas;color:CanvasText;cursor:pointer';
  retry.addEventListener('click', () => window.location.reload());
  notice.append(message, retry);
  root.append(notice);
}

window.addEventListener(
  'error',
  (event) => {
    if (event.target instanceof HTMLScriptElement) showLoadFailure();
  },
  true,
);

export {};

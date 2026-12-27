(() => {
  let saved = '';
  try {
    saved = localStorage.getItem('porcelain.prototype.preferences') ?? '';
  } catch {
    saved = '';
  }
  const chosen = /"appearance":"(light|dark)"/.exec(saved)?.[1];
  const dark = chosen
    ? chosen === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.toggleAttribute(
    'data-starts-in-workspace',
    /^\/(remotes\/[^/]+\/)?[0-9a-f-]{32,36}\/[0-9a-f-]{32,36}$/.test(
      location.pathname,
    ),
  );
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute('content', dark ? 'dark' : 'light');
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#161618' : '#ffffff');
})();

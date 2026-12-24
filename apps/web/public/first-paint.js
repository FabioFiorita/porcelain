(() => {
  let appearance;
  try {
    const saved = localStorage.getItem('porcelain.prototype.preferences');
    appearance = JSON.parse(saved ?? '{}').appearance;
  } catch {
    appearance = 'system';
  }
  const dark =
    appearance === 'dark' ||
    (appearance !== 'light' &&
      matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document
    .querySelector('meta[name="color-scheme"]')
    .setAttribute('content', dark ? 'dark' : 'light');
  document
    .querySelector('meta[name="theme-color"]')
    .setAttribute('content', dark ? '#161618' : '#ffffff');
})();

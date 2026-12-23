const purposes = { 'github-comment': 'before commenting on GitHub' };

export function updatePorcelainOnComputer(purpose: keyof typeof purposes) {
  return `Update Porcelain on this computer ${purposes[purpose]}.`;
}

const purposes = {
  'github-comment': 'before commenting on GitHub',
  'changes-and-git': 'to use its Changes & Git settings',
};

export function updatePorcelainOnComputer(purpose: keyof typeof purposes) {
  return `Update Porcelain on this computer ${purposes[purpose]}.`;
}

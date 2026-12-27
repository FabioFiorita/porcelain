import { Notification } from 'electron';

export function readyNotifications(open: (route: string) => void) {
  const unseen = new Set<string>();
  let shown: Notification | undefined;
  return {
    add: (route: string) => {
      unseen.add(route);
      shown?.close();
      const several = unseen.size > 1;
      shown = new Notification({
        title: several
          ? `${unseen.size} Walkthroughs are ready`
          : 'A Walkthrough is ready',
        body: several ? 'Click to read the newest.' : 'Click to read it.',
        silent: several,
      });
      shown.once('click', () => open(route));
      shown.show();
    },
    seen: () => unseen.clear(),
  };
}

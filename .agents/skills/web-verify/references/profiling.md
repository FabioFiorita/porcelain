# Profile a journey

- Start the instance to measure with `start --production`: it builds the web app and serves it from the server, as people run it. Use `start --real-timing` when you need readable function names or fast edits: it keeps the Vite development build. Both look for new worktrees every 30 s like the real app. The default instance does so every 250 ms, which adds steady server CPU, so `profile` refuses it.
- The development build hides some costs, such as what a page downloads, and exaggerates others. Report production numbers for a speed claim.
- Conditions drift on a shared machine: alternate before and after instead of running all of one first.
- Without `--journey` it times loading the route. A journey is a text file outside the repository, so both commits run the same bytes, with one agent-browser command per line that performs the action and waits for its visible outcome:

  ```text
  find role treeitem click --name README.md
  wait --fn "[...document.querySelectorAll('h1')].some((heading) => heading.textContent === 'Sample repository')"
  ```

  Each run launches a fresh agent-browser session with the paired state, attaches Chrome DevTools, opens the route and waits for the DOM and its data requests to go quiet, then times the steps until the page stops changing again. A failing step saves `journey-failed.png`.

- Each of the runs (default 10) records settle time, long tasks, blocking time, script, layout and style time, layout and style counts, JS heap after GC and DOM nodes. One more evidence run, excluded from the numbers, saves a `.cpuprofile`, its hottest functions with source lines, and the final screen; `--heap` adds a heap snapshot and `--video` a recording. `--cpu 4` and `--network slow-4g` slow the browser the way a laptop on battery or a weak connection would.
- For "before", start an instance from a worktree on the base commit and run the identical command there. `profile-compare` refuses records whose route, journey, CPU, network, size or web mode differ, and marks a metric better or worse only when a two-sided Mann-Whitney test gives p < 0.05. Put its table, the hottest functions and the commits in the PR body.
- A production instance keeps the web app it was built with: stop and start it after any edit.

# Inject browser failures

`$C outage-script --instance <id>` writes a page script and prints its path. Launch the agent-browser session with it, before the first page loads:

```sh
S=$($C outage-script --instance <id>)
ab --session web-<id> --init-script "$S" open '<fresh pairing link>'
```

The script wraps the page's `fetch` and `WebSocket` and exposes `window.porcelainOutage`. Drive it with `eval`:

| Call                                                                   | Effect                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `porcelainOutage.refuse('GET', '^/api/inventory$')`                    | answer matching requests with 503 `{"error":"Verification outage"}` |
| `porcelainOutage.hold('POST', '^/api/worktrees/[^/]+/changes/diffs$')` | keep matching requests waiting until `release()`                    |
| `porcelainOutage.release()`                                            | send every held request on                                          |
| `porcelainOutage.dropLive()`                                           | close the live sockets and refuse new ones until `restore()`        |
| `porcelainOutage.holdLive()`                                           | keep the live socket open and queue incoming frames                 |
| `porcelainOutage.restore()`                                            | remove every rule, release requests and deliver queued frames       |
| `porcelainOutage.record()`                                             | the requests that matched, and counts of refused, held and queued   |

Rules and live modes survive a reload in the same tab, so a refusal installed before `reload` covers the next page; held requests do not survive a reload. Await `record()` showing the request under `arrived` before inspecting pending state, and release within the 15-second request timeout. Record the arrival and the response the page then shows; an abort does not prove recovery. Requests made inside Web Workers are not wrapped: Porcelain's API calls run on the page.

| Map                                                                     | Injection and restoration                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [access.restore-outage](../features/access.restore-outage.md)           | Refuse `GET /api/inventory` with 503 before reloading the paired workspace (and again before `/pair`). Restore pass-through and run `eval "dispatchEvent(new Event('online'))"`. Observe self-recovery without navigating again.                                                                                                                                                    |
| [changes.diff-recovery](../features/changes.diff-recovery.md)           | Hold `POST /api/worktrees/[^/]+/changes/diffs` after All changes loads, before opening README.md. Drop live traffic before rewriting the file, release the diff, verify 409 followed by one refreshed list/200 diff and new text while offline, then restore live.                                                                                                                  |
| [changes.branch-read-more](../features/changes.branch-read-more.md)     | Hold `POST /api/worktrees/[^/]+/branch-changes/diffs` after the first window loads, before `Read 2 more of 2`. Await arrival, inspect preserved first-window text while the request is held (the final-window button can already be absent), release and inspect only the next two files in the request body.                                                                       |
| [git-actions.follow-receipt](../features/git-actions.follow-receipt.md) | Drop live before Commit/Pop stash submission, verify the action settled on the server while its UI waits, allow at least one refused reconnect, restore and observe the receipt GET and success/refusal. Reconnect backoff reaches ten seconds.                                                                                                                                     |
| [git-actions.reload-running](../features/git-actions.reload-running.md) | Hold incoming live frames before submitting the blocked commit; leave the real socket open. Reload in the same context while the UI follows the action, inspect `Outcome not yet confirmed`, await the blocked action’s terminal receipt while frames stay held, then release queued frames and observe `interrupted`. Restore the FIFO/lock files or stop the disposable instance. |

Use anchored pathname regexps and one bounded journey per failure. For reload-running, poll the accepted POST’s receipt (`$C server receipt <id>`) until `interrupted` before releasing; an early reload can still read running state. Finish every journey with `porcelainOutage.restore()`, even when it fails, then close the session.

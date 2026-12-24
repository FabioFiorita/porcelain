type FetchMatch = (url: URL, init: RequestInit | undefined) => boolean;

function requestUrl(input: RequestInfo | URL): URL {
  const address =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  return new URL(address, location.href);
}

function holdLiveNotices(holding: () => boolean) {
  const OriginalSocket = window.WebSocket;
  const notices: Array<() => void> = [];
  let delivering = false;
  class GatedSocket extends OriginalSocket {
    override addEventListener(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) {
      if (type !== 'message') {
        super.addEventListener(type, listener, options);
        return;
      }
      super.addEventListener(
        type,
        (event) => {
          const deliver = () => {
            if (typeof listener === 'function') listener.call(this, event);
            else listener.handleEvent(event);
          };
          if (holding() && !delivering) notices.push(deliver);
          else deliver();
        },
        options,
      );
    }
  }
  window.WebSocket = GatedSocket;
  return () => {
    delivering = true;
    for (const notice of notices.splice(0)) notice();
    window.WebSocket = OriginalSocket;
  };
}

export function createFetchGate(filePath: string) {
  const restores: Array<() => void> = [];
  function holdNextFetch(matches: FetchMatch) {
    const original = window.fetch;
    const requested = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    let armed = false;
    let held = false;
    let responded = false;
    let open = false;
    window.fetch = async (input, init) => {
      const url = requestUrl(input);
      if (armed && !open && matches(url, init)) {
        held = true;
        requested.resolve();
        await released.promise;
        try {
          const response = await original(input, init);
          await response.clone().arrayBuffer();
          responded = true;
          return response;
        } finally {
          finished.resolve();
        }
      }
      return original(input, init);
    };
    const release = () => {
      open = true;
      released.resolve();
    };
    restores.push(() => {
      release();
      window.fetch = original;
    });
    return {
      requested: requested.promise,
      finished: finished.promise,
      arm() {
        armed = true;
      },
      release,
      held: () => held,
      responded: () => responded,
    };
  }
  return {
    loseNextGitActionResponse() {
      const original = window.fetch;
      let armed = true;
      const writes: string[] = [];
      const reads: string[] = [];
      window.fetch = async (input, init) => {
        const url = requestUrl(input);
        if (
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.includes('/git/receipts/')
        )
          reads.push(url.pathname);
        if (init?.method === 'POST' && url.pathname.endsWith('/git/actions')) {
          writes.push(
            typeof init.body === 'string'
              ? init.body
              : new TextDecoder().decode(
                  init.body instanceof Uint8Array ? init.body : undefined,
                ),
          );
          const response = await original(input, init);
          if (armed) {
            armed = false;
            await response.arrayBuffer();
            throw new Error('Lost accepted Git response');
          }
          return response;
        }
        return original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return { writes, reads };
    },
    failDirectoryReads(directory: string) {
      const original = window.fetch;
      let failing = false;
      window.fetch = (input, init) => {
        const url = requestUrl(input);
        return failing &&
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/directory') &&
          url.searchParams.get('path') === directory
          ? Promise.resolve(
              Response.json(
                { message: 'Folder listing unavailable' },
                { status: 503 },
              ),
            )
          : original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return () => {
        failing = true;
      };
    },
    failBranchReads() {
      const original = window.fetch;
      window.fetch = (input, init) =>
        (init?.method ?? 'GET') === 'GET' &&
        requestUrl(input).pathname.endsWith('/branch-changes')
          ? Promise.resolve(
              Response.json({ message: 'Comparison failed' }, { status: 500 }),
            )
          : original(input, init);
      restores.push(() => {
        window.fetch = original;
      });
    },
    failChangeDiffs() {
      const original = window.fetch;
      let refused = 0;
      let refusing = false;
      window.fetch = (input, init) => {
        if (
          refusing &&
          init?.method === 'POST' &&
          requestUrl(input).pathname.endsWith('/changes/diffs')
        ) {
          refused += 1;
          return Promise.resolve(
            Response.json({ message: 'Diffs unavailable' }, { status: 503 }),
          );
        }
        return original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return {
        start: () => {
          refusing = true;
        },
        stop: () => {
          refusing = false;
        },
        refused: () => refused,
      };
    },
    failChangeReads() {
      const original = window.fetch;
      let failing = true;
      window.fetch = (input, init) =>
        failing &&
        (init?.method ?? 'GET') === 'GET' &&
        requestUrl(input).pathname.endsWith('/changes')
          ? Promise.resolve(
              Response.json(
                { message: 'Changes unavailable' },
                { status: 413 },
              ),
            )
          : original(input, init);
      restores.push(() => {
        window.fetch = original;
      });
      return () => {
        failing = false;
      };
    },
    failWalkthroughReads() {
      const original = window.fetch;
      window.fetch = (input, init) =>
        (init?.method ?? 'GET') === 'GET' &&
        requestUrl(input).pathname.endsWith('/walkthrough')
          ? Promise.resolve(
              Response.json(
                { message: 'Walkthrough unavailable' },
                { status: 503 },
              ),
            )
          : original(input, init);
      restores.push(() => {
        window.fetch = original;
      });
    },
    recordFileLookupReads() {
      const original = window.fetch;
      const paths: string[] = [];
      const preferences: string[] = [];
      window.fetch = (input, init) => {
        const url = requestUrl(input);
        if ((init?.method ?? 'GET') === 'GET') {
          if (url.pathname.endsWith('/paths')) paths.push(url.pathname);
          if (url.pathname.endsWith('/file-preferences'))
            preferences.push(url.pathname);
        }
        return original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return { paths, preferences };
    },
    holdNextFilePreferences: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/file-preferences'),
      ),
    recordTextReads() {
      const original = window.fetch;
      const paths: string[] = [];
      window.fetch = (input, init) => {
        const url = requestUrl(input);
        if (url.pathname.endsWith('/text') && (init?.method ?? 'GET') === 'GET')
          paths.push(url.searchParams.get('path') ?? '');
        return original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return paths;
    },
    recordDirectoryReads() {
      const original = window.fetch;
      const paths: string[] = [];
      window.fetch = (input, init) => {
        if (
          requestUrl(input).pathname.endsWith('/directory') &&
          (init?.method ?? 'GET') === 'GET'
        ) {
          paths.push(requestUrl(input).searchParams.get('path') ?? '');
        }
        return original(input, init);
      };
      restores.push(() => {
        window.fetch = original;
      });
      return paths;
    },
    holdNextChangeDiff(path = filePath) {
      const gate = holdNextFetch(
        (url, init) =>
          init?.method === 'POST' &&
          (typeof init.body === 'string'
            ? init.body
            : init.body instanceof Uint8Array
              ? new TextDecoder().decode(init.body)
              : ''
          ).includes(path) &&
          url.pathname.endsWith('/changes/diffs'),
      );
      restores.push(holdLiveNotices(gate.held));
      return gate;
    },
    holdNextBranchRead: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/branch-changes'),
      ),
    holdNextReviewRead: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' && url.pathname.endsWith('/review'),
      ),
    holdNextReviewedRead: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/reviewed'),
      ),
    holdNextMark: () =>
      holdNextFetch(
        (url, init) =>
          init?.method === 'PUT' && url.pathname.endsWith('/reviewed-bulk'),
      ),
    holdNextWriterSettings: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/walkthrough-settings'),
      ),
    failWriterSettings() {
      const original = window.fetch;
      let refusing = true;
      window.fetch = (input, init) =>
        refusing &&
        (init?.method ?? 'GET') === 'GET' &&
        requestUrl(input).pathname.endsWith('/walkthrough-settings')
          ? Promise.resolve(
              Response.json(
                { message: 'Writer check unavailable' },
                { status: 503 },
              ),
            )
          : original(input, init);
      restores.push(() => {
        window.fetch = original;
      });
      return () => {
        refusing = false;
      };
    },
    holdNextReviewGitSettings: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/review-git-settings'),
      ),
    holdNextTextRead: (path: string) =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/text') &&
          url.searchParams.get('path') === path,
      ),
    holdNextDirectoryRead: (directory?: string) =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/directory') &&
          (directory === undefined ||
            url.searchParams.get('path') === directory),
      ),
    holdNextGitStatusRead: () =>
      holdNextFetch(
        (url, init) =>
          (init?.method ?? 'GET') === 'GET' &&
          url.pathname.endsWith('/git/status'),
      ),
    holdNextPost: (pathEnding: string) =>
      holdNextFetch(
        (url, init) =>
          init?.method === 'POST' && url.pathname.endsWith(pathEnding),
      ),
    loseNextPostResponse(pathEnding: string) {
      const original = window.fetch;
      let armed = true;
      window.fetch = async (input, init) => {
        const response = await original(input, init);
        if (
          armed &&
          init?.method === 'POST' &&
          requestUrl(input).pathname.endsWith(pathEnding)
        ) {
          armed = false;
          await response.clone().arrayBuffer();
          throw new TypeError('The comment response was lost after saving.');
        }
        return response;
      };
      restores.push(() => {
        window.fetch = original;
      });
    },
    restore() {
      for (const restore of restores.splice(0).reverse()) restore();
    },
  };
}

const livePath = '/api/live';
const opened = new Set<WebSocket>();
let down = false;
let reconnectAttempts = 0;
let reconnecting = Promise.withResolvers<void>();

class FollowedSocket extends WebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    if (new URL(url, location.href).pathname !== livePath) return;
    if (down) {
      this.close();
      reconnectAttempts += 1;
      reconnecting.resolve();
      reconnecting = Promise.withResolvers<void>();
      return;
    }
    opened.add(this);
    this.addEventListener('close', () => opened.delete(this));
  }
}

window.WebSocket = FollowedSocket;

export const live = {
  drop: () => {
    reconnectAttempts = 0;
    reconnecting = Promise.withResolvers<void>();
    down = true;
    for (const socket of opened) socket.close();
    opened.clear();
  },
  restore: (signal?: 'online') => {
    down = false;
    if (signal) window.dispatchEvent(new Event(signal));
  },
  reconnecting: async (attempts = 1) => {
    while (reconnectAttempts < attempts) await reconnecting.promise;
  },
  connected: () =>
    [...opened].some((socket) => socket.readyState === WebSocket.OPEN),
};

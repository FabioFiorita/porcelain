function installOutage(): void {
  type Rule = { kind: 'refuse' | 'hold'; method: string; path: string };
  type Saved = { rules: Rule[]; liveOffline: boolean; liveHeld: boolean };
  const nativeFetch = globalThis.fetch.bind(globalThis);
  const NativeSocket = globalThis.WebSocket;
  const storage: unknown = Reflect.get(globalThis, 'sessionStorage');
  const store = storage instanceof Storage ? storage : undefined;
  const parsed: unknown = JSON.parse(store?.getItem('porcelainOutage') ?? '{}');
  const saved: Saved = {
    rules: [],
    liveOffline: false,
    liveHeld: false,
    ...(typeof parsed === 'object' && parsed !== null ? parsed : {}),
  };
  const rules = saved.rules;
  const sockets = new Set<WebSocket>();
  const queued: unknown[] = [];
  const released = new WeakSet<Event>();
  const record = {
    arrived: [] as string[],
    refused: 0,
    held: 0,
    refusedSockets: 0,
  };
  let release = () => {};
  let gate = Promise.resolve();
  let liveOffline = saved.liveOffline;
  let liveHeld = saved.liveHeld;
  const save = () =>
    store?.setItem(
      'porcelainOutage',
      JSON.stringify({ rules, liveOffline, liveHeld }),
    );
  const resetGate = () => {
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
  };
  resetGate();
  const page = String(Reflect.get(globalThis, 'location'));
  const isLive = (url: string | URL) =>
    new URL(url, page).pathname === '/api/live';
  const rule = (kind: Rule['kind'], method: string, path: string) => {
    rules.push({ kind, method, path });
    save();
    return `${kind} ${method} ${path}`;
  };

  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    const match = rules.find(
      (entry) =>
        entry.method === request.method && new RegExp(entry.path).test(path),
    );
    if (match === undefined) return nativeFetch(input, init);
    record.arrived.push(`${request.method} ${path}`);
    if (match.kind === 'refuse') {
      record.refused += 1;
      return new Response('{"error":"Verification outage"}', {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    }
    record.held += 1;
    await gate;
    return nativeFetch(input, init);
  };

  globalThis.WebSocket = class extends NativeSocket {
    constructor(
      url: string | URL,
      protocols?: ConstructorParameters<typeof NativeSocket>[1],
    ) {
      const refused = liveOffline && isLive(url);
      super(refused ? 'ws://127.0.0.1:9/' : url, protocols);
      if (refused) record.refusedSockets += 1;
      if (!isLive(url)) return;
      sockets.add(this);
      this.addEventListener('close', () => sockets.delete(this));
      this.addEventListener('message', (event: MessageEvent) => {
        if (!liveHeld || released.has(event)) return;
        event.stopImmediatePropagation();
        queued.push(event.data);
      });
    }
  };

  Reflect.defineProperty(globalThis, 'porcelainOutage', {
    value: {
      refuse: (method: string, path: string) => rule('refuse', method, path),
      hold: (method: string, path: string) => rule('hold', method, path),
      release: () => {
        release();
        resetGate();
        return 'released';
      },
      dropLive: () => {
        liveOffline = true;
        save();
        const open = sockets.size;
        for (const socket of sockets) socket.close();
        return `closed ${open} live sockets`;
      },
      holdLive: () => {
        liveHeld = true;
        save();
        return 'holding live frames';
      },
      restore: () => {
        rules.length = 0;
        liveOffline = false;
        liveHeld = false;
        save();
        release();
        resetGate();
        for (const data of queued.splice(0))
          for (const socket of sockets) {
            const event = new MessageEvent('message', { data });
            released.add(event);
            socket.dispatchEvent(event);
          }
        return 'restored';
      },
      record: () => ({ ...record, queued: queued.length, rules: rules.length }),
    },
  });
}

export function outageScript(): string {
  return `(${String(installOutage)})();\n`;
}

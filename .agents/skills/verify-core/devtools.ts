import { Schema } from 'effect';

const replySchema = Schema.Struct({
  id: Schema.optional(Schema.Number),
  method: Schema.optional(Schema.String),
  params: Schema.optional(Schema.Unknown),
  result: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.Struct({ message: Schema.String })),
  sessionId: Schema.optional(Schema.String),
});
const targetsSchema = Schema.Struct({
  targetInfos: Schema.Array(
    Schema.Struct({
      targetId: Schema.String,
      type: Schema.String,
      url: Schema.String,
    }),
  ),
});
const attachedSchema = Schema.Struct({ sessionId: Schema.String });

type Listener = (params: unknown) => void;
type Pending = { done: (value: unknown) => void; fail: (error: Error) => void };

export class DevTools {
  private readonly socket: WebSocket;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private next = 1;

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener('message', (event: MessageEvent) => {
      if (typeof event.data === 'string') this.receive(event.data);
    });
    socket.addEventListener('close', () => {
      for (const waiting of this.pending.values())
        waiting.fail(new Error('Chrome DevTools closed the connection'));
      this.pending.clear();
    });
  }

  static connect(url: string): Promise<DevTools> {
    return new Promise((done, fail) => {
      const socket = new WebSocket(url);
      socket.addEventListener('open', () => done(new DevTools(socket)), {
        once: true,
      });
      socket.addEventListener(
        'error',
        () => fail(new Error(`Could not reach Chrome DevTools at ${url}`)),
        { once: true },
      );
    });
  }

  private receive(text: string) {
    const reply = Schema.decodeUnknownSync(replySchema)(JSON.parse(text));
    if (reply.id !== undefined) {
      const waiting = this.pending.get(reply.id);
      this.pending.delete(reply.id);
      if (reply.error !== undefined)
        waiting?.fail(new Error(reply.error.message));
      else waiting?.done(reply.result);
      return;
    }
    if (reply.method === undefined) return;
    const key = `${reply.sessionId ?? ''}:${reply.method}`;
    for (const listener of this.listeners.get(key) ?? [])
      listener(reply.params);
  }

  send(method: string, params: object = {}, sessionId?: string) {
    const id = this.next;
    this.next += 1;
    return new Promise<unknown>((done, fail) => {
      this.pending.set(id, { done, fail });
      this.socket.send(
        JSON.stringify({
          id,
          method,
          params,
          ...(sessionId === undefined ? {} : { sessionId }),
        }),
      );
    });
  }

  on(method: string, listener: Listener, sessionId?: string) {
    const key = `${sessionId ?? ''}:${method}`;
    const set = this.listeners.get(key) ?? new Set();
    set.add(listener);
    this.listeners.set(key, set);
    return () => set.delete(listener);
  }

  async page(targetId: string): Promise<PageSession> {
    const { targetInfos } = Schema.decodeUnknownSync(targetsSchema)(
      await this.send('Target.getTargets'),
    );
    const target = targetInfos.find(
      (info) => info.type === 'page' && info.targetId === targetId,
    );
    if (target === undefined)
      throw new Error(`Chrome DevTools lists no page ${targetId}`);
    const { sessionId } = Schema.decodeUnknownSync(attachedSchema)(
      await this.send('Target.attachToTarget', {
        targetId: target.targetId,
        flatten: true,
      }),
    );
    return new PageSession(this, sessionId);
  }

  close() {
    this.socket.close();
  }
}

export class PageSession {
  private readonly devtools: DevTools;
  private readonly sessionId: string;

  constructor(devtools: DevTools, sessionId: string) {
    this.devtools = devtools;
    this.sessionId = sessionId;
  }

  send(method: string, params: object = {}) {
    return this.devtools.send(method, params, this.sessionId);
  }

  on(method: string, listener: Listener) {
    return this.devtools.on(method, listener, this.sessionId);
  }
}

const requestSchema = Schema.Struct({ requestId: Schema.String });
const sentSchema = Schema.Struct({
  requestId: Schema.String,
  type: Schema.optional(Schema.String),
});
const awaitedTypes = new Set(['Document', 'Fetch', 'XHR']);

export class DataRequests {
  private readonly pending = new Set<string>();
  private lastEnd = Date.now();

  constructor(session: PageSession) {
    session.on('Network.requestWillBeSent', (params) => {
      const sent = Schema.decodeUnknownSync(sentSchema)(params);
      if (sent.type !== undefined && awaitedTypes.has(sent.type))
        this.pending.add(sent.requestId);
    });
    const ended = (params: unknown) => {
      this.pending.delete(
        Schema.decodeUnknownSync(requestSchema)(params).requestId,
      );
      this.lastEnd = Date.now();
    };
    session.on('Network.loadingFinished', ended);
    session.on('Network.loadingFailed', ended);
  }

  get inFlight() {
    return this.pending.size;
  }

  idleFor(ms: number) {
    return this.pending.size === 0 && Date.now() - this.lastEnd >= ms;
  }
}

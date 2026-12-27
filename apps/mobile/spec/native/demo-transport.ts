import type { Transport } from '@porcelain/client/transport';
import { createDemoTransport as createRealDemo } from '../../src/shared/adapters/demo-transport';

type Post = { path: string; body: unknown };

let posts: Post[] = [];
let computer: Transport | undefined;
let refusals: { ending: string; answer: () => Response }[] = [];

export function resetDemoAnswers() {
  posts = [];
  refusals = [];
}

export function postsTo(ending: string): readonly unknown[] {
  return posts
    .filter((post) => post.path.endsWith(ending))
    .map((post) => post.body);
}

export function refuseNextPost(ending: string, answer: () => Response) {
  refusals.push({ ending, answer });
}

export async function changeOnComputer(
  method: 'POST' | 'PUT',
  path: string,
  body: unknown = {},
) {
  const answer = await computer?.(path, { method, body: JSON.stringify(body) });
  if (!answer?.ok) throw new Error(`The demo refused ${path}`);
}

export function createDemoTransport(): Transport {
  const demo = createRealDemo();
  computer = demo;
  return async (path, init) => {
    if (init?.method !== 'POST') return demo(path, init);
    const sent = await new Response(init.body).text();
    posts.push({ path, body: sent === '' ? undefined : JSON.parse(sent) });
    const refusal = refusals.find((entry) => path.endsWith(entry.ending));
    if (!refusal) return demo(path, init);
    refusals = refusals.filter((entry) => entry !== refusal);
    return refusal.answer();
  };
}

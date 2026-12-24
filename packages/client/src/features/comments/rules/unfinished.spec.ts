import { expect, it } from 'vite-plus/test';
import {
  commentIdAt,
  followedPlace,
  newCommentId,
  shownLines,
} from './unfinished.ts';

const written = {
  kind: 'lines',
  path: 'total.ts',
  side: 'additions',
  start: 2,
  end: 2,
  text: 'return prices.reduce(add);',
  unique: true,
} as const;
const id = newCommentId(written);
const place = {
  id,
  ...followedPlace(written, 'one\ntwo\nthree\nreturn prices.reduce(add);\n'),
};
const moved = { ...written, start: 4, end: 4 };

it('opens the comment that moved here, and a new one on the line it left', () => {
  expect(place.anchor).toEqual(moved);
  expect(commentIdAt(moved, [place])).toBe(id);
  const left = commentIdAt({ ...written, text: 'two' }, [place]);
  expect([id, newCommentId(moved)]).not.toContain(left);
  expect(
    commentIdAt({ ...written, text: 'two' }, [
      { ...place, id: left, anchor: { ...written, text: 'two' } },
    ]),
  ).toBe(left);
});

it('shows a moved comment where the version on screen has its line', () => {
  const at = (line: number) =>
    shownLines({ ...place, anchor: moved }, ({ start }) =>
      start === line ? written.text : 'other',
    )?.start;
  expect([at(4), at(2), at(3)]).toEqual([4, 2, undefined]);
});

interface Paint {
  readonly ink: string;
  readonly deep: string;
  readonly mid: string;
  readonly wash: string;
  readonly glaze: string;
  readonly sky: string;
  readonly night: boolean;
}

export const paints = {
  'painted-day': {
    ink: '#173183',
    deep: '#1f47b8',
    mid: '#7d9de8',
    wash: '#d3dffa',
    glaze: '#fdfeff',
    sky: '#edf2fd',
    night: false,
  },
  'outline-day': {
    ink: '#5b7ac9',
    deep: '#c3d2f5',
    mid: '#dbe5fb',
    wash: '#eff4fe',
    glaze: '#ffffff',
    sky: '#ffffff',
    night: false,
  },
  'painted-night': {
    ink: '#0a1236',
    deep: '#2c57d8',
    mid: '#6c91f2',
    wash: '#24398a',
    glaze: '#e8eeff',
    sky: '#16235c',
    night: true,
  },
  'outline-night': {
    ink: '#5873c4',
    deep: '#22336b',
    mid: '#1b2850',
    wash: '#141d3d',
    glaze: '#111831',
    sky: '#111831',
    night: true,
  },
} as const satisfies Record<string, Paint>;

export type PaintName = keyof typeof paints;

const round = (value: number) => Number(value.toFixed(1));
const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

const strokes = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const rings = (
  [x, y]: readonly [number, number],
  [from, to, step]: readonly [number, number, number],
  color: string,
  width: number,
) =>
  `<g fill="none" stroke="${color}" stroke-width="${width}">${range(
    Math.floor((to - from) / step) + 1,
  )
    .map((index) => `<circle cx="${x}" cy="${y}" r="${from + index * step}"/>`)
    .join('')}</g>`;

const scales = (color: string) =>
  strokes(
    range(17)
      .flatMap((row) =>
        range(18).map((column) => {
          const x = 240 + column * 22 - (row % 2) * 11;
          return `M${x} ${236 + row * 11}a11 11 0 0 0 22 0M${x + 5.5} ${236 + row * 11}a5.5 5.5 0 0 0 11 0`;
        }),
      )
      .join(''),
    color,
    1.6,
  );

const furrows = (color: string) =>
  strokes(
    range(26)
      .map((index) => `M${-60 + index * 14} 220l120 200`)
      .join(''),
    color,
    2,
  );

const dots = (color: string) =>
  `<g fill="${color}">${range(9)
    .flatMap((row) =>
      range(31).map(
        (column) =>
          `<circle cx="${column * 14 + (row % 2) * 7}" cy="${300 + row * 14}" r="2.3"/>`,
      ),
    )
    .join('')}</g>`;

const sun = ({ ink, deep, glaze }: Paint) => {
  const rays = range(32)
    .map((index) => {
      const angle = (index / 32) * 2 * Math.PI;
      const end = index % 2 ? 62 : 72;
      const at = (radius: number) =>
        `${round(436 + radius * Math.cos(angle))} ${round(78 + radius * Math.sin(angle))}`;
      return `M${at(50)}L${at(end)}`;
    })
    .join('');
  return `${strokes(rays, ink, 2.4)}<circle cx="436" cy="78" r="42" fill="${deep}" stroke="${ink}" stroke-width="2.4"/>${rings([436, 78], [15, 33, 9], glaze, 2.2)}<circle cx="436" cy="78" r="7" fill="${glaze}"/>`;
};

const moon = ({ ink, mid, glaze, sky }: Paint, open: boolean) => {
  const stars = [
    [40, 26, 5],
    [176, 34, 3.4],
    [330, 26, 4],
    [372, 104, 3.4],
    [152, 126, 4],
    [250, 118, 3],
    [560, 34, 5],
    [508, 92, 3],
    [22, 128, 3],
    [320, 84, 3],
    [576, 96, 3],
    [206, 78, 5],
    [104, 152, 3],
  ]
    .filter(([x = 0, y = 0]) => !open || x > 300 || y > 130)
    .map(
      ([x = 0, y = 0, r = 0]) =>
        `M${x} ${y - r * 2}Q${x} ${y} ${x + r * 2} ${y}Q${x} ${y} ${x} ${y + r * 2}Q${x} ${y} ${x - r * 2} ${y}Q${x} ${y} ${x} ${y - r * 2}Z`,
    )
    .join('');
  return `${rings([436, 78], [54, 78, 12], mid, 1.6)}<circle cx="436" cy="78" r="42" fill="${glaze === sky ? ink : glaze}"/><circle cx="452" cy="68" r="35" fill="${sky}"/><path d="${stars}" fill="${glaze === sky ? ink : glaze}"/>`;
};

const cloud = (
  { ink, mid, glaze }: Paint,
  x: number,
  y: number,
  scale: number,
) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M0 40a18 18 0 0 1 6-35a26 26 0 0 1 48-10a22 22 0 0 1 38 10a18 18 0 0 1 6 35Z" fill="${glaze}" stroke="${ink}" stroke-width="${round(2.4 / scale)}"/>${strokes('M12 30h70M34 20h44', mid, round(2 / scale))}</g>`;

const birds = ({ ink }: Paint) =>
  strokes(
    [
      [196, 100, 1],
      [224, 116, 0.8],
      [180, 124, 0.7],
    ]
      .map(
        ([x = 0, y = 0, k = 1]) =>
          `M${round(x - 14 * k)} ${round(y - 6 * k)}q${round(8 * k)} ${round(-5 * k)} ${round(14 * k)} ${round(5 * k)}q${round(6 * k)} ${round(-10 * k)} ${round(14 * k)} ${round(-5 * k)}`,
      )
      .join(''),
    ink,
    2.6,
  );

const tree = (
  { ink, deep, glaze }: Paint,
  x: number,
  y: number,
  scale: number,
) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${strokes('M0 0V-26', ink, 4)}<ellipse cy="-42" rx="14" ry="24" fill="${deep}" stroke="${ink}" stroke-width="2.4"/>${strokes('M0-20V-58M0-30l8-8M0-30l-8-8M0-42l7-7M0-42l-7-7', glaze, 2)}</g>`;

const house = ({ ink, deep, mid, glaze }: Paint) =>
  `<g transform="translate(470 150)" stroke-linejoin="round"><path d="M0 0H44V40H0Z" fill="${glaze}" stroke="${ink}" stroke-width="2.4"/><path d="M-6 2L22-20L50 2Z" fill="${deep}" stroke="${ink}" stroke-width="2.4"/><path d="M17 40V22a5 5 0 0 1 10 0V40Z" fill="${deep}"/><path d="M6 12h7v8H6ZM31 12h7v8H31Z" fill="${mid}"/></g>`;

type Point = readonly [number, number];
type Curve = readonly [Point, Point, Point, Point];

const road: readonly Curve[] = [
  [
    [70, 412],
    [84, 372],
    [150, 366],
    [196, 352],
  ],
  [
    [196, 352],
    [262, 332],
    [250, 296],
    [208, 284],
  ],
  [
    [208, 284],
    [168, 270],
    [190, 246],
    [246, 252],
  ],
  [
    [246, 252],
    [330, 262],
    [376, 306],
    [434, 296],
  ],
  [
    [434, 296],
    [500, 284],
    [470, 236],
    [432, 226],
  ],
  [
    [432, 226],
    [404, 216],
    [418, 192],
    [462, 190],
  ],
];

export const roadPath = road
  .map(
    ([start, a, b, end], index) =>
      `${index === 0 ? `M${start.join(' ')}` : ''}C${a.join(' ')} ${b.join(' ')} ${end.join(' ')}`,
  )
  .join('');

const between = ([p0, p1, p2, p3]: Curve, t: number): Point => {
  const u = 1 - t;
  const mix = (axis: 0 | 1) =>
    u ** 3 * p0[axis] +
    3 * u * u * t * p1[axis] +
    3 * u * t * t * p2[axis] +
    t ** 3 * p3[axis];
  return [mix(0), mix(1)];
};

const samples = road.flatMap((curve) =>
  range(60).map((index) => between(curve, index / 60)),
);
const travelled = samples.reduce<number[]>((sums, point, index) => {
  const before = samples[index - 1] ?? point;
  return [
    ...sums,
    (sums.at(-1) ?? 0) + Math.hypot(point[0] - before[0], point[1] - before[1]),
  ];
}, []);

export function onRoad(progress: number): Point {
  const total = travelled.at(-1) ?? 0;
  const index = travelled.findIndex((length) => length >= total * progress);
  const [x, y] = samples[index] ?? [0, 0];
  return [round(x), round(y)];
}

export function landscape(
  name: PaintName,
  sky: 'clouds' | 'open' = 'clouds',
): string {
  const paint = paints[name];
  const { ink, deep, mid, wash, glaze, night } = paint;
  const field = (d: string, fill: string, pattern: string, index: number) =>
    `<clipPath id="f${index}"><path d="${d}"/></clipPath><path d="${d}" fill="${fill}"/><g clip-path="url(#f${index})">${pattern}</g>${strokes(d, ink, 2.4)}`;
  const land = [
    [
      'M-10 230C40 150 110 140 170 190C200 214 220 226 250 236L250 300H-10Z',
      wash,
      rings([90, 270], [20, 170, 11], mid, 1.6),
    ],
    [
      'M330 250C380 150 470 130 540 180C570 200 590 214 620 220V320H330Z',
      wash,
      rings([470, 290], [20, 220, 11], mid, 1.6),
    ],
    [
      'M170 250C230 150 300 130 350 190C380 224 410 240 440 250V310H170Z',
      deep,
      rings([290, 300], [30, 220, 12], glaze, 1.8),
    ],
    [
      'M-10 262C60 226 140 226 210 262C240 276 270 280 300 280V420H-10Z',
      mid,
      furrows(glaze),
    ],
    [
      'M250 282C330 236 420 230 500 262C540 276 580 270 620 254V420H250Z',
      wash,
      scales(ink),
    ],
    [
      'M-10 330C70 300 170 306 240 340C300 366 360 380 420 420H-10Z',
      deep,
      dots(glaze),
    ],
    [
      'M340 420C380 350 470 320 620 330V420Z',
      mid,
      rings([620, 430], [20, 320, 12], glaze, 2),
    ],
  ] as const;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">',
    `<path d="M0 0H600V400H0Z" fill="${paint.sky}"/>`,
    night ? moon(paint, sky === 'open') : sun(paint),
    ...(sky === 'open'
      ? []
      : [
          night ? '' : birds(paint),
          cloud(paint, 60, 44, 1),
          cloud(paint, 228, 30, 0.72),
        ]),
    cloud(paint, 520, 120, 0.7),
    ...land.map(([d, fill, pattern], index) => field(d, fill, pattern, index)),
    strokes(roadPath, ink, 27),
    strokes(roadPath, glaze, 21.5),
    tree(paint, 38, 330, 1.1),
    tree(paint, 66, 322, 0.8),
    tree(paint, 300, 352, 1.15),
    tree(paint, 330, 366, 0.85),
    tree(paint, 552, 330, 1.2),
    tree(paint, 524, 340, 0.85),
    tree(paint, 356, 252, 0.75),
    tree(paint, 124, 258, 0.7),
    house(paint),
    '</svg>',
  ].join('');
}

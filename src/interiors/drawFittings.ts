import { fillAround, finish, type Batch } from "../render/geometry.ts";
import {
  blackEnamel,
  blackGlass,
  castIron,
  chrome,
  enamel,
  porcelain,
  roomFinish,
  steel,
  type decoration,
} from "./finishes.ts";
import { counterDepth, counterTop, fittings, type Fitting } from "./fittings.ts";
import {
  border,
  fine,
  lathe,
  panelMold,
  round,
  type Face,
  type Paint,
  type Profile,
} from "./molding.ts";
import type { Plan } from "./plan.ts";
import { arc, block, tube, vessel, type Ring } from "./solids.ts";

type Style = ReturnType<typeof decoration>;
type Flat = Style["flats"][number];

export function drawFittings(batch: Batch, plan: Plan, { flats }: Style) {
  const { point, datum, storey } = plan.shell;
  for (const item of fittings(plan)) {
    const { corner, along, out, floor } = item;
    const face: Face = (u, v, d) => {
      const [x, z] = point([
        corner[0] + along[0] * u + out[0] * d,
        corner[1] + along[1] * u + out[1] * d,
      ]);
      return [x, datum + floor * storey + v, -z];
    };
    const flat = flats[floor];
    if (item.kind === "counter") drawCounter(batch, face, item, flat);
    else if (item.kind === "fridge") drawFridge(batch, face, item, flat);
    else if (item.kind === "tub") drawTub(batch, face, item, flat);
    else if (item.kind === "toilet") drawToilet(batch, face, item);
    else drawBasin(batch, face, item, flat);
  }
}

const white = 0xffffff,
  counterThick = 0.038,
  upperLow = 1.4,
  upperHigh = 2.16,
  upperDepth = 0.33,
  frontDepth = 0.6;

function handle(
  batch: Batch,
  face: Face,
  [u, v, d]: [number, number, number],
  pull: string,
  upright: boolean,
) {
  if (pull === "knob") {
    lathe(batch, round, pullKnob, (p, q, h) => face(u + p, v + q, d + h), chrome);
    return;
  }
  const half = 0.07,
    at = (k: number, h: number) => (upright ? face(u, v + k, d + h) : face(u + k, v, d + h));
  tube(batch, [at(-half, 0), at(-half, 0.028), at(half, 0.028), at(half, 0)], 0.005, chrome, 6);
}
const pullKnob: Profile = [
  [0, 0.007],
  [0.012, 0.006],
  [0.018, 0.013],
  [0.026, 0.013],
  [0.031, 0.007],
  [0.032, 0],
];
// A door or drawer front: a slab with a framed panel.
function front(
  batch: Batch,
  face: Face,
  [left, right]: [number, number],
  [low, high]: [number, number],
  depth: number,
  paint: Paint,
) {
  block(batch, face, [left, right], [low, high], [depth, depth + 0.019], paint);
  const rail = Math.min(0.055, (right - left) / 4, (high - low) / 4);
  const inner: Face = (u, v, d) => face(u, v, depth + 0.0195 + d);
  border(batch, inner, panelMold, [left + rail, right - rail, low + rail, high - rail], paint);
}
function doors(
  batch: Batch,
  face: Face,
  [from, to]: [number, number],
  [low, high]: [number, number],
  depth: number,
  { cabinet, pull }: Flat["fit"],
  upper: boolean,
) {
  const count = Math.max(1, Math.round((to - from) / 0.42)),
    wide = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const [left, right] = [from + i * wide + 0.003, from + (i + 1) * wide - 0.003];
    front(batch, face, [left, right], [low, high], depth, cabinet);
    // Pairs open from the middle.
    const u = i % 2 || count === 1 ? left + 0.03 : right - 0.03;
    handle(batch, face, [u, upper ? low + 0.11 : high - 0.11, depth + 0.02], pull, true);
  }
}

function drawCounter(
  batch: Batch,
  face: Face,
  { modules, width }: Extract<Fitting, { kind: "counter" }>,
  { fit, tile }: Flat,
) {
  const { cabinet, counter, appliance, pull } = fit,
    stone = { color: counter, surface: roomFinish.stone };
  const edge = counterTop - counterThick;
  let from = 0;
  for (const { kind, width: wide } of modules) {
    const to = from + wide,
      middle = (from + to) / 2;
    const over: Face = (u, v, d) => face(middle + u, v, d);
    if (kind === "range") {
      drawRange(batch, over, wide, appliance);
      drawHood(batch, over, wide, appliance, pull === "bar");
      block(batch, face, [from, to], [1.83, upperHigh], [0, upperDepth], cabinet);
      doors(batch, face, [from, to], [1.84, upperHigh - 0.01], upperDepth, fit, true);
      from = to;
      continue;
    }
    if (kind === "dishwasher") {
      for (const u of [from, to - 0.018])
        block(batch, face, [u, u + 0.018], [0, edge], [0, frontDepth], cabinet, 0.002);
      block(
        batch,
        face,
        [from + 0.02, to - 0.02],
        [0.1, edge - 0.004],
        [0, 0.615],
        appliance,
        0.01,
      );
      block(batch, face, [from + 0.02, to - 0.02], [0, 0.1], [0, 0.55], blackEnamel);
      block(batch, face, [from + 0.03, to - 0.03], [0.79, 0.86], [0.6, 0.62], blackEnamel);
      tube(batch, bar(over, wide / 2 - 0.06, 0.75, 0.615), 0.009, chrome);
      for (let i = 0; i < 5; i++)
        print(batch, over, [0.08 + i * 0.03, 0.827], [0.012, 0.004], 0.6205);
    } else {
      // The bowls hang inside an open case.
      const top = kind === "sink" ? 0.7 : edge;
      block(batch, face, [from, to], [0.1, top], [0, frontDepth], cabinet, 0.002);
      if (kind === "sink") {
        block(batch, face, [from, to], [top, edge], [frontDepth - 0.02, frontDepth], cabinet);
        for (const u of [from, to - 0.018])
          block(batch, face, [u, u + 0.018], [top, edge], [0, frontDepth - 0.02], cabinet, 0.001);
      }
      block(batch, face, [from, to], [0, 0.1], [0, frontDepth - 0.07], blackEnamel);
      // A drawer over the doors, or a false front over the sink.
      if (wide > 0.16) {
        front(batch, face, [from + 0.003, to - 0.003], [0.72, 0.862], frontDepth, cabinet);
        if (kind === "cabinet") handle(batch, face, [middle, 0.79, frontDepth + 0.02], pull, false);
        doors(batch, face, [from, to], [0.115, 0.712], frontDepth, fit, false);
      }
    }
    counterSlab(batch, face, [from, to], kind === "sink", stone);
    if (kind === "sink") drawSink(batch, over);
    // Tile covers the wall in a renovated kitchen. Others have a low stone lip.
    if (tile.surface !== roomFinish.subway)
      block(batch, face, [from, to], [counterTop, counterTop + 0.1], [0, 0.02], stone);
    block(batch, face, [from, to], [upperLow, upperHigh], [0, upperDepth], cabinet, 0.002);
    if (wide > 0.16)
      doors(batch, face, [from, to], [upperLow + 0.004, upperHigh - 0.01], upperDepth, fit, true);
    from = to;
  }
  if (tile.surface === roomFinish.subway)
    batch.sheet(
      [0, width].map((u) => [counterTop - 0.02, upperLow + 0.02].map((v) => face(u, v, 0.01))),
      (row, column) => [row * width, column * (upperLow - counterTop + 0.04)],
      tile.body,
      tile.surface,
    );
  // A small crown finishes the upper cabinets.
  block(
    batch,
    face,
    [-0.012, width + 0.012],
    [upperHigh, upperHigh + 0.03],
    [0, upperDepth + 0.03],
    cabinet,
    0.012,
  );
}
// A bar handle that stands off a door.
const bar = (face: Face, half: number, v: number, d: number) => [
  face(-half, v, d),
  face(-half, v, d + 0.035),
  face(-half + 0.01, v, d + 0.042),
  face(half - 0.01, v, d + 0.042),
  face(half, v, d + 0.035),
  face(half, v, d),
];

const basinHalf = 0.37,
  basinNear = 0.12,
  basinFar = 0.54;
function counterSlab(
  batch: Batch,
  face: Face,
  [from, to]: [number, number],
  sink: boolean,
  paint: Paint,
) {
  const deep = counterDepth,
    middle = (from + to) / 2;
  if (!sink) {
    block(
      batch,
      face,
      [from, to],
      [counterTop - counterThick, counterTop],
      [0, deep],
      paint,
      0.008,
    );
    return;
  }
  // The front edge stays whole and the top opens around the bowls.
  block(
    batch,
    face,
    [from, to],
    [counterTop - counterThick, counterTop],
    [basinFar, deep],
    paint,
    0.008,
  );
  const hole = {
    left: middle - basinHalf - from,
    right: middle + basinHalf - from,
    low: basinNear,
    high: basinFar + 1,
  };
  fillAround(to - from, 0, basinFar, [hole], ({ left, right, low, high }) =>
    batch.sheet(
      [low, high].map((d) => [left, right].map((u) => face(from + u, counterTop, d))),
      (row, column) => [from + (column ? right : left), row ? high : low],
      paint.color,
      paint.surface,
    ),
  );
}
function drawSink(batch: Batch, face: Face) {
  const center = (basinNear + basinFar) / 2,
    half = (basinFar - basinNear) / 2;
  // A raised rim and the deck between two bowls.
  for (const way of [-1, 1]) {
    const u = way * (basinHalf / 2);
    const wide = basinHalf / 2;
    const rings: Ring[] = [
      [counterTop, wide + 0.012, half + 0.012, 0, 12],
      [counterTop + 0.004, wide + 0.006, half + 0.008, 0, 12],
      [counterTop + 0.004, wide - 0.012, half - 0.02, 0.004, 8],
      [counterTop - 0.006, wide - 0.02, half - 0.028, 0.004, 7],
      [counterTop - 0.15, wide - 0.028, half - 0.036, 0.004, 7],
      [counterTop - 0.17, wide - 0.05, half - 0.06, 0.004, 5],
      [counterTop - 0.175, 0.045, 0.045, 0.004],
      [counterTop - 0.18, 0, 0, 0.004],
    ];
    vessel(batch, face, [u, center], rings, steel, 32);
  }
  faucet(batch, face, 0, basinNear - 0.05, counterTop, 0.2, 0.19);
}
// A gooseneck with one lever.
function faucet(
  batch: Batch,
  face: Face,
  u: number,
  d: number,
  y: number,
  rise: number,
  reach: number,
) {
  const r = reach / 2;
  lathe(batch, round, escutcheon, (p, q, h) => face(u + p, y + h, d + q), chrome);
  const neck = arc(Math.PI, 0, 8).map(([c, s]) => face(u, y + rise + s * r, d + r + c * r));
  tube(batch, [face(u, y, d), ...neck, face(u, y + rise - 0.03, d + reach)], 0.011, chrome);
  tube(
    batch,
    [
      face(u + 0.015, y + 0.05, d),
      face(u + 0.04, y + 0.055, d),
      face(u + 0.095, y + 0.09, d + 0.01),
    ],
    0.006,
    chrome,
  );
}
const escutcheon: Profile = [
  [0, 0.028],
  [0.008, 0.027],
  [0.014, 0.018],
  [0.08, 0.016],
  [0.084, 0],
];

const seal: Paint = { color: 0x2b2c2d, surface: roomFinish.trim },
  pale = 0xb9bbbb,
  dark = 0x2a2b2c;
// A small printed mark that lies on a panel.
function print(
  batch: Batch,
  face: Face,
  [u, v]: [number, number],
  [wide, high]: [number, number],
  d: number,
  color = pale,
  surface = roomFinish.trim,
) {
  batch.sheet(
    [-wide / 2, wide / 2].map((x) => [-high / 2, high / 2].map((y) => face(u + x, v + y, d))),
    (row, column) => [row * wide, column * high],
    color,
    surface,
  );
}
// Segments a to g of each digit. Nobody has set these since the last outage.
const segments = [
  [0, 1, 1, 0],
  [0.5, 0.5, 0, 1],
  [0.5, -0.5, 0, 1],
  [0, -1, 1, 0],
  [-0.5, -0.5, 0, 1],
  [-0.5, 0.5, 0, 1],
  [0, 0, 1, 0],
];
const digits = [
  [1, 2],
  [0, 1, 6, 4, 3],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 5],
];
function clock(batch: Batch, face: Face, d: number, high: number) {
  const half = high / 2,
    wide = high * 0.5,
    thick = high * 0.1,
    glow = 0x2f9f78;
  digits.forEach((lit, i) => {
    const middle = (i - 1.5) * high * 0.78 + (i < 2 ? -1 : 1) * high * 0.1;
    for (const k of lit) {
      const [x, y, across, up] = segments[k];
      print(
        batch,
        face,
        [middle + x * wide, y * half],
        [across ? wide - thick : thick, up ? half - thick : thick],
        d,
        glow,
        finish.illuminated,
      );
    }
  });
  for (const y of [-0.4, 0.4])
    print(batch, face, [0, y * half], [thick, thick], d, glow, finish.illuminated);
}

function drawRange(batch: Batch, face: Face, width: number, body: Paint) {
  const half = width / 2 - 0.003,
    span: [number, number] = [-half, half];
  block(batch, face, span, [0.08, 0.905], [0.02, 0.62], body);
  block(batch, face, span, [0, 0.08], [0.02, 0.56], blackEnamel);
  // Storage drawer, oven door with its glass, then the knobs.
  block(batch, face, [-half + 0.006, half - 0.006], [0.09, 0.25], [0.6, 0.638], body, 0.01);
  block(batch, face, [-half + 0.006, half - 0.006], [0.26, 0.76], [0.6, 0.645], body, 0.012);
  block(batch, face, [-half + 0.13, half - 0.13], [0.36, 0.63], [0.64, 0.648], blackGlass);
  tube(batch, bar(face, half - 0.05, 0.71, 0.645), 0.011, chrome);
  block(batch, face, span, [0.77, 0.905], [0.58, 0.64], body, 0.014);
  for (let i = 0; i < 5; i++)
    lathe(
      batch,
      round,
      dial,
      (p, q, h) => face((i - 2) * 0.125 + p, 0.835 + q, 0.64 + h),
      blackEnamel,
    );
  // A pointer on each dial and its marks on the panel.
  const ink = body === blackEnamel ? pale : dark;
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.125;
    print(batch, face, [u, 0.844], [0.003, 0.014], 0.6725);
    for (const angle of [0.25, 0.75, 1.25, 1.75, 2.25, 2.75].map((k) => k * 1.2 - 0.23))
      print(
        batch,
        face,
        [u + Math.cos(angle) * 0.031, 0.835 + Math.sin(angle) * 0.031],
        [0.003, 0.003],
        0.6404,
        ink,
      );
  }
  block(batch, face, span, [0.9, 0.918], [0.02, 0.645], body, 0.008);
  block(batch, face, [-half + 0.02, half - 0.02], [0.905, 0.921], [0.07, 0.61], blackEnamel);
  // Back guard with a dark clock.
  block(batch, face, span, [0.9, 1.08], [0.02, 0.075], body, 0.015);
  block(batch, face, [-0.13, 0.13], [0.97, 1.04], [0.07, 0.078], blackGlass);
  clock(batch, (u, v, d) => face(u, 1.008 + v, d), 0.079, 0.026);
  for (const u of [-0.1, -0.075, 0.075, 0.1])
    for (const v of [0.995, 1.018]) print(batch, face, [u, v], [0.013, 0.005], 0.0792);
  for (const way of [-1, 1]) {
    const middle = (way * half) / 2;
    for (const d of [0.2, 0.47])
      lathe(batch, fine, burner, (p, q, h) => face(middle + p, 0.921 + h, d + q), castIron);
    // Cast grates: a frame with fingers over each pair of burners.
    const [l, r, y] = [middle - half / 2 + 0.03, middle + half / 2 - 0.012, 0.951];
    const lines = [
      [l, 0.09, l, 0.59],
      [r, 0.09, r, 0.59],
      [l, 0.09, r, 0.09],
      [l, 0.335, r, 0.335],
      [l, 0.59, r, 0.59],
      [middle, 0.09, middle, 0.59],
    ];
    for (const [a, b, c, e] of lines)
      tube(batch, [face(a, y, b), face(c, y, e)], 0.0065, castIron, 6);
    for (const u of [l, r])
      for (const d of [0.09, 0.59])
        tube(batch, [face(u, 0.92, d), face(u, y, d)], 0.0065, castIron, 6);
  }
}
const dial: Profile = [
  [0, 0.022],
  [0.008, 0.022],
  [0.012, 0.018],
  [0.03, 0.016],
  [0.032, 0],
];
const burner: Profile = [
  [0, 0.05],
  [0.012, 0.045],
  [0.013, 0.036],
  [0.02, 0.034],
  [0.022, 0],
];
// A slim hood, or a microwave in the newer kitchens.
function drawHood(batch: Batch, face: Face, width: number, body: Paint, microwave: boolean) {
  const half = width / 2 - 0.002;
  if (!microwave) {
    block(batch, face, [-half, half], [1.7, 1.83], [0, 0.46], body, 0.03);
    block(batch, face, [-half + 0.04, half - 0.04], [1.695, 1.71], [0.05, 0.42], blackEnamel);
    return;
  }
  block(batch, face, [-half, half], [1.41, 1.83], [0, 0.38], body, 0.008);
  block(batch, face, [-half + 0.03, half - 0.2], [1.47, 1.78], [0.37, 0.388], blackGlass);
  block(batch, face, [half - 0.15, half - 0.02], [1.47, 1.78], [0.37, 0.386], blackGlass);
  const panel = half - 0.085;
  clock(batch, (u, v, d) => face(panel + u, 1.745 + v, d), 0.387, 0.02);
  // A keypad, with one wide key at the bottom.
  for (let row = 0; row < 5; row++)
    for (let column = 0; column < 3; column++)
      print(
        batch,
        face,
        [panel + (column - 1) * 0.032, 1.695 - row * 0.034],
        [0.012, 0.005],
        0.3872,
      );
  print(batch, face, [panel, 1.515], [0.044, 0.008], 0.3872);
  const post = half - 0.175;
  tube(
    batch,
    [
      face(post, 1.46, 0.38),
      face(post, 1.47, 0.415),
      face(post, 1.78, 0.415),
      face(post, 1.79, 0.38),
    ],
    0.009,
    chrome,
  );
}

function drawFridge(batch: Batch, face: Face, { width, depth, height }: Fitting, { fit }: Flat) {
  const body = fit.appliance,
    split = height * 0.68;
  const span: [number, number] = [0.02, width - 0.02],
    front = depth - 0.03;
  block(batch, face, span, [0.03, height - 0.005], [0.03, front - 0.07], {
    color: body === steel ? 0x55585a : body.color,
    surface: roomFinish.enamel,
  });
  // The door seals show as a dark line behind both doors.
  block(
    batch,
    face,
    [0.028, width - 0.028],
    [0.1, height - 0.008],
    [front - 0.072, front - 0.064],
    seal,
  );
  block(batch, face, span, [0, 0.09], [0.05, front - 0.09], blackEnamel);
  // The freezer is on top. Soft corners catch the light.
  block(batch, face, span, [0.1, split - 0.004], [front - 0.066, front], body, 0.018);
  block(batch, face, span, [split + 0.004, height], [front - 0.066, front], body, 0.018);
  // A small badge, and the caps over the hinges.
  block(
    batch,
    face,
    [width - 0.15, width - 0.07],
    [height - 0.09, height - 0.075],
    [front, front + 0.003],
    chrome,
    0.001,
  );
  for (const y of [height, split - 0.004])
    block(
      batch,
      face,
      [width - 0.09, width - 0.03],
      [y, y + 0.008],
      [front - 0.075, front - 0.02],
      blackEnamel,
      0.003,
    );
  const metal = body === enamel ? enamel : body === steel ? chrome : blackEnamel;
  for (const [low, high] of [
    [split - 0.55, split - 0.05],
    [split + 0.05, split + 0.32],
  ])
    tube(
      batch,
      [
        face(0.07, low, front),
        face(0.07, low + 0.02, front + 0.04),
        face(0.07, high - 0.02, front + 0.04),
        face(0.07, high, front),
      ],
      0.012,
      metal,
    );
}

function drawTub(
  batch: Batch,
  face: Face,
  { width, length, depth, footed, surround }: Extract<Fitting, { kind: "tub" }>,
  { tile }: Flat,
) {
  const u = footed ? width / 2 : length / 2,
    rim = footed ? 0.6 : 0.5,
    // The taps are at the end nearer the corner.
    tap = u - length / 2;
  if (footed) {
    const d = depth / 2 + 0.05,
      [half, across] = [length / 2, depth / 2 - 0.02];
    vessel(
      batch,
      face,
      [u, d],
      [
        [0.13, 0.3, 0.12, 0, 2.6],
        [0.15, half - 0.32, across - 0.18, 0, 2.6],
        [0.24, half - 0.14, across - 0.09, 0, 2.6],
        [0.42, half - 0.06, across - 0.045, 0, 2.7],
        [rim - 0.03, half - 0.03, across - 0.028, 0, 2.8],
        [rim - 0.018, half, across, 0, 2.8],
        [rim, half - 0.004, across - 0.004, 0, 2.8],
        [rim + 0.004, half - 0.022, across - 0.022, 0, 2.8],
        [rim - 0.012, half - 0.044, across - 0.044, 0, 2.8],
        [0.35, half - 0.09, across - 0.075, 0, 2.7],
        [0.21, half - 0.17, across - 0.12, 0, 2.6],
        [0.175, half - 0.34, across - 0.2, 0, 2.6],
        [0.172, 0, 0],
      ],
      porcelain,
      40,
    );
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        lathe(
          batch,
          round,
          claw,
          (p, q, h) => face(u + a * (half - 0.33) + p, h, d + b * (across - 0.16) + q),
          chrome,
        );
  } else {
    // An apron tub set into the alcove, with a tiled ledge at the end.
    block(batch, face, [0, length], [0, rim], [depth - 0.09, depth], porcelain, 0.03);
    const center = (depth + 0.02) / 2;
    vessel(
      batch,
      face,
      [u, center],
      [
        [rim - 0.002, length / 2, center - 0.022, 0, 40],
        [rim, length / 2 - 0.07, center - 0.08, 0, 6],
        [rim - 0.015, length / 2 - 0.09, center - 0.1, 0, 5],
        [0.25, length / 2 - 0.14, center - 0.13, 0, 4.5],
        [0.14, length / 2 - 0.2, center - 0.17, 0, 4],
        [0.12, length / 2 - 0.3, center - 0.25, 0, 3.5],
        [0.118, 0, 0],
      ],
      porcelain,
      48,
    );
    if (width - length > 0.02) {
      const ledge = { color: tile.body, surface: tile.surface };
      block(batch, face, [length, width], [0, rim], [0, depth], ledge, 0.002);
      batch.sheet(
        [length, width].map((x) => [0, depth].map((d) => face(x, rim + 0.001, d))),
        (row, column) => [row * (width - length), column * depth],
        tile.body,
        tile.surface,
      );
    }
    if (surround) {
      const [low, high] = [rim - 0.01, 2.02],
        thick = 0.025;
      const panel = (at: (a: number, v: number) => ReturnType<Face>, wide: number) => {
        batch.sheet(
          [0, wide].map((a) => [low, high].map((v) => at(a, v))),
          (row, column) => [row * wide, column ? high : low],
          tile.body,
          tile.surface,
        );
      };
      panel((a, v) => face(a, v, thick), width);
      panel((a, v) => face(thick, v, a), depth);
      panel((a, v) => face(width - thick, v, a), depth);
      // A narrow cap closes the top and the front edges.
      const cap = { color: tile.cap, surface: roomFinish.opal };
      block(batch, face, [0, width], [high, high + 0.03], [0, thick + 0.006], cap, 0.008);
      const ends: Face = (a, v, d) => face(d, v, a);
      block(batch, ends, [0, depth], [high, high + 0.03], [0, thick + 0.006], cap, 0.008);
      const others: Face = (a, v, d) => face(width - d, v, a);
      block(batch, others, [0, depth], [high, high + 0.03], [0, thick + 0.006], cap, 0.008);
      for (const side of [ends, others])
        block(
          batch,
          side,
          [depth - 0.004, depth + 0.02],
          [0, high + 0.03],
          [0, thick + 0.006],
          cap,
          0.006,
        );
    }
  }
  // Spout, handles and the pipe up to the shower head.
  const wall = footed ? 0.02 : surround ? 0.025 : 0.014,
    line = footed ? depth / 2 + 0.05 : (depth + 0.02) / 2;
  if (footed) {
    const x = tap - 0.02;
    for (const way of [-1, 1])
      tube(
        batch,
        [face(x, 0, line + way * 0.09), face(x, rim + 0.06, line + way * 0.09)],
        0.01,
        chrome,
      );
    tube(
      batch,
      [face(x, rim + 0.06, line - 0.11), face(x, rim + 0.06, line + 0.11)],
      0.016,
      chrome,
    );
    tube(
      batch,
      [
        face(x, rim + 0.06, line),
        face(x + 0.12, rim + 0.05, line),
        face(x + 0.14, rim + 0.02, line),
      ],
      0.014,
      chrome,
    );
    for (const way of [-1, 1])
      lathe(
        batch,
        round,
        cross,
        (p, q, h) => face(x + p, rim + 0.075 + h, line + way * 0.09 + q),
        porcelain,
      );
    tube(
      batch,
      [
        face(x, rim + 0.06, line),
        face(x, 1.95, line),
        face(x + 0.04, 2.02, line),
        face(x + 0.22, 2.02, line),
        face(x + 0.25, 1.99, line),
      ],
      0.01,
      chrome,
    );
    lathe(batch, round, rose, (p, q, h) => face(x + 0.25 + p, 1.92 + h, line + q), chrome);
  } else {
    tube(
      batch,
      [face(wall, 0.62, line), face(wall + 0.11, 0.62, line), face(wall + 0.13, 0.6, line)],
      0.02,
      chrome,
    );
    lathe(batch, round, plate, (p, q, h) => face(wall + h, 0.95 + p, line + q), chrome);
    tube(batch, [face(wall + 0.04, 0.95, line), face(wall + 0.06, 0.88, line)], 0.008, chrome);
    tube(
      batch,
      [face(wall, 1.98, line), face(wall + 0.08, 1.99, line), face(wall + 0.14, 1.94, line)],
      0.009,
      chrome,
    );
    lathe(batch, round, rose, (p, q, h) => face(wall + 0.15 + p, 1.87 + h, line + q), chrome);
  }
  // The curtain is drawn back to the far end of its rail.
  const rail = depth + (footed ? 0.07 : 0.05),
    y = 1.93;
  tube(batch, [face(0, y, rail), face(width, y, rail)], 0.011, chrome);
  const folds = 44,
    bunch = Math.min(0.5, width / 3);
  const cloth = Array.from({ length: folds + 1 }, (_, i) => {
    const a = i / folds,
      wave = Math.sin(a * Math.PI * 14);
    return (v: number, sway: number) =>
      face(width - 0.05 - bunch * a, v, rail + 0.012 + wave * sway + Math.sin(a * 9) * 0.008);
  });
  batch.sheet(
    [y - 0.02, 1.2, footed ? 0.3 : 0.2].map((v, row) =>
      cloth.map((at) => at(v, 0.018 + row * 0.008)),
    ),
    (row, column) => [row * 0.8, column * 0.03],
    tile.cap === tile.body ? 0xe9e7e1 : 0xdcd9d0,
    roomFinish.trim,
  );
}
const claw: Profile = [
  [0, 0.022],
  [0.02, 0.03],
  [0.045, 0.024],
  [0.08, 0.018],
  [0.13, 0.034],
  [0.19, 0.04],
];
const cross: Profile = [
  [0, 0.012],
  [0.02, 0.012],
  [0.024, 0.03],
  [0.034, 0.03],
  [0.04, 0.01],
  [0.042, 0],
];
const rose: Profile = [
  [0, 0],
  [0.001, 0.05],
  [0.01, 0.052],
  [0.03, 0.03],
  [0.06, 0.014],
  [0.08, 0.012],
];
const plate: Profile = [
  [0, 0.07],
  [0.008, 0.066],
  [0.012, 0.03],
  [0.045, 0.024],
  [0.048, 0],
];

function drawToilet(batch: Batch, face: Face, { width }: Fitting) {
  const u = width / 2;
  // Foot, bowl and seat in one shell, then the lid and tank.
  vessel(
    batch,
    face,
    [u, 0.42],
    [
      [0, 0.115, 0.24, -0.06, 2.6],
      [0.05, 0.105, 0.22, -0.06, 2.5],
      [0.18, 0.105, 0.2, -0.05, 2.3],
      [0.28, 0.15, 0.235, -0.02, 2.2],
      [0.37, 0.182, 0.265, 0.005, 2.2],
      [0.395, 0.184, 0.268, 0.006, 2.2],
      [0.398, 0.17, 0.25, 0.006, 2.2],
    ],
    porcelain,
  );
  vessel(
    batch,
    face,
    [u, 0.42],
    [
      [0.4, 0.17, 0.25, 0.006, 2.2],
      [0.402, 0.187, 0.27, 0.006, 2.2],
      [0.414, 0.189, 0.272, 0.006, 2.2],
      [0.418, 0.186, 0.268, 0.006, 2.2],
      [0.42, 0.189, 0.272, 0.006, 2.2],
      [0.434, 0.186, 0.268, 0.004, 2.2],
      [0.442, 0.16, 0.24, 0.002, 2.2],
      [0.446, 0, 0],
    ],
    porcelain,
  );
  block(batch, face, [u - 0.1, u + 0.1], [0.3, 0.4], [0.03, 0.24], porcelain, 0.02);
  block(batch, face, [u - 0.215, u + 0.215], [0.39, 0.735], [0.025, 0.205], porcelain, 0.03);
  block(batch, face, [u - 0.225, u + 0.225], [0.735, 0.765], [0.02, 0.217], porcelain, 0.012);
  tube(
    batch,
    [face(u - 0.17, 0.67, 0.2), face(u - 0.17, 0.67, 0.22), face(u - 0.1, 0.66, 0.225)],
    0.007,
    chrome,
  );
  tube(
    batch,
    [face(u - 0.2, 0.15, 0), face(u - 0.2, 0.15, 0.05), face(u - 0.17, 0.4, 0.08)],
    0.006,
    chrome,
  );
}

function drawBasin(
  batch: Batch,
  face: Face,
  { width, depth, height }: Fitting,
  { fit, tile }: Flat,
) {
  const u = width / 2,
    d = depth / 2 + 0.015;
  const vanity = tile.surface === roomFinish.subway;
  const deck: Ring[] = [
    [height - 0.05, u - 0.012, depth / 2 - 0.01, 0, 9],
    [height - 0.008, u, depth / 2, 0, 9],
    [height, u - 0.008, depth / 2 - 0.008, 0, 9],
  ];
  const bowl: Ring[] = [
    [height + 0.001, u - 0.07, depth / 2 - 0.075, 0.03, 2.4],
    [height - 0.012, u - 0.085, depth / 2 - 0.09, 0.03, 2.4],
    [height - 0.09, u - 0.12, depth / 2 - 0.115, 0.03, 2.3],
    [height - 0.12, 0.05, 0.04, 0.03],
    [height - 0.123, 0, 0, 0.03],
  ];
  if (vanity) {
    const box = [0.02, width - 0.02] as [number, number];
    // The bowl hangs inside the top of the case.
    const under = height - 0.13,
      top: [number, number] = [under, height - 0.05];
    block(batch, face, box, [0.09, under], [0, depth - 0.03], fit.cabinet);
    block(batch, face, box, top, [depth - 0.045, depth - 0.03], fit.cabinet);
    for (const side of [box[0], box[1] - 0.015])
      block(batch, face, [side, side + 0.015], top, [0, depth - 0.045], fit.cabinet);
    block(batch, face, box, [0, 0.09], [0, depth - 0.1], blackEnamel);
    doors(batch, face, box, [0.1, height - 0.06], depth - 0.03, fit, false);
  } else {
    // A tapered pedestal under a deeper bowl.
    vessel(
      batch,
      face,
      [u, 0.17],
      [
        [0, 0.12, 0.11, 0, 3],
        [0.03, 0.115, 0.105, 0, 3],
        [0.06, 0.085, 0.08, 0, 2.6],
        [0.4, 0.07, 0.068, 0, 2.4],
        [height - 0.2, 0.08, 0.075, 0, 2.4],
        [height - 0.15, 0.12, 0.1, 0.02, 2.4],
      ],
      porcelain,
    );
    deck.unshift([height - 0.17, 0.1, 0.09, 0], [height - 0.11, u - 0.09, depth / 2 - 0.08, 0, 3]);
  }
  vessel(batch, face, [u, d], [...deck, ...bowl], porcelain, 36);
  faucet(batch, face, u, 0.075, height, 0.07, 0.11);
  // A mirrored cabinet above.
  const [low, high, half] = [1.32, 1.92, 0.24];
  const case_ = { color: white, surface: roomFinish.trim };
  block(batch, face, [u - half, u + half], [low, high], [0, 0.11], case_);
  block(
    batch,
    face,
    [u - half + 0.02, u + half - 0.02],
    [low + 0.02, high - 0.02],
    [0.1, 0.114],
    { color: 0x98a1a5, surface: roomFinish.brass },
    0.006,
  );
}

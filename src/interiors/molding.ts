import type { Batch, Vector } from "../render/geometry.ts";
import type { Spot } from "./plan.ts";

// Rounded trim. A profile lists points across the piece and out from the wall,
// in meters. Neighboring points share vertices, so narrow bevels shade as
// curves and flat boards stay flat.
export type Profile = readonly (readonly [across: number, out: number])[];
export type Place = (across: number, out: number) => Vector;
export type Paint = { color: number; surface: number };

// Break the shading where a profile turns by more than about 50 degrees.
const crease = 0.64;
function smoothRuns(profile: Profile) {
  const runs: [number, number][] = [];
  let start = 0;
  for (let i = 1; i < profile.length; i++) {
    const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]];
    if (c) {
      const [x, y, X, Y] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
      if (x * X + y * Y > crease * Math.hypot(x, y) * Math.hypot(X, Y)) continue;
    }
    runs.push([start, i]);
    start = i;
  }
  return runs;
}

// Stretch a profile between its two ends. Different ends make a miter.
export function sweep(
  batch: Batch,
  profile: Profile,
  start: Place,
  end: Place,
  { color, surface }: Paint,
) {
  const [a, b] = [start, end].map((place) => profile.map(([w, d]) => place(w, d)));
  // A mitered return has no length at the wall, so measure the longest edge.
  const length = Math.max(
    ...a.map((p, i) => Math.hypot(b[i][0] - p[0], b[i][1] - p[1], b[i][2] - p[2])),
  );
  if (length < 1e-4) return;
  // Shift the grain, so parallel boards never repeat.
  const shift = Math.abs(a[0][0] * 3.1 + a[0][1] * 1.7 + a[0][2] * 2.3) % 7;
  let v = shift;
  const across = profile.map(([w, d], i) => {
    if (i) v += Math.hypot(w - profile[i - 1][0], d - profile[i - 1][1]);
    return v;
  });
  for (const [from, to] of smoothRuns(profile))
    batch.sheet(
      [a.slice(from, to + 1), b.slice(from, to + 1)],
      (row, column) => [shift + row * length, across[from + column]],
      color,
      surface,
    );
}

export const circle = (sides: number): Spot[] =>
  Array.from({ length: sides + 1 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / sides;
    return [Math.cos(angle), Math.sin(angle)];
  });
export const round = circle(8),
  fine = circle(20),
  finest = circle(48);
// A square with eased corners.
export const eased = ([1, 0.88, -0.88, -1, -1, -0.88, 0.88, 1, 1] as const).map((x, i): Spot => [
  x,
  [0.88, 1, 1, 0.88, -0.88, -1, -1, -0.88, 0.88][i],
]);

// Turn a section about an axis. Each profile point is a height and a radius.
export function lathe(
  batch: Batch,
  section: Spot[],
  profile: Profile,
  place: (x: number, y: number, height: number) => Vector,
  { color, surface }: Paint,
) {
  for (const [from, to] of smoothRuns(profile))
    batch.sheet(
      profile
        .slice(from, to + 1)
        .map(([height, radius]) => section.map(([x, y]) => place(x * radius, y * radius, height))),
      (row, column) => [profile[from + row][0], column * profile[from + row][1] * 0.7],
      color,
      surface,
    );
}

// One face of a wall: along it, up, and out into the room.
export type Face = (along: number, up: number, out: number) => Vector;

// A horizontal molding with mitered returns at both ends.
export function ledge(
  batch: Batch,
  face: Face,
  profile: Profile,
  left: number,
  right: number,
  y: number,
  base: number,
  paint: Paint,
) {
  const over = (d: number) => Math.max(0, d - base);
  const from: Place = (w, d) => face(left - over(d), y + w, d),
    to: Place = (w, d) => face(right + over(d), y + w, d);
  sweep(batch, profile, from, to, paint);
  sweep(batch, profile, (w, d) => face(left - over(d), y + w, 0), from, paint);
  sweep(batch, profile, to, (w, d) => face(right + over(d), y + w, 0), paint);
}

// Four mitered pieces around a panel or a sash. The profile runs inward.
export function border(
  batch: Batch,
  face: Face,
  profile: Profile,
  [left, right, low, high]: [number, number, number, number],
  paint: Paint,
) {
  const corners = [
    [left, low, 1, 1],
    [right, low, -1, 1],
    [right, high, -1, -1],
    [left, high, 1, -1],
  ].map(
    ([u, y, du, dy]): Place =>
      (w, d) =>
        face(u + du * w, y + dy * w, d),
  );
  corners.forEach((corner, i) => sweep(batch, profile, corner, corners[(i + 1) % 4], paint));
}

// Casing beside an opening, from its edge outward. Wide ones are fluted.
export function casing(width: number): Profile {
  const flutes = width < 0.09 ? 0 : 3,
    pitch = (width - 0.04) / 3;
  const grooves = Array.from({ length: flutes }, (_, i): [number, number][] => {
    const c = 0.014 + pitch * (i + 0.5);
    return [
      [c - 0.009, 0.02],
      [c - 0.004, 0.014],
      [c + 0.004, 0.014],
      [c + 0.009, 0.02],
    ];
  }).flat();
  return [
    [0, 0],
    [0, 0.015],
    [0.005, 0.02],
    ...grooves,
    [width - 0.02, 0.02],
    [width - 0.016, 0.028],
    [width - 0.005, 0.028],
    [width, 0.022],
    [width, 0],
  ];
}
// Renovations use flat boards with eased edges.
export const flatBoard = (width: number): Profile => [
  [0, 0],
  [0, 0.018],
  [0.004, 0.022],
  [width - 0.004, 0.022],
  [width, 0.018],
  [width, 0],
];
// A bead, a flat frieze and a crown that projects over it.
export const entablature = (frieze: number): Profile => [
  [0, 0],
  [0, 0.022],
  [0.004, 0.031],
  [0.012, 0.031],
  [0.016, 0.022],
  [frieze, 0.022],
  [frieze + 0.004, 0.031],
  [frieze + 0.014, 0.034],
  [frieze + 0.026, 0.044],
  [frieze + 0.036, 0.06],
  [frieze + 0.04, 0.068],
  [frieze + 0.054, 0.068],
  [frieze + 0.058, 0.063],
  [frieze + 0.058, 0],
];
export const stool: Profile = [
  [-0.032, 0],
  [-0.032, 0.05],
  [-0.027, 0.06],
  [-0.016, 0.065],
  [-0.005, 0.06],
  [0, 0.05],
  // Lap over the sill in the reveal.
  [0, -0.03],
];
export const apron: Profile = [
  [-0.125, 0],
  [-0.125, 0.012],
  [-0.118, 0.018],
  [-0.058, 0.018],
  [-0.05, 0.026],
  [-0.04, 0.03],
  [-0.032, 0.03],
];
const boardCap: Profile = [
  [0.152, 0.018],
  [0.156, 0.024],
  [0.165, 0.024],
  [0.172, 0.016],
  [0.184, 0.012],
  [0.196, 0.011],
  [0.2, 0.006],
  [0.2, 0],
];
export const baseboard: Profile = [
  [0, 0.035],
  [0.01, 0.033],
  [0.018, 0.026],
  [0.021, 0.018],
  ...boardCap,
];
// The same board dropped past the edge of a floor.
export const deepBoard = (drop: number): Profile => [[-drop, 0], [-drop, 0.018], ...boardCap];
export const pictureMold: Profile = [
  [-0.06, 0],
  [-0.06, 0.01],
  [-0.052, 0.016],
  [-0.038, 0.018],
  [-0.022, 0.028],
  [-0.012, 0.042],
  [-0.006, 0.045],
  [0, 0.045],
];
export const sash: Profile = [
  [0, 0],
  [0, 0.03],
  [0.03, 0.03],
  [0.037, 0.026],
  [0.043, 0.014],
  [0.043, 0],
];
export const panelMold: Profile = [
  [0, 0],
  [0.004, 0.009],
  [0.012, 0.01],
  [0.022, 0.003],
  [0.034, 0.001],
  [0.05, 0.007],
  [0.054, 0.007],
];
// A stepped rose, a waisted neck and a flattened ball.
export const knob: Profile = [
  [0, 0.032],
  [0.003, 0.032],
  [0.0055, 0.03],
  [0.007, 0.025],
  [0.009, 0.014],
  [0.012, 0.0115],
  [0.026, 0.0105],
  [0.03, 0.0135],
  [0.034, 0.021],
  [0.04, 0.0265],
  [0.047, 0.0285],
  [0.054, 0.027],
  [0.06, 0.0215],
  [0.0635, 0.0135],
  [0.065, 0],
];
export const handrail: Profile = [
  [-0.02, 0],
  [-0.027, 0.01],
  [-0.024, 0.024],
  [-0.032, 0.036],
  [-0.032, 0.05],
  [-0.023, 0.062],
  [-0.008, 0.068],
  [0.008, 0.068],
  [0.023, 0.062],
  [0.032, 0.05],
  [0.032, 0.036],
  [0.024, 0.024],
  [0.027, 0.01],
  [0.02, 0],
  [-0.02, 0],
];
// Riser and tread in one piece, measured back and up from the front edge.
export const step = (rise: number, depth: number, lift = 0): Profile => [
  [-lift, -rise],
  [-lift, -0.034 - lift],
  [-0.022, -0.034 - lift],
  [-0.032 - lift * 0.7, -0.027 - lift * 0.5],
  [-0.036 - lift, -0.016],
  [-0.032 - lift * 0.7, -0.005 + lift * 0.5],
  [-0.022, lift],
  [depth, lift],
];
export const baluster = (height: number): Profile => [
  [0, 0.017],
  [0.1, 0.017],
  [0.112, 0.01],
  [0.125, 0.018],
  [0.138, 0.011],
  [0.17, 0.012],
  [0.32, 0.019],
  [height - 0.24, 0.011],
  [height - 0.225, 0.017],
  [height - 0.21, 0.011],
  [height - 0.2, 0.016],
  [height, 0.016],
];
export const newel = (height: number): Profile => [
  [0, 0.047],
  [height - 0.2, 0.047],
  [height - 0.192, 0.055],
  [height - 0.176, 0.055],
  [height - 0.168, 0.047],
  [height - 0.07, 0.047],
  [height - 0.058, 0.06],
  [height - 0.036, 0.06],
  [height - 0.026, 0.05],
  [height - 0.008, 0.02],
  [height, 0],
];

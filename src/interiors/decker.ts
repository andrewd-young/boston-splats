import {
  inset,
  partitionThickness,
  shellThickness,
  type Level,
  type Partition,
  type Plan,
  type Room,
  type Shell,
  type Spot,
} from "./plan.ts";

const doorWidth = 0.92;
const across = (t: number, left: number, right: number, ...doors: number[]): Partition => ({
  a: [left, t],
  b: [right, t],
  doors: doors.map((s) => ({ at: s - left, width: doorWidth })),
});
const along = (s: number, front: number, back: number, ...doors: number[]): Partition => ({
  a: [s, front],
  b: [s, back],
  doors: doors.map((t) => ({ at: t - front, width: doorWidth })),
});

// One flat per floor around a central hall. The common stair stays on the entry
// side, and the kitchen takes whichever rear corner opens onto the porch.
export function deckerPlan(shell: Shell): Plan | undefined {
  const { width, depth, bay, floors, rear } = shell;
  // Smaller houses need a different arrangement, so they stay closed for now.
  if (width < 7.8 || width > 9.6 || depth < 15.6 || depth > 19 || bay.length !== 4) return;
  const outline: Spot[] = [[0, 0], ...bay, [width, 0], [width, depth], [0, depth]];
  const envelope = inset(outline, shellThickness);
  const near = shellThickness,
    far = width - shellThickness,
    back = depth - shellThickness;
  // The front rooms start at the bay's edge, so no wall crosses its glass.
  // The hall runs beside them, and the common stair fills the rest.
  const rooms = bay[0][0] - partitionThickness / 2,
    hall = rooms - 1.3;
  if (hall < 2.45 || far - rooms < 3) return;

  // Partitions meet the outer wall between windows, never across the glass.
  const sides = [0, width].map((s) =>
    shell.openings.flatMap((o) => {
      const [a, b] = [shell.local(...o.a), shell.local(...o.b)];
      if (Math.abs(a[0] - s) > 0.3 || Math.abs(b[0] - s) > 0.3) return [];
      return [[Math.min(a[1], b[1]) - 0.12, Math.max(a[1], b[1]) + 0.12]];
    }),
  );
  function fit(side: 0 | 1, target: number, low: number, high: number) {
    for (let shift = 0; shift < 1.6; shift += 0.05)
      for (const t of [target + shift, target - shift])
        if (t >= low && t <= high && !sides[side].some(([a, b]) => t > a && t < b)) return t;
  }
  const scale = depth / 17.35;
  const lobby = fit(0, 2.4, 1.4, 2.75);
  const landing = fit(0, 3.4, 3.2, 4.1);
  if (!lobby || !landing || landing - lobby < 0.75) return;
  const tread = 0.26,
    steps = 2 * Math.ceil(shell.storey / 0.19 / 2),
    start = landing + 1.25;
  const turn = start + (steps / 2 - 1) * tread;
  const wellBack = fit(0, turn + 1.2, turn + 1.1, turn + 2);
  if (!wellBack) return;
  const bath = fit(0, wellBack + 1.8, wellBack + 1.55, wellBack + 2.7);
  const middle = bath && fit(0, bath + 3.75 * scale, bath + 2.7, back - 2.9);
  const parlor = fit(1, 4.6 * scale, landing + 1.12, 5.4);
  const study = parlor && fit(1, parlor + 3.3 * scale, parlor + 2.7, parlor + 4.4);
  const dining = study && fit(1, study + 3.2 * scale, study + 2.9, study + 4.4);
  if (!bath || !middle || !parlor || !study || !dining || back - dining < 3.2) return;
  const hallEnd = Math.min(back - 1.6, middle + 1.2);
  const well = {
    left: near,
    right: hall - partitionThickness / 2,
    front: start,
    back: wellBack - partitionThickness / 2,
  };
  const spine = (well.left + well.right) / 2;
  const porchSide = rear && rear.door < hall ? "entry" : "bay";

  const levels = Array.from({ length: floors }, (_, floor): Level => {
    const room = (
      kind: Room["kind"],
      left: number,
      right: number,
      front: number,
      back: number,
    ): Room => ({ kind, left, right, front, back });
    const list: Room[] = [
      room("stair", near, hall, floor ? landing : lobby, start),
      room("bath", near, hall, wellBack, bath),
      room("bedroom", near, hall, bath, middle),
      room(porchSide === "entry" ? "kitchen" : "bedroom", near, hall, middle, back),
      room("living", rooms, far, near, parlor),
      room("bedroom", rooms, far, parlor, study),
      room("dining", rooms, far, study, dining),
      room(porchSide === "bay" ? "kitchen" : "bedroom", rooms, far, dining, back),
      room("hall", hall, rooms, floor ? landing : near, hallEnd),
      room("storage", hall, rooms, hallEnd, back),
    ];
    const door = (landing + start) / 2;
    const partitions = [
      along(
        hall,
        floor ? landing : near,
        back,
        door,
        (wellBack + bath) / 2,
        bath + 0.75,
        middle + 0.6,
      ),
      along(
        rooms,
        near,
        back,
        parlor - 0.56,
        parlor + 0.65,
        study + 0.7,
        dining + 0.7,
        Math.max(hallEnd + 0.7, dining + 1.8),
      ),
      across(wellBack, near, hall),
      across(bath, near, hall),
      across(middle, near, hall),
      across(parlor, rooms, far, (rooms + far) / 2),
      across(study, rooms, far),
      across(dining, rooms, far, rooms + 2.1),
      across(hallEnd, hall, rooms),
    ];
    if (floor) {
      // The front bedroom takes the space used by the lobby below.
      list.push(room("bedroom", near, rooms, near, landing));
      partitions.push(across(landing, near, rooms, (hall + rooms) / 2));
    } else {
      list.push(room("vestibule", near, hall, near, lobby));
      partitions.push(across(lobby, near, hall, Math.min(shell.entry, hall - 0.7)));
    }
    // An attached side has no windows. Nobody sleeps in a room without one.
    for (const r of list) {
      if (r.kind !== "bedroom") continue;
      const lit = shell.openings.some((o) => {
        const [p, q] = [shell.local(...o.a), shell.local(...o.b)];
        const s = (p[0] + q[0]) / 2,
          t = (p[1] + q[1]) / 2;
        return s > r.left - 0.3 && s < r.right + 0.3 && t > r.front - 0.3 && t < r.back + 0.3;
      });
      if (!lit) r.kind = "den";
    }
    return { rooms: list, partitions };
  });
  return {
    shell,
    envelope,
    levels,
    stair: {
      well,
      gap: [spine - 0.06, spine + 0.06],
      turn,
      steps,
      tread,
      rise: shell.storey / steps,
    },
  };
}

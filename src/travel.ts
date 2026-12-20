import views from "../data/views.json" with { type: "json" };
export type Stop = [name: string, x: number, z: number, yaw: number, pitch: number];
export const backBay: Stop[] = views.stops.map(({ name, x, z, yaw, pitch }) => [
  name,
  x,
  z,
  yaw,
  pitch,
]);
export const copley: Stop[] = [
  ["Square", 0, -19, 0, 0.175],
  ["Boylston", -66, -40, -0.19, 0.1],
  ["Fountain", -31, 45, -0.54, -0.08],
];

// A new choice during dispersal replaces the destination. During assembly
// it reverses the same curve from the current coverage without a flash.
export function travel(arrive: (stop: Stop) => void) {
  const duration = 1450;
  let middle = -Infinity;
  let target: Stop | undefined;
  return {
    start(now: number, stop?: Stop) {
      if (middle <= now) middle = now + Math.min(duration, now - middle);
      target = stop;
    },
    frame(now: number) {
      if (target && now >= middle) {
        arrive(target);
        target = undefined;
        // Even a stalled frame or a background tab gets one dark frame.
        middle = now;
      }
      return Math.min(1, Math.abs(now - middle) / duration);
    },
  };
}

export type Stop = [name: string, x: number, z: number, yaw: number, pitch: number];
export const backBay: Stop[] = [
  ["Copley Square", 0, -9.5, 0, 0.175],
  ["Prudential skyline", -34, -402, 0.53, 0.33],
  ["Newbury Street", -81.7, -48, 0.09, 0.055],
  ["Commonwealth Mall", -139, 41, Math.PI, 0.045],
  ["Marlborough Street", -198.3, -328, -0.34, 0.07],
  ["Dartmouth footbridge", -277.67, -14, 0, 0.12],
  ["Charles River", -349, -88, -1.98, -0.045],
  ["Harvard Bridge", -378, -472, 1.53, 0.08],
  ["Esplanade lagoon", -327.32, 185.27, -2.95, -0.04],
];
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

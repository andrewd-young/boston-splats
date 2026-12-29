import * as T from "three";
import { channels, daylightChannels, terms, type LightField } from "../interiors/light.ts";
import type { Shell } from "../interiors/plan.ts";
import type { Daylight } from "./daylight.ts";

// Eyes adapt as they move from a window to an inner hall. The display meter
// covers a narrow range, so take the square root of the daylight here: a tenth of the open
// sky reads almost like daylight, and a hundredth stays legible.
const adaptation = 4.2;
const plaster = new T.Color(1.06, 1, 0.9);
const lampColor = new T.Color(1, 0.7, 0.42);
// The display brightens the night, so lamps need less power then.
const lampPower = { day: 4.6, night: 2.5 };
// By day a window looks several times brighter indoors than the same sky does
// outside. At night it stays as dark as the glass.
const windowGlare = { day: 5, night: 0.6 },
  // Radius of the lamp bowls, whose light spreads over their visible face.
  bowlRadius = 0.14;
// Share of the direct sun on a wall that comes through its windows and bounces.
const sunBounce = 0.3;
// Cells mixed between two pauses, well under a millisecond.
const slice = 2048;
// Meters per entry of the cell lookup. The shader repeats both numbers.
const lookupStep = 0.02,
  nominalCells = 4;

// Mix the solved sources for the current sky. One half-float volume stacks two
// layers: mean irradiance, then its direction in world axes. Another layer maps
// distances in the house to the uneven cells that follow its walls. The last
// one lists the cell edges, then the windows and lamps that reflections find.
export function roomLight(
  { size, edges, closed, direct, bounced, sides, windows, zones, marks }: LightField,
  { point, datum }: Shell,
  light: Pick<Daylight, "uniforms" | "ambient" | "beam" | "dir">,
) {
  const [ns, nt, ny] = size,
    count = ns * nt * ny,
    width = channels * terms;
  const data = new Uint16Array((count + ns * nt) * 2 * 4);
  const texture = new T.Data3DTexture(data, ns, nt, ny * 2 + 2);
  texture.type = T.HalfFloatType;
  texture.format = T.RGBAFormat;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  const [ox, oz] = point([0, 0]),
    [sx, sz] = point([1, 0]),
    [tx, tz] = point([0, 1]);
  const across = new T.Vector3(sx - ox, 0, oz - sz),
    back = new T.Vector3(tx - ox, 0, oz - tz);
  const corner = new T.Vector3(ox, datum, -oz);
  // World position to meters from the first cell boundary, with height in cells.
  const row = edges[2][1] - edges[2][0];
  const place = new T.Matrix4().set(
    across.x,
    0,
    across.z,
    -corner.dot(across) - edges[0][0],
    back.x,
    0,
    back.z,
    -corner.dot(back) - edges[1][0],
    0,
    1 / row,
    0,
    -datum / row,
    0,
    0,
    0,
    1,
  );
  const uniforms = {
    indoorLight: { value: texture },
    indoorPlace: { value: place },
    indoorSize: { value: new T.Vector3(ns, nt, ny) },
    indoorWindows: { value: windows.length },
  };
  const half = T.DataUtils.toHalfFloat;
  // Each entry holds the cell position at its middle and the cells per meter
  // there. Half floats lose precision far from zero, so the position is stored
  // relative to an even grid of nominal cells.
  for (const axis of [0, 1]) {
    const e = edges[axis],
      extent = e.at(-1)! - e[0];
    for (let n = 0, i = 0; n * lookupStep < extent; n++) {
      const at = e[0] + (n + 0.5) * lookupStep;
      while (i < e.length - 2 && e[i + 1] < at) i++;
      const width = e[i + 1] - e[i],
        o = (count * 2 + n) * 4 + axis * 2;
      data[o] = half(i - n * lookupStep * nominalCells + (at - e[i]) / width);
      data[o + 1] = half(1 / width);
    }
  }
  // Edges first, then four entries for each window and zone. A window has its
  // corners, its height and its color. A zone has its lamp, the color of that
  // lamp, then its first cell and last cell.
  const list = (count * 2 + ns * nt) * 4,
    sources = list + (ns + nt) * 4;
  const [left, front] = [edges[0][0], edges[1][0]];
  for (const axis of [0, 1])
    edges[axis].forEach((e, i) => (data[list + i * 4 + axis] = half(e - edges[axis][0])));
  const write = (n: number, values: number[]) =>
    values.forEach((v, i) => (data[sources + n * 4 + i] = half(v)));
  windows.forEach(({ a, b, low, high }, i) => {
    write(i * 4, [a[0] - left, a[1] - front, b[0] - left, b[1] - front]);
    write(i * 4 + 1, [low / row, high / row]);
  });
  zones.forEach(({ lamp, first, last }, i) => {
    const n = (windows.length + i) * 4;
    if (lamp) write(n, [lamp.spot[0] - left, lamp.spot[1] - front, lamp.y / row, bowlRadius]);
    write(n + 2, first);
    write(n + 3, last);
  });
  const sky = new T.Color(),
    beam = new T.Color(),
    outward = new T.Vector3();
  // A caller can spread this over several frames. Nothing shows until it is done.
  function* mix() {
    const { night, sunlight } = light.uniforms;
    // Irradiance of an open horizontal surface, as a radiance per unit source.
    sky.copy(light.ambient.color).multiplyScalar(light.ambient.intensity / Math.PI);
    const first: T.Color[] = [],
      later: T.Color[] = [];
    for (const { out, sky: open } of sides) {
      outward.copy(across).multiplyScalar(out[0]).addScaledVector(back, out[1]);
      const facing = Math.max(0, outward.dot(light.dir));
      // Direct sun comes from the shadow map. Its bounce inside starts here.
      beam
        .copy(sunlight.value)
        .multiplyScalar((light.beam.intensity * facing * open * sunBounce) / (Math.PI / 2));
      first.push(sky.clone());
      later.push(sky.clone().add(beam).multiply(plaster));
    }
    const { day, night: dark } = lampPower;
    const lamps = [dark * night.value, T.MathUtils.lerp(day, dark, night.value)].map((power) =>
      lampColor.clone().multiplyScalar(power),
    );
    const reference = 4 * Math.PI * Math.max(1e-6, sky.g);
    // Flat numbers keep this loop to a few milliseconds.
    const tints = new Float64Array(channels * 6);
    for (let h = 0; h < channels; h++) {
      (h < daylightChannels ? first[h] : lamps[h - daylightChannels]).toArray(tints, h * 6);
      (h < daylightChannels ? later[h] : lamps[h - daylightChannels]).toArray(tints, h * 6 + 3);
    }
    for (let i = 0; i < count; i++) {
      if (i % slice === slice - 1) yield;
      const start = i * width;
      let r = 0,
        g = 0,
        b = 0,
        ds = 0,
        dt = 0,
        dy = 0;
      for (let h = 0; h < channels; h++) {
        // Scale the daylight before the lamps join it.
        if (h === daylightChannels && g) {
          const eye = adaptation * Math.sqrt(reference / g);
          r *= eye;
          g *= eye;
          b *= eye;
          ds *= eye;
          dt *= eye;
          dy *= eye;
        }
        const o = start + h * terms,
          k = h * 6;
        const near = direct[o],
          far = bounced[o];
        if (!near && !far) continue;
        r += near * tints[k] + far * tints[k + 3];
        g += near * tints[k + 1] + far * tints[k + 4];
        b += near * tints[k + 2] + far * tints[k + 5];
        ds -= direct[o + 1] * tints[k + 1] + bounced[o + 1] * tints[k + 4];
        dt -= direct[o + 2] * tints[k + 1] + bounced[o + 2] * tints[k + 4];
        dy -= direct[o + 3] * tints[k + 1] + bounced[o + 3] * tints[k + 4];
      }
      if (!g) continue;
      const p = i * 4,
        q = (count + i) * 4,
        k = 2 / g;
      data[p] = half(r / 4);
      data[p + 1] = half(g / 4);
      data[p + 2] = half(b / 4);
      data[p + 3] = half(closed[i]);
      data[q] = half((ds * across.x + dt * back.x) * k);
      data[q + 1] = half(dy * k);
      data[q + 2] = half((ds * across.z + dt * back.z) * k);
    }
    spread();
    for (let i = 0; i < count; i++) data[(count + i) * 4 + 3] = half(marks[i]);
    const glare = Math.PI * T.MathUtils.lerp(windowGlare.day, windowGlare.night, night.value);
    windows.forEach(({ side }, i) => {
      const { r, g, b } = first[side];
      write(
        i * 4 + 2,
        [r, g, b].map((v) => v * glare),
      );
    });
    zones.forEach(({ lamp }, i) => {
      if (!lamp) return;
      const { r, g, b } = lamps[+lamp.daytime];
      write(
        (windows.length + i) * 4 + 1,
        [r, g, b].map((v) => v / bowlRadius ** 2),
      );
    });
    texture.needsUpdate = true;
  }
  // Extend the outermost rooms by one cell so filtering near an outer wall
  // never reads the empty border.
  const border: [number, number][] = [];
  const middle = Math.floor(ny / 2) * ns * nt;
  const filled = (c: number) => {
    for (let h = 0; h < width; h += terms)
      if (direct[middle * width + c * width + h] || bounced[middle * width + c * width + h])
        return true;
    return false;
  };
  for (let c = 0; c < ns * nt; c++) {
    if (filled(c)) continue;
    const i = c % ns,
      j = Math.floor(c / ns);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const I = i + di,
        J = j + dj;
      if (I < 0 || I >= ns || J < 0 || J >= nt || !filled(I + J * ns)) continue;
      border.push([c, I + J * ns]);
      break;
    }
  }
  function spread() {
    for (let k = 0; k < ny * 2; k++) {
      const layer = k * ns * nt;
      for (const [to, from] of border)
        data.copyWithin((layer + to) * 4, (layer + from) * 4, (layer + from) * 4 + 4);
    }
  }
  return { uniforms, mix, dispose: () => texture.dispose() };
}

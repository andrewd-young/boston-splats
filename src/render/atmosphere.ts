// Sea-level extinction per kilometre, with separate molecular and aerosol
// scale heights. Integrate along curved paths so grazing rays stay finite.
export type RGB = [number, number, number];
const molecular: RGB = [0.0058, 0.0135, 0.0331];
const aerosol = 0.008;
const radius = 6371;
const altitude = (h: number, up: number, d: number) =>
  h + d * up + (d * d * (1 - up * up)) / (2 * radius);
const angles = 128,
  levels = 48;
const optical = new Float32Array(angles * levels * 2);
for (let j = 0; j < levels; j++) {
  const h = 60 * (j / (levels - 1)) ** 2;
  for (let i = 0; i < angles; i++) {
    const up = (i / (angles - 1)) ** 2,
      index = 2 * (j * angles + i);
    for (let k = 0; k < 48; k++) {
      const d = 960 * ((k + 0.5) / 48) ** 2;
      const step = (960 * (2 * k + 1)) / (48 * 48);
      const y = altitude(h, up, d);
      optical[index] += step * Math.exp(-y / 8);
      optical[index + 1] += step * Math.exp(-y / 1.2);
    }
  }
}
function column(h: number, up: number, offset: number) {
  const u = Math.sqrt(Math.max(0, up)) * (angles - 1),
    v = Math.sqrt(Math.min(h / 60, 1)) * (levels - 1);
  const x = Math.min(angles - 2, Math.floor(u)),
    y = Math.min(levels - 2, Math.floor(v));
  const p = (y * angles + x) * 2 + offset;
  const row = (i: number) => optical[i] + (u - x) * (optical[i + 2] - optical[i]);
  return row(p) * (1 - (v - y)) + row(p + 2 * angles) * (v - y);
}
export function transmission(h: number, up: number, c: number) {
  return Math.exp(-molecular[c] * column(h, up, 0) - aerosol * column(h, up, 1));
}

// Tabulate single scattering by elevation. Phase functions are applied
// later so the narrow aerosol peak can follow the sun at full resolution.
export const skyRows = 96;
export function scatter(up: number, sun: number, c: number) {
  const length = column(0, up, 0);
  let ray = 0,
    mie = 0,
    through = 1;
  for (let i = 0; i < 20; i++) {
    const d = length * 5 * ((i + 0.5) / 20) ** 2;
    const step = (length * 5 * (2 * i + 1)) / 400;
    const h = altitude(0, up, d);
    const r = molecular[c] * Math.exp(-h / 8),
      m = aerosol * Math.exp(-h / 1.2);
    const t = Math.exp(-step * (r + m));
    const light = (through * (1 - t) * transmission(h, sun, c)) / (r + m);
    ray += r * light;
    mie += m * light;
    through *= t;
  }
  return [ray, mie];
}

import type { Neighborhood } from "../generation/neighborhood.ts";

// Normalized canvas coordinates keep clicks independent of backing resolution.
export function viewport([north, west, south, east]: Neighborhood["bounds"]) {
  const width = east - west,
    height = south - north;
  let left = 0,
    top = 0,
    zoom = 1;
  const clamp = (v: number) => Math.max(-0.15 / zoom, Math.min(1 - 0.85 / zoom, v));
  return {
    get zoom() {
      return zoom;
    },
    point(u: number, v: number) {
      return { x: north + height * (top + v / zoom), z: west + width * (left + u / zoom) };
    },
    pan(du: number, dv: number) {
      left = clamp(left - du / zoom);
      top = clamp(top - dv / zoom);
    },
    scale(factor: number, u = 0.5, v = 0.5) {
      const prev = zoom;
      zoom = Math.min(10, Math.max(1, zoom * factor));
      left = clamp(left + u * (1 / prev - 1 / zoom));
      top = clamp(top + v * (1 / prev - 1 / zoom));
    },
    reset() {
      left = top = 0;
      zoom = 1;
    },
  };
}

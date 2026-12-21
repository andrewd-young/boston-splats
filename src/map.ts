import { bounds, type District } from "./district.ts";
import type { Point } from "./geography.ts";

const [north, west, south, east] = bounds;
const width = east - west,
  height = south - north;
// The district's long avenues run horizontally, with the Charles above them.
const labels: [string, number, number][] = [
  ["Charles River", -943, -215],
  ["Esplanade", -651, 94],
  ["Beacon St", -488, -599],
  ["Marlborough St", -395, 75],
  ["Commonwealth Ave", -278, -420],
  ["Newbury St", -161, -650],
  ["Boylston St", -66, -329],
  ["Copley Square", 0, 55],
  ["Prudential", 216, -460],
];
export function streetMap(
  map: District,
  position: () => { x: number; z: number; yaw: number },
  jump: (x: number, z: number, y: number) => void,
) {
  const dialog = document.querySelector("dialog")!,
    canvas = dialog.querySelector("canvas")!,
    ctx = canvas.getContext("2d")!;
  const hint = dialog.querySelector("span")!;
  function draw() {
    const scale = canvas.clientWidth / width;
    canvas.width = Math.round(width * scale * devicePixelRatio);
    canvas.height = Math.round(height * scale * devicePixelRatio);
    const ratio = canvas.width / width;
    ctx.setTransform(ratio, 0, 0, ratio, -west * ratio, -north * ratio);
    ctx.fillStyle = "#e3e3d9";
    ctx.fillRect(west, north, width, height);
    function polygon(rings: Point[][], color: string) {
      ctx.beginPath();
      for (const ring of rings) {
        ring.forEach(([x, z], i) => (i ? ctx.lineTo(z, x) : ctx.moveTo(z, x)));
        ctx.closePath();
      }
      ctx.fillStyle = color;
      ctx.fill("evenodd");
    }
    for (const p of map.roads) polygon(p, "#ffffff");
    for (const p of map.grass) polygon(p, "#adc7a2");
    for (const p of map.water) polygon(p, "#a4cddb");
    for (const { ring } of map.roofs) polygon([ring], "#adb2ae");
    for (const { a, b, width } of map.spans) {
      ctx.beginPath();
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
      ctx.lineWidth = Math.max(5, width * 2);
      ctx.strokeStyle = "#fafaf8";
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const [name, x, z] of labels) {
      const river = name === "Charles River";
      ctx.font = river ? "italic 54px Georgia" : "500 " + Math.min(43, 12 / scale) + "px system-ui";
      ctx.fillStyle = river ? "#27576a" : "#263838";
      ctx.strokeStyle = river ? "#a4cddb" : "#f6f7efed";
      ctx.lineWidth = river ? 2 : 9;
      ctx.strokeText(name, z, x);
      ctx.fillText(name, z, x);
    }
    const { x, z, yaw } = position();
    ctx.translate(z, x);
    ctx.rotate(yaw);
    ctx.scale(1 / scale, 1 / scale);
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "white";
    ctx.stroke();
    ctx.fillStyle = "#d43723";
    ctx.fill();
  }
  dialog.querySelector("button")!.onclick = () => dialog.close();
  window.addEventListener("resize", () => {
    if (dialog.open) draw();
  });
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = north + ((e.clientY - rect.top) / rect.height) * height,
      z = west + ((e.clientX - rect.left) / rect.width) * width;
    // Allow small misses on narrow streets, without crossing the river.
    for (let r = 0; r <= 18; r += 2)
      for (let j = 0; j < (r ? 16 : 1); j++) {
        const a = (j * Math.PI) / 8,
          u = x + r * Math.sin(a),
          v = z + r * Math.cos(a);
        const y = map.floor(u, v);
        if (
          y !== undefined &&
          map.floor(u + 1, v, y) !== undefined &&
          map.floor(u - 1, v, y) !== undefined &&
          map.floor(u, v + 1, y) !== undefined &&
          map.floor(u, v - 1, y) !== undefined
        ) {
          jump(u, v, y);
          dialog.close();
          return;
        }
      }
    hint.textContent = "Choose a street, path or bridge";
  };
  return {
    get open() {
      return dialog.open;
    },
    toggle() {
      if (dialog.open) dialog.close();
      else {
        hint.textContent = "Click to move";
        dialog.showModal();
        draw();
      }
    },
  };
}

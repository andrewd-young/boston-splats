import { viewport } from "./viewport.ts";
import type { District } from "../generation/district.ts";
import type { Point } from "../generation/geography.ts";

export function streetMap(
  map: District,
  position: () => { x: number; z: number; yaw: number },
  jump: (x: number, z: number, y: number) => void,
) {
  const {
    bounds: [north, west, south, east],
    labels,
    name,
  } = map.profile;
  const width = east - west,
    height = south - north;
  const dialog = document.querySelector("dialog")!,
    canvas = dialog.querySelector("canvas")!,
    ctx = canvas.getContext("2d")!;
  dialog.setAttribute("aria-label", name + " map");
  dialog.querySelector("strong")!.textContent = name;
  const hint = dialog.querySelector("span")!;
  const view = viewport(map.profile.bounds);
  let pending = 0;
  function redraw() {
    if (!pending)
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (dialog.open) draw();
      });
  }
  function draw() {
    const scale = (canvas.clientWidth / width) * view.zoom;
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round((height * canvas.width) / width);
    const ratio = (canvas.width / width) * view.zoom;
    const origin = view.point(0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, -origin.z * ratio, -origin.x * ratio);
    ctx.fillStyle = "#cdd2ca";
    ctx.fillRect(origin.z, origin.x, width / view.zoom, height / view.zoom);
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
    for (const lot of map.roofs) polygon([lot.ring], map.replaced(lot) ? "#a57c61" : "#adb2ae");
    for (const { a, b, width } of map.spans) {
      ctx.beginPath();
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
      ctx.lineWidth = Math.max(5, width * 2);
      ctx.strokeStyle = "#fafaf8";
      ctx.stroke();
    }
    for (const { transit } of map.landmarks) {
      if (!transit) continue;
      const { a, b, stop } = transit;
      ctx.beginPath();
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
      ctx.strokeStyle = "#16714b";
      ctx.lineWidth = 2 / scale;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(stop[1], stop[0], 4 / scale, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const [name, x, z, kind] of labels) {
      const river = kind === "water";
      ctx.font = river
        ? "italic " + Math.min(54, 17 / scale) + "px Georgia"
        : "500 " + Math.min(43, 12 / scale) + "px system-ui";
      ctx.fillStyle = river ? "#27576a" : "#263838";
      ctx.strokeStyle = river ? "#a4cddb" : "#f6f7efed";
      ctx.lineWidth = (river ? 1 : 3) / scale;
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
  let drag: { id: number; u: number; v: number; moved: boolean } | undefined;
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, u: e.clientX, v: e.clientY, moved: false };
  };
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const du = e.clientX - drag.u,
      dv = e.clientY - drag.v;
    if (!drag.moved && Math.hypot(du, dv) < 4) return;
    view.pan(du / canvas.clientWidth, dv / canvas.clientHeight);
    drag = { id: drag.id, u: e.clientX, v: e.clientY, moved: true };
    redraw();
  }
  canvas.onpointermove = move;
  canvas.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) drag = undefined;
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    view.scale(
      Math.exp(
        -Math.sign(e.deltaY) * Math.min(0.35, Math.abs(e.deltaY) * (e.deltaMode ? 0.1 : 0.003)),
      ),
      (e.clientX - r.left) / r.width,
      (e.clientY - r.top) / r.height,
    );
    redraw();
  };
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "0") view.reset();
    else if (["+", "=", "-"].includes(e.key)) view.scale(e.key === "-" ? 0.75 : 4 / 3);
    else return;
    e.preventDefault();
    redraw();
  });
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    move(e);
    const moved = drag.moved;
    drag = undefined;
    if (moved) return;
    const rect = canvas.getBoundingClientRect();
    const { x, z } = view.point(
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
    );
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
        hint.textContent = "Drag to pan · Scroll to zoom · Click to move · 0 to fit";
        drag = undefined;
        view.reset();
        dialog.showModal();
        draw();
      }
    },
  };
}

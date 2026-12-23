import { hasClearance } from "./motion.ts";
import { bodyRadius } from "../generation/contacts.ts";
import type { TransitRoute } from "../generation/neighborhood.ts";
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
  const closeLabels = [...labels, ...(map.buildingLabels ?? [])];
  const width = east - west,
    height = south - north;
  const dialog = document.querySelector("dialog")!,
    canvas = dialog.querySelector("canvas")!,
    ctx = canvas.getContext("2d")!;
  dialog.setAttribute("aria-label", name + " map");
  dialog.querySelector("strong")!.textContent = name;
  const hint = dialog.querySelector("span")!;
  const toggle = dialog.querySelector<HTMLButtonElement>("#transit")!;
  const surface =
    map.profile.landmarks?.flatMap<TransitRoute>(({ transit, name }) =>
      transit
        ? [
            {
              color: transit.color,
              underground: false,
              points: [transit.a, transit.b],
              stops: [[name, transit.stop]],
            },
          ]
        : [],
    ) ?? [];
  const routes = [...(map.profile.routes ?? []), ...surface];
  toggle.hidden = !routes.length;
  let showTransit = false;
  function instructions() {
    hint.textContent = showTransit
      ? "Solid above ground · Dashed underground"
      : "Drag to pan · Scroll to zoom · Click to move · 0 to fit";
  }
  function toggleTransit() {
    if (toggle.hidden) return;
    endPan();
    showTransit = !showTransit;
    toggle.setAttribute("aria-pressed", String(showTransit));
    instructions();
    redraw();
  }
  toggle.onclick = toggleTransit;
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
    for (const p of map.parking ?? []) polygon(p, "#b9b7ae");
    for (const p of map.roads) polygon(p, "#ffffff");
    for (const p of map.walkways ?? []) polygon(p, "#fff8eb");
    for (const field of map.pitches ?? [])
      polygon(
        [field.ring],
        field.sport === "basketball"
          ? "#64a4bf"
          : field.sport === "baseball"
            ? "#d8ad81"
            : "#94b998",
      );
    for (const p of map.grass) polygon(p, "#adc7a2");
    for (const p of map.water) polygon(p, "#a4cddb");
    for (const place of map.profile.landmarks ?? [])
      if (place.excavation) polygon(place.excavation, "#918d85");
    for (const lot of map.roofs) polygon([lot.ring], map.replaced(lot) ? "#a57c61" : "#adb2ae");
    for (const { a, b, width } of map.spans) {
      ctx.beginPath();
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
      ctx.lineWidth = Math.max(5, width * 2);
      ctx.strokeStyle = "#fafaf8";
      ctx.stroke();
    }
    ctx.lineJoin = "round";
    const lines = showTransit ? routes : surface;
    for (const { points, color, underground } of lines) {
      ctx.beginPath();
      points.forEach(([x, z], i) => (i ? ctx.lineTo(z, x) : ctx.moveTo(z, x)));
      ctx.strokeStyle = "#fffdf3";
      ctx.lineWidth = (showTransit ? 6 : 4) / scale;
      ctx.stroke();
      ctx.setLineDash(underground ? [7 / scale, 4 / scale] : []);
      ctx.strokeStyle = color;
      ctx.lineWidth = (showTransit ? 3.5 : 2) / scale;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const { stops, color } of lines)
      for (const [, [x, z]] of stops) {
        ctx.beginPath();
        ctx.arc(z, x, 4 / scale, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / scale;
        ctx.stroke();
      }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const placed: { x: number; z: number; half: number }[] = [];
    function fits(x: number, z: number, half: number) {
      return !placed.some(
        (p) => Math.abs(x - p.x) * scale < 16 && Math.abs(z - p.z) < half + p.half,
      );
    }
    if (showTransit) {
      ctx.font = "600 " + 12 / scale + "px system-ui";
      ctx.strokeStyle = "#fffef4";
      ctx.lineWidth = 3 / scale;
      for (const { stops, color } of lines)
        for (const [name, [x, z]] of stops) {
          ctx.fillStyle = color;
          const half = ctx.measureText(name).width / 2 + 5 / scale;
          const left = origin.z + half,
            right = origin.z + width / view.zoom - half;
          const labelZ = Math.max(left, Math.min(right, z));
          if (z < origin.z || z > origin.z + width / view.zoom) continue;
          // Label successive stops on opposite sides of a crowded line.
          const labelX = [-16, 16, -34, 34, -52, 52]
            .map((d) => x + d / scale)
            .find(
              (u) =>
                u > origin.x + 7 / scale &&
                u < origin.x + height / view.zoom - 7 / scale &&
                fits(u, labelZ, half),
            );
          if (labelX === undefined) continue;
          placed.push({ x: labelX, z: labelZ, half });
          ctx.strokeText(name, labelZ, labelX);
          ctx.fillText(name, labelZ, labelX);
        }
    } else {
      // Keep the first label at a crowded junction. Zooming separates nearby landmarks.
      for (const [name, x, z, kind] of scale > 0.85 ? closeLabels : labels) {
        const river = kind === "water";
        ctx.font = river
          ? "italic " + Math.min(54, 17 / scale) + "px Georgia"
          : "500 " + Math.min(43, 12 / scale) + "px system-ui";
        const half = ctx.measureText(name).width / 2 + 3 / scale;
        if (!fits(x, z, half)) continue;
        placed.push({ x, z, half });
        ctx.fillStyle = river ? "#27576a" : "#263838";
        ctx.strokeStyle = river ? "#a4cddb" : "#f6f7efed";
        ctx.lineWidth = (river ? 1 : 3) / scale;
        ctx.strokeText(name, z, x);
        ctx.fillText(name, z, x);
      }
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
  function endPan() {
    const id = drag?.id;
    drag = undefined;
    canvas.classList.remove("panning");
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function close() {
    endPan();
    dialog.close();
  }
  dialog.querySelector<HTMLButtonElement>('[aria-label="Close map"]')!.onclick = close;
  dialog.oncancel = endPan;
  dialog.onclose = () => {
    if (!dialog.open) endPan();
  };
  window.addEventListener("blur", endPan);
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
    if (!drag.moved) canvas.classList.add("panning");
    view.pan(du / canvas.clientWidth, dv / canvas.clientHeight);
    drag = { id: drag.id, u: e.clientX, v: e.clientY, moved: true };
    redraw();
  }
  canvas.onpointermove = move;
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) endPan();
  };
  canvas.onwheel = (e) => {
    if (drag) return;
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
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.code === "KeyT" && !e.repeat) toggleTransit();
    else if (e.key === "0") view.reset();
    else if (["+", "=", "-"].includes(e.key)) view.scale(e.key === "-" ? 0.75 : 4 / 3);
    else return;
    e.preventDefault();
    redraw();
  });
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    move(e);
    const moved = drag.moved;
    endPan();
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
        const y = map.walkFloor(u, v, undefined, bodyRadius);
        if (
          y !== undefined &&
          hasClearance(map, u, v, y) &&
          map.walkFloor(u + 1, v, y) !== undefined &&
          map.walkFloor(u - 1, v, y) !== undefined &&
          map.walkFloor(u, v + 1, y) !== undefined &&
          map.walkFloor(u, v - 1, y) !== undefined
        ) {
          jump(u, v, y);
          close();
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
      if (dialog.open) close();
      else {
        instructions();
        endPan();
        view.reset();
        dialog.showModal();
        draw();
      }
    },
  };
}

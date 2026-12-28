import { destinations } from "./search.ts";
import { hasClearance } from "./motion.ts";
import { bodyRadius } from "../generation/contacts.ts";
import type { TransitRoute } from "../generation/neighborhood.ts";
import { viewport } from "./viewport.ts";
import type { District } from "../generation/district.ts";
import type { Point } from "../generation/geography.ts";

export function streetMap(
  map: District,
  position: () => { x: number; z: number; yaw: number },
  jump: (x: number, z: number, y: number, yaw?: number) => void,
) {
  const {
    bounds: [north, west, south, east],
    labels,
    name,
  } = map.profile;
  const closeLabels = [
    ...labels,
    ...(map.profile.destinations ?? []),
    ...(map.buildingLabels ?? []),
  ];
  const width = east - west,
    height = south - north;
  const dialog = document.querySelector("dialog")!,
    canvas = dialog.querySelector("canvas")!,
    ctx = canvas.getContext("2d")!;
  dialog.setAttribute("aria-label", name + " map");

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
              stops: transit.stop ? [[name, transit.stop]] : [],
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
      : "Click to move · Drag to pan · Scroll to zoom";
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
  const input = dialog.querySelector("input")!;
  const results = dialog.querySelector<HTMLElement>("#results")!;
  const places = closeLabels.filter(([, , , kind]) => kind !== "water");
  let find = destinations(places, "");
  let state: "idle" | "loading" | "ready" | "failed" = "idle";
  function suggest() {
    results.replaceChildren();
    if (!input.value.trim()) {
      instructions();
      return;
    }
    const matches = find(input.value);
    hint.textContent = matches.length
      ? "Choose a destination"
      : state === "loading"
        ? "Loading addresses…"
        : state === "failed"
          ? "Addresses unavailable · Try a landmark"
          : "No match in the current area";
    for (const { name, x, z, yaw } of matches) {
      const button = document.createElement("button");
      button.textContent = name;
      button.onclick = () => travel(x, z, true, yaw);
      results.append(button);
    }
  }
  async function loadAddresses() {
    if (state === "ready" || state === "loading") return;
    state = "loading";
    try {
      const response = await fetch(new URL("../../data/addresses.txt", import.meta.url));
      if (!response.ok) throw Error(response.statusText);
      find = destinations(places, await response.text());
      state = "ready";
    } catch {
      state = "failed";
    }
    if (dialog.open && input.value) suggest();
  }
  input.oninput = suggest;
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      results.querySelector("button")?.click();
    }
    if (e.key === "ArrowDown") results.querySelector("button")?.focus();
  };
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
    ctx.fillStyle = "#dbe4ef";
    ctx.fillRect(origin.z, origin.x, width / view.zoom, height / view.zoom);
    ctx.save();
    ctx.beginPath();
    ctx.rect(west, north, width, height);
    ctx.clip();
    function trace(rings: Point[][]) {
      for (const ring of rings) {
        ring.forEach(([x, z], i) => (i ? ctx.lineTo(z, x) : ctx.moveTo(z, x)));
        ctx.closePath();
      }
    }
    if (map.profile.coverage) {
      ctx.beginPath();
      for (const rings of map.profile.coverage) trace(rings);
      ctx.clip("evenodd");
    }
    ctx.fillStyle = "#f1f2f3";
    ctx.fillRect(west, north, width, height);
    function polygon(rings: Point[][], color: string) {
      ctx.beginPath();
      trace(rings);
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
    for (const p of map.grass) polygon(p, "#b1d9be");
    for (const p of map.water) polygon(p, "#a5d6f3");
    for (const place of map.profile.landmarks ?? [])
      if (place.excavation) polygon(place.excavation, "#918d85");
    for (const lot of map.roofs) polygon([lot.ring], map.replaced(lot) ? "#8395aa" : "#c4ccd6");
    for (const { rooftopField, interior } of map.profile.landmarks ?? []) {
      const field = rooftopField ?? interior?.field;
      if (field) polygon([field], "#74ae7a");
    }
    for (const { a, b, width } of map.spans) {
      ctx.beginPath();
      ctx.moveTo(a[1], a[0]);
      ctx.lineTo(b[1], b[0]);
      ctx.lineWidth = Math.max(5, width * 2);
      ctx.strokeStyle = "#fafaf8";
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineJoin = "round";
    const lines = showTransit ? routes : [];
    for (const { points, color, underground } of lines) {
      ctx.beginPath();
      points.forEach(([x, z], i) => (i ? ctx.lineTo(z, x) : ctx.moveTo(z, x)));
      ctx.strokeStyle = "#fffdf3";
      ctx.lineWidth = 6 / scale;
      ctx.stroke();
      ctx.setLineDash(underground ? [7 / scale, 4 / scale] : []);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5 / scale;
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
          ? "500 " + 13 / scale + "px system-ui"
          : "600 " + 11.5 / scale + "px system-ui";
        const half = ctx.measureText(name).width / 2 + 3 / scale;
        if (
          z - half < origin.z ||
          z + half > origin.z + width / view.zoom ||
          x < origin.x + 8 / scale ||
          x > origin.x + height / view.zoom - 8 / scale ||
          !fits(x, z, half)
        )
          continue;
        placed.push({ x, z, half });
        ctx.fillStyle = river ? "#27576a" : "#273d55";
        ctx.strokeStyle = river ? "#a5d6f3" : "#fffffff5";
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
    ctx.fillStyle = "#1463de";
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
    travel(x, z, false);
  };
  function travel(x: number, z: number, search: boolean, yaw?: number) {
    // Allow small misses on narrow streets, without crossing the river.
    for (let r = 0; r <= (search ? 42 : 18); r += 2)
      for (let j = 0; j < (r ? 16 : 1); j++) {
        const a = (j * Math.PI) / 8,
          u = x + r * Math.sin(a),
          v = z + r * Math.cos(a);
        if (yaw !== undefined && map.onRoad(u, v)) continue;
        const y = map.walkFloor(u, v, undefined, bodyRadius);
        if (
          y !== undefined &&
          hasClearance(map, u, v, y) &&
          map.walkFloor(u + 1, v, y) !== undefined &&
          map.walkFloor(u - 1, v, y) !== undefined &&
          map.walkFloor(u, v + 1, y) !== undefined &&
          map.walkFloor(u, v - 1, y) !== undefined
        ) {
          jump(u, v, y, yaw);
          close();
          return;
        }
      }
    results.replaceChildren();
    hint.textContent = "No clear landing here · Choose a street, path or bridge";
  }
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
        input.value = "";
        results.replaceChildren();
        dialog.showModal();
        void loadAddresses();
        draw();
      }
    },
  };
}

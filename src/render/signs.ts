import { CanvasTexture } from "three";
import type { District } from "../generation/district.ts";
import { finish, type Batch, type frame } from "./geometry.ts";

// The lower part holds equipment and street blades. Its UVs run from 0 to 1, and
// surface.glsl scales them by atlasHeight / sheetHeight.
export const atlasHeight = 3072;
const headHeight = 1280;
export const sheetHeight = atlasHeight + headHeight;
const shopHeight = 384 / 20;
const panelStart = 384,
  artStart = panelStart + 704,
  panelRows = 55,
  panelHeight = (artStart - panelStart) / panelRows;
// Layout units are shorter than pixels so each sign row covers 16 whole pixels.
const resolution = 1.25;
export function lettering(map: District) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = sheetHeight * resolution;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(1, resolution);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.scale(1, shopHeight / 64);
  shopLetters(ctx);
  ctx.restore();
  if ((map.profile.panels?.length ?? 0) > 2 * panelRows) throw Error("Too many sign panels");
  map.profile.panels?.forEach(([name, bg, ink, font, lastInk], i) => {
    ctx.save();
    ctx.translate((i % 2) * 256, panelStart + Math.floor(i / 2) * panelHeight);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, panelHeight);
    ctx.fillStyle = ink;
    ctx.font = font ?? "bold 25px Arial";
    ctx.translate(128, 1 + panelHeight / 2);
    ctx.scale(
      (name.length === 1 ? 16 : 224) / Math.max(1, ctx.measureText(name).width),
      panelHeight / 28,
    );
    if (lastInk) {
      ctx.textAlign = "left";
      const left = -ctx.measureText(name).width / 2;
      const stem = name.slice(0, -1);
      ctx.lineJoin = "round";
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = ink;
      ctx.strokeText(stem, left, 0);
      ctx.fillText(stem, left, 0);
      ctx.fillStyle = ctx.strokeStyle = lastInk;
      const end = left + ctx.measureText(stem).width;
      ctx.strokeText(name.slice(-1), end, 0);
      ctx.fillText(name.slice(-1), end, 0);
    } else ctx.fillText(name, 0, 0);
    ctx.restore();
  });
  printArt(ctx);
  ctx.translate(0, headHeight);
  function panel(row: number, background: string, color: string, ...lines: string[]) {
    ctx.fillStyle = background;
    ctx.fillRect(0, row * 256, 512, 256);
    ctx.fillStyle = color;
    lines.forEach((line, i) => {
      ctx.font = "bold " + (lines.length === 1 ? 86 : i === 0 ? 65 : 44) + "px Arial";
      ctx.fillText(line, 256, row * 256 + 128 + (i - (lines.length - 1) / 2) * 68, 468);
    });
  }
  ctx.save();
  ctx.scale(0.5, 1);
  panel(0, "#a0b4a0", "#152921", "0 : 00", "INSERT CARD OR COINS", "2 HR MAX");
  panel(1, "#202629", "#fbf8ee", "CARD                 25¢", "▼                      ▼");
  panel(2, "#151c25", "#808795");
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = "#26384e";
      ctx.fillRect(i * 84 + 5, j * 62 + 518, 81, 60);
      ctx.fillStyle = "#a1a8b4";
      ctx.fillRect(i * 84 + 44, j * 62 + 518, 1, 60);
    }
  panel(3, "#17674e", "#ffffff", "ParkBoston", "PAY BY PHONE");
  ctx.restore();
  ctx.fillStyle = "#f4f3ed";
  ctx.fillRect(0, 1024, 512, 256);
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * 128 + 64,
      y = 1056 + 64 * Math.floor(i / 4);
    ctx.fillStyle = "#273a6c";
    ctx.font = "italic 12px Georgia";
    ctx.fillText("Massachusetts", x, y - 21);
    ctx.font = "bold 8px Arial";
    ctx.fillText("The Spirit of America", x, y + 21);
    ctx.fillStyle = "#902433";
    ctx.font = "bold 25px Arial";
    ctx.fillText(
      (i % 8) + 1 + String.fromCharCode(65 + i, 86 - i) + " " + (146 + 47 * i),
      x,
      y,
      112,
    );
  }
  ctx.save();
  ctx.scale(0.5, 1);
  panel(5, "#fbfaf2", "#aa2019", "TOW ZONE", "STREET CLEANING");
  panel(6, "#fbfaf2", "#106341", "2 HR PARKING", "8 AM – 8 PM", "MON – SAT");
  panel(7, "#116244", "#ffffff", "PAY AT METER", "←       →");
  ctx.restore();
  decals(ctx, map);
  // Last equipment cell, portrait route diagram printed into a landscape UV.
  ctx.save();
  ctx.translate(256, 640);
  ctx.scale(1, 0.25);
  ctx.fillStyle = "#efece1";
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = "#12533b";
  ctx.fillRect(0, 0, 256, 54);
  ctx.fillStyle = "white";
  ctx.font = "bold 26px Arial";
  ctx.fillText(map.profile.transitSigns?.rail ?? "", 128, 28);
  ctx.fillStyle = "#146c47";
  ctx.fillRect(32, 76, 8, 276);
  ctx.font = "bold 16px Arial";
  ctx.textAlign = "left";
  const route = map.profile.railStops ?? [];
  route.forEach((name, i) => {
    const y = 80 + (264 * i) / Math.max(1, route.length - 1);
    ctx.fillStyle = "#19513c";
    ctx.beginPath();
    ctx.arc(36, y, 9, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(36, y, 4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#212929";
    ctx.fillText(name, 59, y, 184);
  });
  ctx.restore();
  ctx.fillStyle = "#252729";
  ctx.fillRect(256, 736, 256, 32);
  ctx.fillStyle = "#e6c784";
  ctx.font = "bold 25px Georgia";
  for (let i = 0; i < 10; i++) ctx.fillText(String(i), 268.5 + i * 25, 753);
  ctx.fillStyle = "#155138";
  ctx.fillRect(0, 2048, 512, 1024);
  ctx.fillStyle = "white";
  ctx.font = "bold 68px Arial";
  [...map.avenues, ...map.crosses].forEach(({ name }, i) =>
    ctx.fillText(name + " ST", 256, 2114 + i * 128, 472),
  );
  const atlas = new CanvasTexture(canvas);
  atlas.anisotropy = 4;
  return atlas;
}
export function blade(batch: Batch, f: ReturnType<typeof frame>, y: number, id: number) {
  f.box(-0.69, 0.69, y, y + 0.275, -0.006, 0.006, 0xebe6ce, 22);
  for (const s of [-1, 1]) {
    const start = batch.courses.length;
    const at = (u: number, h: number) => f.at(u * s, y + h, 0.008 * s);
    batch.quad(at(-0.68, 0.012), at(0.68, 0.012), at(0.68, 0.262), at(-0.68, 0.262), 0xffffff, 14);
    for (let j = 0; j < 4; j++) {
      batch.courses[start + j * 3] = j === 0 || j === 3 ? 0 : 1;
      batch.courses[start + j * 3 + 1] =
        1 - (2048 + (id + (j < 2 ? 0.985 : 0.015)) * 128) / atlasHeight;
    }
  }
}

// Four trades in display order, with a separate row for each tenant variant.
const names = [
  "FOLIO BOOKS",
  "W R E N",
  "Juniper & Co.",
  "CLAY HOUSE",
  "Alder & Page",
  "M A R E",
  "FERN STUDIO",
  "Stone & Slip",
  "QUARTO",
  "Linden Cloth",
  "BLOOM",
  "K I L N",
  "The Paper Loft",
  "R O W A N",
  "Ivy & Stem",
  "FORM STUDIO",
];
const restaurants = ["BISTRO LUNE", "Via Oliva", "SALT & OYSTER", "Brasserie Rose"];
function shopLetters(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "white";
  [...names, ...restaurants].forEach((name, i) => {
    ctx.font = /[a-z]/.test(name)
      ? "italic 50px Georgia"
      : i % 3
        ? "bold 40px Arial"
        : "44px Georgia";
    ctx.fillText(name, 256, i * 64 + 33, 460);
  });
}
// Reuse the front quad of the fascia. Clamp outside the lettering in the shader.
export function shopName(
  batch: Batch,
  start: number,
  tenant: number,
  length: number,
  dining = false,
) {
  const row = dining ? names.length + (tenant % restaurants.length) : tenant % names.length;
  const span = length / Math.min(3.08, length - 0.46);
  for (let j = 0; j < 4; j++) {
    batch.courses[start + j * 3] = 0.5 + (j === 0 || j === 3 ? -0.5 : 0.5) * span;
    batch.courses[start + j * 3 + 1] =
      1 - ((row + (j < 2 ? 0.98 : 0.02)) * shopHeight) / sheetHeight;
    batch.courses[start + j * 3 + 2] = finish.lettering;
  }
}

// Map the most recent quad onto a full-colour panel in the shared sign atlas.
export function panelUV(batch: Batch, row: number, vertical = false, monogram = false) {
  const start = batch.courses.length - 12;
  for (let j = 0; j < 4; j++) {
    const k = vertical ? (j + 3) % 4 : j;
    batch.courses[start + 3 * j] =
      (row % 2) * 0.5 + 0.25 + (k === 0 || k === 3 ? -1 : 1) * (monogram ? 12 / 512 : 126 / 512);
    batch.courses[start + 3 * j + 1] =
      (sheetHeight -
        panelStart -
        Math.floor(row / 2) * panelHeight -
        (k < 2 ? panelHeight - 1 : 1)) /
      atlasHeight;
  }
}

// The last 192 pixels of the shop atlas hold two landscape boards and
// four portrait prints. These are original illustrations for the simulation.
function printArt(c: CanvasRenderingContext2D) {
  const palette = ["#182e3b", "#77313a", "#e3b96f", "#27564a"];
  for (let i = 0; i < 6; i++) {
    const wide = i < 2,
      w = wide ? 256 : 128;
    c.save();
    c.translate(wide ? i * w : (i - 2) * w, artStart + (wide ? 0 : 88));
    if (i === 3) {
      // Two restaurant menus share one poster slot. The small type reduces
      // to alternating courses and prices at sidewalk distance.
      for (const offset of [0, 64]) {
        c.fillStyle = offset ? "#f5edcf" : "#1c3431";
        c.fillRect(offset, 0, 64, 104);
        c.fillStyle = offset ? "#443026" : "#ffe4b2";
        c.font = "bold 12px Georgia";
        c.fillText(offset ? "MENU" : "Bistro", offset + 32, 14, 54);
        for (let section = 0; section < 3; section++) {
          const y = 25 + section * 25;
          c.fillRect(offset + 7, y, 50, 1);
          c.font = "bold 6px Georgia";
          c.fillText(["STARTERS", "MAINS", "DESSERT"][section], offset + 32, y + 6);
          c.font = "5px Georgia";
          c.fillText(["Soup   9", "Risotto   24", "Sorbet   8"][section], offset + 32, y + 13);
          c.fillText(["Salad   12", "Salmon   28", "Tart   10"][section], offset + 32, y + 19);
        }
      }
      c.restore();
      continue;
    }
    c.fillStyle = palette[i % 4];
    c.fillRect(0, 0, w, wide ? 88 : 104);
    c.fillStyle = i % 2 ? "#faaf55" : "#d26843";
    c.beginPath();
    c.arc(wide ? 44 : 64, wide ? 43 : 53, wide ? 34 : 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fdf2d6";
    for (let j = 0; j < 7; j++) {
      const y = wide ? 58 : 65;
      c.fillRect((wide ? 18 : 39) + j * 8, y, 5, -10 - 27 * Math.sin((j + 1) * 0.81 + i) ** 2);
    }
    c.font = wide ? "bold 20px Georgia" : "bold 14px Arial";
    c.fillText(
      ["BOSTON ARTS", "SUMMER JAZZ", "NEW EDITION", "HOUSE MENU", "IN BLOOM", "STUDIO SALE"][i],
      wide ? 164 : 64,
      wide ? 34 : 15,
      w - (wide ? 103 : 10),
    );
    c.font = "bold 9px Arial";
    c.fillText(
      [
        "EXHIBITIONS   /   ALL SUMMER",
        "LIVE ON BOYLSTON",
        "BOOKS  +  PRINT",
        "OPEN DAILY",
        "SPRING  /  SUMMER",
        "THE COLLECTION",
      ][i],
      wide ? 164 : 64,
      wide ? 57 : 87,
      w - (wide ? 110 : 8),
    );
    c.restore();
  }
}
// Slot 3 is the paired restaurant menu, never a retail poster.
const posters = [2, 4, 5];
export function retailPrint(seed: number) {
  return posters[seed % posters.length];
}

export function printUV(b: Batch, index: number, lightMenu = false) {
  const wide = index < 2,
    w = wide ? 256 : index === 3 ? 64 : 128,
    x = wide ? index * w : (index - 2) * 128 + (index === 3 && lightMenu ? 64 : 0);
  const y = artStart + (wide ? 0 : 88),
    h = wide ? 88 : 104;
  for (let j = 0; j < 4; j++) {
    const i = b.courses.length - 12 + j * 3;
    b.courses[i] = (x + (j === 0 || j === 3 ? 2 : w - 2)) / 512;
    b.courses[i + 1] = (sheetHeight - y - (j < 2 ? h - 2 : 2)) / atlasHeight;
  }
}

// Half-width panels share the existing parking equipment rows. Leave license plates at full width.
export const decalRows = [0, 1, 3, 5, 6, 7, 2];
function decals(c: CanvasRenderingContext2D, map: District) {
  const titles = map.profile.stationNames ?? [];
  const text = map.profile.transitSigns;
  if (titles.length > 3) throw Error("Too many station names for the equipment atlas");
  const signs = [
    ["#145cb4", "white", "BLUEbikes", "BOSTON   •   BIKE SHARE"],
    ["#ffca23", "#14181b", text?.bus ?? "BUS", text?.avenue ?? ""],
    ["#08643d", "white", titles[0] ?? "", text?.line ?? ""],
    ["#08643d", "white", titles[1] ?? "", text?.line ?? ""],
    ["#08643d", "white", titles[2] ?? "", text?.line ?? ""],
    ["#f6f5ec", "#111", "T", ""],
    ["#222d2d", "#f0e6d0", "OPEN", "come on in", "↠"],
    ["#55362e", "#fceaba", "SALE", "in store", "today"],
    ["#173f39", "#ffedcc", "New", "arrivals", "→"],
    ["#fff4d9", "#1d2226", "CAUTION", "ELECTRICAL"],
    ["#eeeae1", "#155044", "CITY WASTE", "NO PARKING"],
    ["#fafafa", "#171819", "PUSH", "TO CROSS"],
    ["#ae261a", "white", "NO STOPPING", "TOW ZONE"],
  ];
  signs.forEach(([bg, ink, title, line, tail], i) => {
    c.save();
    c.translate(384, decalRows[i >> 1] * 256 + 64 + 128 * (i % 2));
    c.fillStyle = bg;
    c.fillRect(-128, -64, 256, 128);
    c.fillStyle = ink;
    c.strokeStyle = ink;
    if (title === "T") {
      c.lineWidth = 7;
      c.beginPath();
      c.ellipse(0, 0, 115, 57, 0, 0, Math.PI * 2);
      c.stroke();
      c.fillRect(-76, -31, 152, 17);
      c.fillRect(-17, -15, 34, 54);
    } else if (tail) {
      c.strokeRect(-116, -58, 232, 116);
      c.scale(1, 0.62);
      c.font = "italic bold 67px Georgia";
      c.fillText(title, 0, -42, 212);
      c.font = "italic 43px Georgia";
      c.fillText(line, 0, 11, 200);
      c.fillText(tail, 0, 57, 188);
    } else {
      c.font = "bold 61px Arial";
      c.fillText(title, 0, -15, 232);
      c.font = "bold 22px Arial";
      c.fillText(line, 0, 34, 228);
    }
    c.restore();
  });
}

export function timetable(b: Batch) {
  const i = b.courses.length - 12;
  for (let k = 0; k < 4; k++) {
    b.courses[i + k * 3] = k === 1 || k === 2 ? 0.996 : 0.504;
    b.courses[i + k * 3 + 1] = 1 - (k < 2 ? 734 : 642) / atlasHeight;
  }
}

// One strip of brass numerals serves every inferred house number.
export function plaque(
  batch: Batch,
  f: ReturnType<typeof frame>,
  x: number,
  y: number,
  number: number,
) {
  const half = number >= 1000 ? 0.17 : 0.135;
  f.box(x - half, x + half, y - 0.073, y + 0.073, 0, 0.036, 0x9f8256, finish.metal);
  f.face(x - half + 0.011, x + half - 0.011, y - 0.061, y + 0.061, 0.037, 0x252729);
  const digits = String(number);
  for (let i = 0; i < digits.length; i++) {
    const left = x + (i - digits.length / 2) * 0.068;
    const u = 256 + Number(digits[i]) * 25;
    f.face(left, left + 0.068, y - 0.05, y + 0.05, 0.039, 0xffffff, 14);
    for (let j = 0; j < 4; j++) {
      const k = batch.courses.length - 12 + j * 3;
      batch.courses[k] = (u + (j === 1 || j === 2 ? 24 : 1)) / 512;
      batch.courses[k + 1] = 1 - (j < 2 ? 767 : 737) / atlasHeight;
    }
  }
}

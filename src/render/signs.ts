import { CanvasTexture } from "three";
import type { District } from "../generation/district.ts";
import { finish, type Batch, type frame } from "./geometry.ts";

// The lower three quarters hold equipment and street blades. Keep their original UVs.
export const atlasHeight = 3072;
const panelHeight = 32,
  shopHeight = 32;
const panelStart = 16 * shopHeight;
export function lettering(map: District) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = atlasHeight + 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.scale(1, shopHeight / 64);
  shopLetters(ctx);
  ctx.restore();
  if ((map.profile.panels?.length ?? 0) * panelHeight > 1024 - panelStart)
    throw Error("Too many sign panels");
  map.profile.panels?.forEach(([name, bg, ink], i) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, panelStart + i * panelHeight, 512, panelHeight);
    ctx.fillStyle = ink;
    ctx.font = "bold 28px Arial";
    // A complete row maps to the physical fascia. Use its width even for
    // short names so the letters do not collapse into a narrow central strip.
    ctx.save();
    ctx.translate(256, panelStart + 1 + (i + 0.5) * panelHeight);
    ctx.scale((name.length === 1 ? 16 : 446) / Math.max(1, ctx.measureText(name).width), 1);
    ctx.fillText(name, 0, 0);
    ctx.restore();
  });
  ctx.translate(0, 1024);
  function panel(row: number, background: string, color: string, ...lines: string[]) {
    ctx.fillStyle = background;
    ctx.fillRect(0, row * 256, 512, 256);
    ctx.fillStyle = color;
    lines.forEach((line, i) => {
      ctx.font = "bold " + (lines.length === 1 ? 86 : i === 0 ? 65 : 44) + "px Arial";
      ctx.fillText(line, 256, row * 256 + 128 + (i - (lines.length - 1) / 2) * 68, 468);
    });
  }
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
  panel(5, "#fbfaf2", "#aa2019", "TOW ZONE", "STREET CLEANING");
  panel(6, "#fbfaf2", "#106341", "2 HR PARKING", "8 AM – 8 PM", "MON – SAT");
  panel(7, "#116244", "#ffffff", "PAY AT METER", "←       →");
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
function shopLetters(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "white";
  names.forEach((name, i) => {
    ctx.font = /[a-z]/.test(name)
      ? "italic 50px Georgia"
      : i % 3
        ? "bold 40px Arial"
        : "44px Georgia";
    ctx.fillText(name, 256, i * 64 + 33, 460);
  });
}
// Reuse the front quad of the fascia. Clamp outside the lettering in the shader.
export function shopName(batch: Batch, start: number, tenant: number, length: number) {
  const span = length / Math.min(3.08, length - 0.46);
  for (let j = 0; j < 4; j++) {
    batch.courses[start + j * 3] = 0.5 + (j === 0 || j === 3 ? -0.5 : 0.5) * span;
    batch.courses[start + j * 3 + 1] =
      1 - (((tenant % names.length) + (j < 2 ? 0.98 : 0.02)) * shopHeight) / 4096;
    batch.courses[start + j * 3 + 2] = finish.lettering;
  }
}

// Map the most recent quad onto a full-colour panel in the shared sign atlas.
export function panelUV(batch: Batch, row: number, vertical = false, monogram = false) {
  const start = batch.courses.length - 12;
  for (let j = 0; j < 4; j++) {
    const k = vertical ? (j + 3) % 4 : j;
    batch.courses[start + 3 * j] =
      0.5 + (k === 0 || k === 3 ? -1 : 1) * (monogram ? 12 / 512 : 0.5);
    batch.courses[start + 3 * j + 1] =
      (4096 - panelStart - row * panelHeight - (k < 2 ? panelHeight - 1 : 1)) / atlasHeight;
  }
}

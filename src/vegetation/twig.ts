import * as T from "three";
import { random } from "../generation/geography.ts";

// A single filtered lookup supplies blade brightness, two local slopes and
// coverage. Premultiply all three data channels before building mip levels.
export function twigTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const rand = random("summer branches");
  ctx.scale(4, 4);
  ctx.translate(128, 128);
  ctx.lineCap = "round";

  function stem(length: number, width: number) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.strokeStyle = "rgb(38 128 128)";
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function blade(angle: number) {
    ctx.save();
    ctx.rotate(angle);
    stem(2, 0.42);
    ctx.translate(1.8, 0);
    const length = 9 + rand() * 8;
    const width = length * (0.14 + 0.17 * rand());
    const roll = (rand() - 0.5) * 140,
      tilt = (rand() - 0.5) * 116;
    const value = 76 + rand() * 134;
    for (const side of [-1, 1]) {
      // A shallow fold along the midrib and a slightly unequal leaf base.
      const slope = roll + side * 31;
      const green = 128 + tilt * Math.cos(angle) - slope * Math.sin(angle);
      const blue = 128 - tilt * Math.sin(angle) - slope * Math.cos(angle);
      const pigment = (v: number) => `rgb(${v} ${green} ${blue})`;
      const w = width * side;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(
        length * (side > 0 ? 0.05 : 0.16),
        1.55 * w,
        length * 0.49,
        1.13 * w,
        length,
        0,
      );
      ctx.closePath();
      const gradient = ctx.createLinearGradient(0, 0, length, 0);
      gradient.addColorStop(0, pigment(value * 0.68));
      gradient.addColorStop(1, pigment(value * 1.15));
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = pigment(value * 1.28);
      ctx.lineWidth = 0.18;
      for (let i = 1; i <= 4; i++) {
        const t = i * 0.15;
        ctx.beginPath();
        ctx.moveTo(t * length, 0);
        ctx.lineTo((t + 0.19) * length, w * (1 - t));
        ctx.stroke();
      }
    }
    ctx.strokeStyle = `rgb(236 ${128 + tilt * Math.cos(angle)} ${128 - tilt * Math.sin(angle)})`;
    ctx.lineWidth = 0.36;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length * 0.91, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Stagger the forks along each branch so no dark wheel of stems
  // converges at the centre when viewed against the sky.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + rand() * 0.5;
    ctx.save();
    ctx.rotate(a);
    const reach = 44 + rand() * 15;
    stem(reach, 0.76);
    for (let fork = 0; fork < 4; fork++) {
      ctx.save();
      ctx.translate(reach * (0.13 + 0.29 * fork), 0);
      const bend = fork === 3 ? rand() * 0.56 - 0.28 : (fork % 2 ? 1 : -1) * (0.65 + rand() * 0.8);
      ctx.rotate(bend);
      const step = 3.25 + rand() * 1.1;
      stem(11 * step, 0.46);
      for (let j = 0; j < 12; j++) {
        const turn = (j % 2 ? 1 : -1) * (0.52 + rand() * 1.12);
        ctx.save();
        ctx.translate((j + (j === 11 ? 0 : rand() * 0.45)) * step, 0);
        ctx.rotate(-a - bend);
        blade(a + bend + turn);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.premultiplyAlpha = true;
  return tex;
}

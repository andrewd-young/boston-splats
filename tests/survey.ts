import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import views from "./views.json" with { type: "json" };
// Separate from the georeferenced panorama set. These expose ground contact,
// glass transmission and clearance that road-mounted cameras cannot show.
const details = [
  { id: "curb", x: -390, z: -31.8, yaw: 1.59, pitch: -0.7, address: "Dartmouth curb landing" },
  { id: "edge", x: 642, z: -1388, yaw: 4.55, pitch: -0.7, address: "Northeastern platform edge" },
  { id: "brown", x: -394, z: -356, yaw: -1.54, pitch: 0.39, address: "Marlborough rowhouses" },
  { id: "loft", x: -154, z: -86, yaw: -1.32, pitch: 0.39, address: "Newbury upper storeys" },
  { id: "apt", x: 331, z: -1307, yaw: 1.4, pitch: 0.39, address: "Hemenway window bays" },
  { id: "bluebikes", x: -171.5, z: -90, yaw: 0.32, address: "Newbury bike docks" },
  { id: "across", x: -154, z: -86, yaw: -1.32, address: "Opposite curb" },
  { id: "crossing", x: -391, z: -35, yaw: 0.3, address: "Marlborough at Dartmouth" },
  { id: "alley", x: -198, z: -148, yaw: 0.8, address: "Rear service court" },
  { id: "copley", x: -54, z: -65, yaw: -0.2, address: "Copley entrance" },
  { id: "bus", x: 252, z: -944, yaw: 0.99, address: "Mass Ave shelter" },
  { id: "platform", x: 642, z: -1388, yaw: 3.86, address: "Northeastern platform" },
];
declare global {
  interface Window {
    visit(view: (typeof details)[number]): void;
  }
}
const dir = "target/survey";
mkdirSync(dir, { recursive: true });
const server = await createServer({
  logLevel: "error",
  server: { hmr: false },
  plugins: [
    {
      name: "survey",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/src/viewer/walk.ts")) return;
        return code.replace(
          "const keys =",
          `
          window.visit = (view) => {
            const y = map.walkFloor(view.x, view.z, 0);
            if (y === undefined) throw Error("Invalid viewpoint " + view.id);
            ({ x, z, yaw } = view);
            level = eyeLevel = y;
            pitch = view.pitch ?? (view.pano ? 0.04 : -0.13);
            prepare(x, z);
          };
          const keys =`,
        );
      },
    },
  ],
});
await server.listen();
try {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 864, height: 486 } });
    const errors: Error[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(new Error(message.text()));
    });
    page.on("pageerror", (e) => errors.push(e));
    page.setDefaultTimeout(120000);
    await page.goto(server.resolvedUrls!.local[0]);
    await page.waitForSelector("output[hidden]", { state: "attached" });
    for (const view of [...views, ...details]) {
      console.log(view.id);
      await page.evaluate(async (v) => {
        window.visit(v);
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      }, view);
      await page.screenshot({ path: `${dir}/${view.id}.jpg`, quality: 90 });
    }

    if (process.argv.includes("--walk")) {
      await page.evaluate(
        (v) => window.visit(v),
        views.find((v) => v.id === "mass-ave")!,
      );
      await page.keyboard.down("w");
      await page.evaluate(async () => {
        for (let i = 0; i < 55; i++) await new Promise(requestAnimationFrame);
      });
      await page.keyboard.up("w");
      await page.screenshot({ path: dir + "/approach.jpg", quality: 90 });
    }
    if (errors.length) throw errors[0];
    const cards = views
      .map(({ x, z, yaw, id, date, address, pano, note }) => {
        const lat = 42.34965 + (-0.9397 * x + 0.342 * z) / 111100;
        const lon = -71.0766 + (0.342 * x + 0.9397 * z) / 82390;
        const bearing = Math.round((430 + (yaw * 180) / Math.PI) % 360);
        const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(7)},${lon.toFixed(7)}&heading=${bearing}&pitch=2&fov=90`;
        return `<article><a href="${id}.jpg"><img width="432" height="243" src="${id}.jpg" alt="${address}"></a>
 <h3>${address}</h3><a href="${url}&pano=${pano}">${date} panorama</a> · <a href="${url}">Nearest at ${bearing}°</a>
 <p>${note}</p></article>`;
      })
      .join("");
    const gallery = details
      .map(
        ({ id, address }) =>
          `<article><a href="${id}.jpg"><img width="432" height="243" src="${id}.jpg" alt="${address}"></a><h3>${address}</h3></article>`,
      )
      .join("");
    writeFileSync(
      dir + "/index.html",
      `<!doctype html><meta charset="utf-8"><title>Boston summer survey</title>
<style>body{font:16px system-ui;margin:24px auto;max-width:888px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:24px}h3{margin:6px 0}img{max-width:100%;height:auto}</style>
<h2>Boston summer survey</h2><p>16:55 · <a href="audit.json">Geographic audit</a> · Street View may snap to a nearby lane. Compare the street edges and skyline.</p><main>${cards}</main><h2>Street details</h2><main>${gallery}</main>`,
    );
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

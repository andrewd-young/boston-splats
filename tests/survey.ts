import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import hillViews from "./mission-views.json" with { type: "json" };
import cityViews from "./views.json" with { type: "json" };
// Separate from the georeferenced panorama set. These expose ground contact,
// glass transmission and clearance that road-mounted cameras cannot show.
const hill = process.argv.includes("--mission");
const views = hill ? hillViews : cityViews;
const details = hill
  ? [
      { id: "sidewalk", x: 1159, z: -2894, yaw: -1.34, pitch: 0.1, address: "Hillside sidewalk" },
      {
        id: "woodland",
        x: 1499.3,
        z: -2948.5,
        yaw: -1.1474,
        pitch: 0.23,
        address: "McLaughlin entrance",
      },
      { id: "newbury", x: -154, z: -86, yaw: -1.32, pitch: 0.06, address: "Newbury control" },
    ]
  : [
      { id: "hillside", x: 1162, z: -2892, yaw: -2.5, pitch: 0.14, address: "Hillside Street" },
      { id: "porch", x: 1159, z: -2894, yaw: -1.34, pitch: 0.18, address: "Hillside porch steps" },
      {
        id: "parker-hill",
        x: 1430,
        z: -2800,
        yaw: 0.69,
        pitch: 0.05,
        address: "Parker Hill Avenue",
      },
      { id: "curb", x: -390, z: -31.8, yaw: 1.59, pitch: -0.7, address: "Dartmouth curb landing" },
      {
        id: "edge",
        x: 642,
        z: -1388,
        yaw: 4.55,
        pitch: -0.7,
        address: "Northeastern platform edge",
      },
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
const dir = hill ? "target/mission-survey" : "target/survey";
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
            const { x, z } = view;
            yaw = view.yaw;
            arrive(x, z, y);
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
        hill
          ? hillViews.find((v) => v.id === "hillside7")!
          : cityViews.find((v) => v.id === "mass-ave")!,
      );
      await page.keyboard.down("w");
      await page.evaluate(async () => {
        for (let i = 0; i < 55; i++) await new Promise(requestAnimationFrame);
      });
      await page.keyboard.up("w");
      await page.screenshot({ path: dir + "/approach.jpg", quality: 90 });

      // Opening the clock during mouse look must leave the slider usable.
      await page.locator("body > canvas").click();
      await page.waitForFunction(() => document.pointerLockElement !== null);
      await page.keyboard.press("t");
      await page.locator("#sun input").waitFor();
      await page.waitForFunction(() => document.pointerLockElement === null);
    }
    if (errors.length) throw errors[0];
    const cards = views
      .map((view) => {
        const { x, z, yaw, id, address } = view;
        const pitch = "pitch" in view ? Math.round((view.pitch * 180) / Math.PI) : 2;
        const lat = 42.34965 + (-0.9397 * x + 0.342 * z) / 111100;
        const lon = -71.0766 + (0.342 * x + 0.9397 * z) / 82390;
        const bearing = Math.round((430 + (yaw * 180) / Math.PI) % 360);
        const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(7)},${lon.toFixed(7)}&heading=${bearing}&pitch=${pitch}&fov=90`;
        return `<article><a href="${id}.jpg"><img width="432" height="243" src="${id}.jpg" alt="${address}"></a>
 <h3>${address}</h3>${"pano" in view ? `<a href="${url}&pano=${view.pano}">${view.date} panorama</a> · ` : ""}<a href="${url}">Nearest at ${bearing}°</a>
 <p>${"note" in view ? view.note : ""}</p></article>`;
      })
      .join("");
    const gallery = details
      .map(
        ({ id, address }) =>
          `<article><a href="${id}.jpg"><img width="432" height="243" src="${id}.jpg" alt="${address}"></a><h3>${address}</h3></article>`,
      )
      .join("");
    const title = hill ? "Mission Hill street survey" : "Boston summer survey";
    writeFileSync(
      dir + "/index.html",
      `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px system-ui;margin:24px auto;max-width:888px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:24px}h3{margin:6px 0}img{max-width:100%;height:auto}</style>
<h2>${title}</h2><p>16:55${hill ? "" : ' · <a href="audit.json">Geographic audit</a>'} · Street View may snap to a nearby lane. Compare the street edges and skyline.</p><main>${cards}</main><h2>Street details</h2><main>${gallery}</main>`,
    );
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

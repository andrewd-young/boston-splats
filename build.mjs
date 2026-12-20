import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const wasm = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm", "base64");
const template = await readFile("src/view.html", "utf8");
const { outputFiles } = await build({
  entryPoints: ["src/main.ts"],
  format: "esm",
  bundle: true,
  loader: { ".glsl": "text" },
  write: false,
  target: "es2022",
  define: { WASM_BASE64: JSON.stringify(wasm) },
});
const html = template.replace("/* GAME */", () => outputFiles[0].text);
await writeFile("Boston Unbuilt.html", html);

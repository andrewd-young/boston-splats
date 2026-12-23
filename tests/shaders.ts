import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { build } from "vite";
import type { renderShaders } from "./shader-scene.ts";

const file = "src/shaders/surface.glsl";
const skinFile = "src/shaders/skin.glsl";
const skin = readFileSync(skinFile, "utf8").trimEnd().replaceAll("\r\n", "\n");
const surface = readFileSync(file, "utf8").replaceAll("\r\n", "\n").trimEnd();
const marker = "#include <ground_skin>";
const skinStart = surface.split(marker)[0].split("\n").length;
const extraLines = skin.split("\n").length - 1;
const snippet = surface.replace(marker, skin);
const dir = "target/shaders";
mkdirSync(dir, { recursive: true });

async function capture() {
  const bundle = await build({
    logLevel: "warn",
    build: { write: false, lib: { entry: "tests/shader-scene.ts", formats: ["es"] } },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!("output" in result)) throw Error("Expected a single browser bundle");
  const [chunk] = result.output;
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage();
    await page.route("**/*", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
      if (path === "/scene.js")
        return route.fulfill({ contentType: "text/javascript", body: chunk.code });
      return route.abort();
    });
    await page.goto("http://localhost/");
    return await page.evaluate(
      async (url): Promise<Awaited<ReturnType<typeof renderShaders>>> =>
        (await import(url)).renderShaders(),
      "/scene.js",
    );
  } finally {
    await browser.close();
  }
}

function report(log: string, path: string, source: string, checker: string, severity: string) {
  // Only map a unique, unchanged span. Three has already expanded all preceding chunks.
  if (!log.trim()) return;
  const span = "\n" + snippet + "\n";
  const offset = source.indexOf(span);
  const physical = !/^\s*#\s*line\b/m.test(source);
  const mapped = path.endsWith(".frag") && offset >= 0 && offset === source.lastIndexOf(span);
  const before = source.slice(0, offset).split("\n").length;
  for (const line of log.replaceAll("\0", "").trim().split(/\r?\n/)) {
    if (!line) continue;
    const match = /^(ERROR|WARNING): (?:0|stdin):(\d+):\s*(.*)/.exec(line);
    const n = Number(match?.[2]);
    if (!physical || !match || !n) {
      console.log(`[${checker} ${path}] ${line}`);
      continue;
    }
    const local = n - before;
    const inside = mapped && local > 0 && local <= snippet.split("\n").length;
    const inSkin = inside && local >= skinStart && local <= skinStart + extraLines;
    const origin = inSkin ? skinFile : inside ? file : path;
    const row = inSkin
      ? local - skinStart + 1
      : inside
        ? local - (local > skinStart ? extraLines : 0)
        : n;
    const level = match[1] === "WARNING" ? "warning" : severity;
    console.log(`${origin}:${row}: ${level}: [${checker} ${path}] ${match[3]}`);
  }
}

function offline(path: string, source: string) {
  function validate(...args: string[]) {
    const result = spawnSync(
      process.env.GLSLANG_VALIDATOR ?? "glslangValidator",
      ["--stdin", "-S", "frag", "--glsl-version", "300es", ...args],
      { input: source, encoding: "utf8" },
    );
    if (result.error) throw result.error;
    if (result.status === null) throw Error(`Validator stopped by ${result.signal}`);
    return { status: result.status, log: result.stdout + result.stderr };
  }
  let result = validate();
  // glslang 16.7 reserves the name of Three's common chunk helper.
  if (result.log.includes("'average' : function name is redeclaration of existing name")) {
    console.log(`${path} retrying glslang with Three's average helper aliased`);
    result = validate("-l", "-Daverage=three_average");
  }
  report(result.log.replace(/^stdin\r?\n/, ""), path, source, "glslang", "warning");
  return result.status === 0 ? "passed" : "reported issues";
}

const programs = await capture();
const passes = new Set<string>();
const leaves = new Set<string>();
for (const [i, program] of programs.entries()) {
  const name = `${dir}/${program.pass}-${i}`;
  for (const shader of program.stages) {
    const path = name + "." + shader.stage;
    writeFileSync(path, shader.source);
    if (!shader.compiled) {
      process.exitCode = 1;
      console.error(`${path} failed WebGL2 compilation`);
    }
    report(shader.log, path, shader.source, "WebGL2", "error");
    if (
      shader.stage === "vert" &&
      shader.source.includes("stonePosition") &&
      shader.source.includes("#define FLAT_SHADED")
    )
      throw Error("Stone gradient disabled by flat shading");
    if (shader.stage !== "frag") continue;
    if (shader.source.includes("float scatter=back*")) {
      if (!shader.source.includes("diffuseColor.rgb*directLight.color"))
        throw Error("Unshadowed transmission in " + path);
      leaves.add(shader.source.includes("#define USE_MAP") ? "fan" : "shoot");
    }
    if (program.pass === "canopy" && shader.source.includes("above*(")) passes.add("canopy");
    if (program.pass === "resolve" && shader.source.includes("uniform samplerCube surroundings;"))
      passes.add("meter");
    if (program.pass === "night" && shader.source.includes(snippet))
      throw Error("Sunset recompiled the streetscape");
    if (program.pass === "night" && shader.source.includes("uniform sampler2D radiance;"))
      passes.add("night");
    const status = offline(path, shader.source);
    console.log(`${path} WebGL2 ${program.linked ? "linked" : "failed"}, glslang ${status}`);
    if (
      shader.source.includes("#define SHADER_TYPE MeshStandardMaterial") &&
      shader.source.includes(snippet) &&
      shader.source.startsWith("#version 300 es") &&
      shader.source.includes("#define TONE_MAPPING") === (program.pass === "display")
    ) {
      if (
        !shader.source.includes("streetShadow( directionalShadowMap") ||
        !shader.source.includes("directLight.color*=throughCrown(")
      )
        throw Error("Directional shadow filter missing from " + path);
      passes.add(program.pass);
    }
  }
  if (!program.linked) {
    process.exitCode = 1;
    console.error(`${name} WebGL2 link failed: ${program.log}`);
  }
}
for (const pass of ["cube", "display", "night", "canopy", "meter"]) {
  if (!passes.has(pass)) throw Error(`Missing ${pass} surface shader`);
}

if (leaves.size !== 2) throw Error("Missing leaf or crown transmission shader");

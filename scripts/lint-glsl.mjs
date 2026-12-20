import { URL } from "node:url";
import { parse } from "@shaderfrog/glsl-parser/index.js";
import { readFile, readdir } from "node:fs/promises";

const directory = new URL("../src/shaders/", import.meta.url);
const read = (file) => readFile(new URL(file, directory), "utf8");
const common = await read("common.glsl");
const files = await readdir(directory);
const fullscreen = ["sky", "resolve"];
for (const file of files) {
  if (!file.endsWith(".glsl") || file === "common.glsl") continue;
  const [, program, suffix] = file.match(/^(.+)\.(vert|frag)\.glsl$/) ?? [];
  if (!program) throw Error(`Expected a .vert.glsl or .frag.glsl stage for ${file}`);
  const vertex = suffix === "vert";
  const partners =
    program === "fullscreen"
      ? fullscreen
      : fullscreen.includes(program)
        ? ["fullscreen"]
        : [program];
  for (const partner of partners) {
    const other = `${partner}.${vertex ? "frag" : "vert"}.glsl`;
    if (!files.includes(other)) throw Error(`Missing ${other} for ${file}`);
  }
  const source = common + (await read(file));
  const ast = parse(source, {
    stage: vertex ? "vertex" : "fragment",
    failOnWarn: true,
    grammarSource: file,
  });
  if (!ast.scopes[0].functions.main) throw Error(`Missing main in ${file}`);
}

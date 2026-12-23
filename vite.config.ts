import { resolve } from "node:path";
import { defineConfig } from "vite";
import { execFileSync } from "node:child_process";

export default defineConfig({
  plugins: [
    {
      name: "city-paving",
      enforce: "pre",
      apply: (config, env) => env.command === "build" && !config.build?.lib,
      buildStart() {
        // Isolate the compiler so its district and scratch buffers are freed before bundling.
        execFileSync(process.execPath, ["scripts/pave.ts"], { stdio: "inherit" });
      },
      resolveId(id) {
        if (id === "../../data/sidewalks.txt?url") return resolve("target/curbs.txt") + "?url";
      },
    },
  ],
});

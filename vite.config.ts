import { resolve } from "node:path";
import { defineConfig } from "vite";
import { execFileSync } from "node:child_process";

export default defineConfig({
  plugins: [
    {
      name: "generation-viewer",
      configureServer(server) {
        // Without the trailing slash, Vite would serve the game instead.
        server.middlewares.use((request, response, next) => {
          const [path, query] = (request.url ?? "").split("?");
          if (path !== "/tests/generation") return next();
          response.writeHead(302, { Location: path + "/" + (query ? "?" + query : "") }).end();
        });
      },
    },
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

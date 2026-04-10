import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Fresh read on each request so refresh picks up `npm run dev:env` without restarting Vite. */
function parseEnvLocalAppWsUrl(): string {
  const p = path.join(__dirname, ".env.development.local");
  if (!existsSync(p)) return "";
  const text = readFileSync(p, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    if (line.slice(0, eq).trim() !== "VITE_APP_WS_URL") continue;
    return line
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return "";
}

function covenantEnvLocalPlugin(): Plugin {
  return {
    name: "covenant-env-local-json",
    configureServer(server) {
      server.middlewares.use(
        "/__covenant/env-local.json",
        (_req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
          try {
            const viteAppWsUrl = parseEnvLocalAppWsUrl();
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify({ viteAppWsUrl }));
          } catch (e) {
            next(e);
          }
        },
      );
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), covenantEnvLocalPlugin()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: false,
    headers: { "Cache-Control": "no-store" },
    hmr: { host: "127.0.0.1", protocol: "ws" },
  },
});

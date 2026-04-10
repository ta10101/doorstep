/**
 * Pre-flight: Holochain conductor + ui/.env.development.local so browser Connect can work.
 *
 *   npm run dev:check-backend
 *
 * Order: Terminal A — npm run dev:conductor (leave running)
 *        Terminal B — npm run dev:env  (writes/refreshes .env.development.local)
 *        Terminal B — npm run dev
 * Open http://127.0.0.1:5173 (same host as Vite config).
 */
import fs from "fs";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, "..");
const envPath = path.join(repoRoot, "ui", ".env.development.local");

function parseDotEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

function tcpCheck(host, port, ms) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port }, () => {
      s.destroy();
      resolve(true);
    });
    s.on("error", () => resolve(false));
    s.setTimeout(ms, () => {
      s.destroy();
      resolve(false);
    });
  });
}

function wsToHostPort(wsUrl) {
  try {
    const u = new URL(wsUrl);
    const host = u.hostname || "127.0.0.1";
    const port =
      u.port ||
      (u.protocol === "wss:" ? "443" : u.protocol === "ws:" ? "80" : "");
    const p = Number.parseInt(port, 10);
    return Number.isFinite(p) ? { host, port: p } : null;
  } catch {
    return null;
  }
}

async function main() {
  let ok = true;
  console.log("[check-dev-backend] Repo:", repoRoot);

  if (!fs.existsSync(envPath)) {
    console.error(
      "[check-dev-backend] FAIL: missing", envPath,
      "\n  Fix: start conductor (npm run dev:conductor), then: npm run dev:env",
    );
    process.exit(1);
  }

  const env = parseDotEnv(fs.readFileSync(envPath, "utf8"));
  const ws = (env.VITE_APP_WS_URL || "").trim();
  const tokRaw = (env.VITE_APP_INTERFACE_TOKEN || "").trim();
  const zome = (env.VITE_ZOME_SIGNING_CREDENTIALS || "").trim();

  if (!ws) {
    console.error("[check-dev-backend] FAIL: VITE_APP_WS_URL empty in .env.development.local");
    ok = false;
  }

  if (!tokRaw) {
    console.error(
      "[check-dev-backend] FAIL: VITE_APP_INTERFACE_TOKEN missing (dev:env mints this)",
    );
    ok = false;
  } else {
    try {
      const arr = JSON.parse(tokRaw);
      if (!Array.isArray(arr) || arr.length < 8) {
        console.error(
          "[check-dev-backend] FAIL: token looks like a placeholder — run npm run dev:env with admin WS reachable",
        );
        ok = false;
      }
    } catch {
      console.error("[check-dev-backend] FAIL: VITE_APP_INTERFACE_TOKEN is not valid JSON array");
      ok = false;
    }
  }

  if (!zome) {
    console.error(
      "[check-dev-backend] FAIL: VITE_ZOME_SIGNING_CREDENTIALS missing — browser zome calls will fail after WS auth",
    );
    ok = false;
  } else {
    try {
      const o = JSON.parse(zome);
      if (!o.cellId0 || !o.cellId1) {
        console.error("[check-dev-backend] FAIL: signing bundle missing cellId0/cellId1");
        ok = false;
      }
    } catch {
      console.error("[check-dev-backend] FAIL: VITE_ZOME_SIGNING_CREDENTIALS is not valid JSON");
      ok = false;
    }
  }

  if (!ok) {
    console.error("\n[check-dev-backend] Run: npm run dev:env  (conductor must be up on admin port, default 4444)");
    process.exit(1);
  }

  const hp = wsToHostPort(ws);
  if (!hp) {
    console.error("[check-dev-backend] FAIL: bad VITE_APP_WS_URL:", ws);
    process.exit(1);
  }

  const open = await tcpCheck(hp.host, hp.port, 2500);
  if (!open) {
    console.error(
      `[check-dev-backend] FAIL: nothing listening on ${hp.host}:${hp.port} (app WebSocket)`,
      "\n  Fix: npm run dev:conductor  OR  if conductor uses another port, re-run npm run dev:env",
    );
    process.exit(1);
  }
  console.log(`[check-dev-backend] OK: TCP ${hp.host}:${hp.port} (app WS target) reachable`);

  const adminUrl = process.env.COVENANT_ADMIN_WS_URL || "ws://127.0.0.1:4444";
  try {
    const { AdminWebsocket, AppStatusFilter } = await import("@holochain/client");
    const u = new URL(adminUrl);
    const origin =
      process.env.COVENANT_ADMIN_WS_ORIGIN?.trim() ||
      (u.hostname === "127.0.0.1" || u.hostname === "localhost"
        ? `http://${u.hostname}`
        : `${u.protocol === "wss:" ? "https:" : "http:"}//${u.host}`);
    const admin = await AdminWebsocket.connect({
      url: u,
      wsClientOptions: { headers: { Origin: origin } },
    });
    const apps = await admin.listApps({
      status_filter: AppStatusFilter.Enabled,
    });
    const ifaces = await admin.listAppInterfaces();
    console.log(
      "[check-dev-backend] OK: admin WS — enabled apps:",
      apps.length,
      " app interfaces:",
      ifaces.length,
    );
    if (!ifaces.length) {
      console.warn(
        "[check-dev-backend] WARN: no app interfaces — dev:env should attach one; Connect may still fail",
      );
    }
  } catch (e) {
    console.warn(
      "[check-dev-backend] WARN: admin check skipped/failed:",
      e instanceof Error ? e.message : e,
      "\n  (If app port is open, you can still try Connect — admin only needed for dev:env)",
    );
  }

  console.log(
    "\n[check-dev-backend] Next: npm run dev  then open http://127.0.0.1:5173",
    "\n  Restart Vite after changing .env.development.local.",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

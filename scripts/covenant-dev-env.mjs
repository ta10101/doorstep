/**
 * Connects to the Admin WebSocket, finds an enabled Covenant app, ensures an app
 * interface, mints an app auth token, and writes ui/.env.development.local.
 *
 *   COVENANT_ADMIN_WS_URL=ws://127.0.0.1:4444     (optional; use Edge admin URL for Phase B)
 *   COVENANT_ADMIN_WS_ORIGIN=http://127.0.0.1     (optional; Holochain admin rejects WS without Origin)
 *   COVENANT_INSTALLED_APP_ID=my-app              (optional; else first enabled / name match)
 *   COVENANT_PUBLIC_APP_WS_URL=wss://host/appws   (optional; else ws://127.0.0.1:<port>)
 *   COVENANT_PUBLIC_APP_WS_URL_HELPER=wss://host/ws2 (optional; dual demo when helper uses another published port)
 *   COVENANT_ALLOWED_ORIGINS=https://mysite.com   (optional; default * — tighten for production)
 *   COVENANT_NO_LOCAL_VITE_ORIGINS=1               (optional; skip auto-adding Vite dev origins below)
 *   COVENANT_INCLUDE_VITE_ORIGINS=1                (optional; merge Vite origins even without wss public URL)
 *   COVENANT_APP_INTERFACE_PORT=8899             (optional; only when attaching a new interface — pin port for docker publish + nginx)
 *   COVENANT_APP_INTERFACE_PORT_HELPER=43142     (optional; dual demo — second app interface port)
 *   COVENANT_DUAL_DEMO=1                          (optional; need-help + helper: two installed apps, four VITE_DEMO_* vars)
 *   COVENANT_INSTALLED_APP_ID_NEEDHELP            (optional; dual — default first covenant::)
 *   COVENANT_INSTALLED_APP_ID_HELPER              (optional; dual — default covenant_demo_helper::)
 *   COVENANT_TOKEN_EXPIRY_SECONDS=86400          (optional)
 *   COVENANT_APP_TOKEN_SINGLE_USE=1              (optional; default off — Holochain defaults single-use tokens which break browser refresh)
 *   COVENANT_ENV_OUT=path/to/.env.local           (optional; default ui/.env.development.local)
 *   COVENANT_CELL_ROLE=covenant                   (optional; role name for provisioned cell — zome signing grant)
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, "..");
const outFile =
  process.env.COVENANT_ENV_OUT?.trim() ||
  path.join(repoRoot, "ui", ".env.development.local");

const { AdminWebsocket, AppStatusFilter, CellType, generateSigningKeyPair } =
  await import("@holochain/client");

const adminUrl =
  process.env.COVENANT_ADMIN_WS_URL || "ws://127.0.0.1:4444";
const preferredId = process.env.COVENANT_INSTALLED_APP_ID?.trim();
const publicAppWs = process.env.COVENANT_PUBLIC_APP_WS_URL?.trim();
const publicAppWsHelper = process.env.COVENANT_PUBLIC_APP_WS_URL_HELPER?.trim();
let allowedOrigins =
  process.env.COVENANT_ALLOWED_ORIGINS?.trim() || "*";
if (
  allowedOrigins !== "*" &&
  process.env.COVENANT_NO_LOCAL_VITE_ORIGINS !== "1" &&
  (publicAppWs?.startsWith("wss:") ||
    process.env.COVENANT_INCLUDE_VITE_ORIGINS === "1")
) {
  const set = new Set(
    allowedOrigins.split(",").map((s) => s.trim()).filter(Boolean),
  );
  for (const o of ["http://127.0.0.1:5173", "http://localhost:5173"]) {
    set.add(o);
  }
  allowedOrigins = [...set].join(",");
}
const tokenExpiry = Math.max(
  60,
  Number.parseInt(process.env.COVENANT_TOKEN_EXPIRY_SECONDS || "86400", 10) ||
    86_400,
);
const pinnedPortRaw = process.env.COVENANT_APP_INTERFACE_PORT?.trim();
const pinnedPort =
  pinnedPortRaw !== undefined && pinnedPortRaw !== ""
    ? Number.parseInt(pinnedPortRaw, 10)
    : NaN;
const pinnedPortHelperRaw =
  process.env.COVENANT_APP_INTERFACE_PORT_HELPER?.trim();
const pinnedPortHelper =
  pinnedPortHelperRaw !== undefined && pinnedPortHelperRaw !== ""
    ? Number.parseInt(pinnedPortHelperRaw, 10)
    : NaN;

function adminOriginForWsUrl(u) {
  const parsed = typeof u === "string" ? new URL(u) : u;
  if (process.env.COVENANT_ADMIN_WS_ORIGIN?.trim()) {
    return process.env.COVENANT_ADMIN_WS_ORIGIN.trim();
  }
  if (
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "[::1]"
  ) {
    return `http://${parsed.hostname}`;
  }
  return `${parsed.protocol === "wss:" ? "https:" : "http:"}//${parsed.host}`;
}

async function issueAppAuthToken(admin, { installed_app_id, expiry_seconds, single_use }) {
  const response = await admin.client.request({
    type: "issue_app_authentication_token",
    value: {
      installed_app_id,
      expiry_seconds,
      single_use,
    },
  });
  if (response.type === "error") {
    const detail = response.value?.value ?? JSON.stringify(response.value);
    throw new Error(
      `issue_app_authentication_token: ${response.value?.type ?? "error"}: ${detail}`,
    );
  }
  const tok = response.value?.token;
  if (!Array.isArray(tok)) {
    throw new Error(
      `issue_app_authentication_token: unexpected response ${JSON.stringify(response)}`,
    );
  }
  return tok;
}

function signingJsonForApp(app) {
  const cellRole = process.env.COVENANT_CELL_ROLE?.trim() || "covenant";
  const roleCells = app.cell_info?.[cellRole];
  const provisioned = roleCells?.find((c) => c.type === CellType.Provisioned);
  if (!provisioned) {
    throw new Error(
      `[covenant-dev-env] No provisioned cell for role "${cellRole}" on ${app.installed_app_id}.`,
    );
  }
  const cellId = provisioned.value.cell_id;
  return { cellId, appId: app.installed_app_id };
}

async function grantSigningAndMintToken(admin, app, pinnedPortIn) {
  const { cellId, appId } = signingJsonForApp(app);
  const agentPubKey = cellId[1];
  const [keyPair, signingKey] = await generateSigningKeyPair(agentPubKey);
  const capSecret = await admin.grantSigningKey(
    cellId,
    { type: "all" },
    signingKey,
  );
  const signingBundle = {
    cellId0: Array.from(cellId[0]),
    cellId1: Array.from(cellId[1]),
    capSecret: Array.from(capSecret),
    signingKey: Array.from(signingKey),
    keyPairPublic: Array.from(keyPair.publicKey),
    keyPairPrivate: Array.from(keyPair.privateKey),
  };
  const signingJson = JSON.stringify(signingBundle);

  const interfaces = await admin.listAppInterfaces();
  let port;
  const bound = interfaces.find((i) => i.installed_app_id === appId);
  if (bound) {
    port = bound.port;
    if (Number.isFinite(pinnedPortIn) && pinnedPortIn !== port) {
      console.warn(
        `[covenant-dev-env] ${appId}: interface already on port ${port}; ignoring requested pin ${pinnedPortIn}.`,
      );
    }
    if (
      publicAppWs?.startsWith("wss:") &&
      allowedOrigins !== "*" &&
      process.env.COVENANT_NO_LOCAL_VITE_ORIGINS !== "1"
    ) {
      console.warn(
        "[covenant-dev-env] App interface already exists — allowed_origins are not updated by this script.",
      );
    }
  } else {
    const attach = {
      allowed_origins: allowedOrigins,
      installed_app_id: appId,
    };
    if (Number.isFinite(pinnedPortIn)) {
      attach.port = pinnedPortIn;
    }
    const res = await admin.attachAppInterface(attach);
    port = res.port;
  }

  const tokenSingleUse = process.env.COVENANT_APP_TOKEN_SINGLE_USE === "1";
  const token = await issueAppAuthToken(admin, {
    installed_app_id: appId,
    expiry_seconds: tokenExpiry,
    single_use: tokenSingleUse,
  });

  return { signingJson, tokenJson: JSON.stringify(token), port, appId };
}

function resolveAppWsUrl(role, port, portOther) {
  const wss = publicAppWs?.startsWith("wss:");
  if (wss) {
    if (role === "needhelp") return publicAppWs;
    const h = publicAppWsHelper;
    if (h) return h;
    if (port === portOther) return publicAppWs;
    throw new Error(
      "[covenant-dev-env] Dual + wss: set COVENANT_PUBLIC_APP_WS_URL_HELPER (second Traefik route + bridge to helper app port), or use local ws:// without wss.",
    );
  }
  return `ws://127.0.0.1:${port}`;
}

function pickDualApps(apps) {
  const idN = process.env.COVENANT_INSTALLED_APP_ID_NEEDHELP?.trim();
  const idH = process.env.COVENANT_INSTALLED_APP_ID_HELPER?.trim();
  let appN = idN ? apps.find((a) => a.installed_app_id === idN) : null;
  let appH = idH ? apps.find((a) => a.installed_app_id === idH) : null;
  if (idN && !appN) {
    console.error(`[covenant-dev-env] COVENANT_INSTALLED_APP_ID_NEEDHELP not found: ${idN}`);
    process.exit(1);
  }
  if (idH && !appH) {
    console.error(`[covenant-dev-env] COVENANT_INSTALLED_APP_ID_HELPER not found: ${idH}`);
    process.exit(1);
  }
  if (!appN) {
    appN = apps.find((a) =>
      String(a.installed_app_id).startsWith("covenant::"),
    );
  }
  if (!appH) {
    appH = apps.find((a) =>
      String(a.installed_app_id).startsWith("covenant_demo_helper::"),
    );
  }
  return { appN, appH };
}

async function mainDual(admin, apps) {
  const { appN, appH } = pickDualApps(apps);
  if (!appN || !appH) {
    console.error(
      "[covenant-dev-env] Dual demo needs two enabled apps: covenant::… (need-help) and covenant_demo_helper::… (helper). " +
        "Install preset covenant, then covenant_demo_helper on the edge API, or set COVENANT_INSTALLED_APP_ID_*.",
    );
    process.exit(1);
  }

  console.log("[covenant-dev-env] Dual: need-help", appN.installed_app_id);
  const need = await grantSigningAndMintToken(admin, appN, pinnedPort);
  console.log("[covenant-dev-env] Dual: helper", appH.installed_app_id);
  const help = await grantSigningAndMintToken(admin, appH, pinnedPortHelper);

  const urlN = resolveAppWsUrl("needhelp", need.port, help.port);
  const urlH = resolveAppWsUrl("helper", help.port, need.port);

  const lines = [
    "# Generated by npm run dev:env (COVENANT_DUAL_DEMO=1) — do not commit",
    `VITE_APP_WS_URL=${urlN}`,
    `VITE_APP_INTERFACE_TOKEN=${need.tokenJson}`,
    `VITE_ZOME_SIGNING_CREDENTIALS=${need.signingJson}`,
    `VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN=${need.tokenJson}`,
    `VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS=${need.signingJson}`,
    `VITE_DEMO_HELPER_APP_INTERFACE_TOKEN=${help.tokenJson}`,
    `VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS=${help.signingJson}`,
  ];
  if (urlH !== urlN) {
    lines.push(`VITE_DEMO_HELPER_APP_WS_URL=${urlH}`);
  }
  lines.push("");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, lines.join("\n"), "utf8");
  console.log(`[covenant-dev-env] Wrote ${outFile}`);
  console.log(`[covenant-dev-env] Need-help WS: ${urlN} (port ${need.port})`);
  console.log(`[covenant-dev-env] Helper WS: ${urlH} (port ${help.port})`);
  if (urlH !== urlN) {
    console.log(
      "[covenant-dev-env] Two WSS URLs — expose the WSS on a second Traefik/nginx route for the helper port (see edge/vps/traefik-doorstep-social.yml comments).",
    );
  }
  console.log("Next: npm run dev");
}

async function mainSingle(admin, apps) {
  let app = preferredId
    ? apps.find((a) => a.installed_app_id === preferredId)
    : null;
  if (!app && preferredId) {
    console.error(`[covenant-dev-env] App id not found: ${preferredId}`);
    process.exit(1);
  }
  if (!app) {
    app =
      apps.find((a) =>
        String(a.installed_app_id).toLowerCase().includes("covenant"),
      ) ?? apps[0];
  }

  console.log(
    "[covenant-dev-env] Granted zome-call signing key for browser (embedded in VITE_ZOME_SIGNING_CREDENTIALS).",
  );
  const { signingJson, tokenJson, port } = await grantSigningAndMintToken(
    admin,
    app,
    pinnedPort,
  );
  const appWsUrl = publicAppWs || `ws://127.0.0.1:${port}`;
  const body = [
    "# Generated by npm run dev:env — do not commit",
    `VITE_APP_WS_URL=${appWsUrl}`,
    `VITE_APP_INTERFACE_TOKEN=${tokenJson}`,
    `VITE_ZOME_SIGNING_CREDENTIALS=${signingJson}`,
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, body, "utf8");
  console.log(`[covenant-dev-env] Wrote ${outFile}`);
  console.log(`[covenant-dev-env] App WS (conductor port ${port}): ${appWsUrl}`);
  console.log("Next: npm run dev");
}

async function main() {
  const dual = process.env.COVENANT_DUAL_DEMO === "1";
  const parsedAdminUrl = new URL(adminUrl);
  const admin = await AdminWebsocket.connect({
    url: parsedAdminUrl,
    wsClientOptions: {
      headers: { Origin: adminOriginForWsUrl(parsedAdminUrl) },
    },
  });

  const apps = await admin.listApps({
    status_filter: AppStatusFilter.Enabled,
  });
  if (!apps.length) {
    console.error("[covenant-dev-env] No enabled apps. Install and enable Covenant first.");
    process.exit(1);
  }

  try {
    if (dual) await mainDual(admin, apps);
    else await mainSingle(admin, apps);
  } finally {
    await admin.client.close(1000).catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

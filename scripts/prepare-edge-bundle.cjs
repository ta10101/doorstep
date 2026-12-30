/**
 * Builds workdir/edge-bundle/: Vite ui/dist + pilot.html + artifacts/doorstep.happ (+ doorstep.webhapp when built)
 *
 * Optional: bake absolute URLs into pilot.html for your Edge host (install-by-URL):
 *   DOORSTEP_EDGE_BASE_URL=https://edge.example.com
 *   DOORSTEP_EDGE_BASE_URL=https://edge.example.com/app   (with path, no trailing slash)
 *
 * Legacy alias: COVENANT_EDGE_* (same keys) still works.
 *
 * Optional public branding:
 *   DOORSTEP_EDGE_DISPLAY_NAME=Doorstep
 *   DOORSTEP_EDGE_SITE_TAG=your-host.example   → <meta name="hosted-at" content="…"> on pilot + main UI
 *
 * Injects a slim footer strip on index.html (version from package.json, pilot link, operator docs).
 * Optional: DOORSTEP_EDGE_OPERATOR_DOCS_URL for pilot copy.
 * Optional: DOORSTEP_EDGE_CLIENT_DOWNLOAD_URL — absolute URL baked into index.html as <meta name="client-download-url"> so the UI “Download app” button can open your release binary without rebuilding with Vite env.
 *
 * Run: npm run edge:bundle
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const appVersion = String(pkg.version || "0.0.0").trim() || "0.0.0";

const URL_OPERATOR_DOCS =
  envFirst(
    "DOORSTEP_EDGE_OPERATOR_DOCS_URL",
    "COVENANT_EDGE_OPERATOR_DOCS_URL",
  ) || "https://github.com/your-org/doorstep/blob/main/docs/EDGE_NODE_QUICKSTART.md";
const dist = path.join(root, "ui", "dist");
const workdir = path.join(root, "workdir");
const out = path.join(workdir, "edge-bundle");
const artifactsOut = path.join(out, "artifacts");
const pilotSrc = path.join(root, "edge", "pilot-index.html");
const legacyStaticFiles = [
  "board.html",
  "neighbourhoods.html",
  "organizer.html",
  "overview.html",
  "recover.html",
  "welcome.html",
  "doorstep.css",
  "ds-static.css",
];

/** First non-empty trimmed value among env keys (Doorstep-prefixed wins over legacy Covenant-prefixed). */
function envFirst(...keys) {
  for (const k of keys) {
    const v = process.env[k];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const s = path.join(src, name);
    const d = path.join(dest, name);
    const st = fs.statSync(s);
    if (st.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(dist)) {
  console.error("[edge-bundle] Missing ui/dist — run: npm run build -w ui");
  process.exit(1);
}
const happ = path.join(workdir, "covenant.happ");
if (!fs.existsSync(happ)) {
  console.error("[edge-bundle] Missing workdir/covenant.happ — run: npm run build:happ");
  process.exit(1);
}

const baseRaw = envFirst("DOORSTEP_EDGE_BASE_URL", "COVENANT_EDGE_BASE_URL");
const base = baseRaw.replace(/\/+$/, "");

const displayNameRaw = (
  envFirst("DOORSTEP_EDGE_DISPLAY_NAME", "COVENANT_EDGE_DISPLAY_NAME") || "Doorstep"
).trim();
const displayName = displayNameRaw || "Doorstep";
const siteTag = envFirst(
  "DOORSTEP_EDGE_SITE_TAG",
  "COVENANT_EDGE_SITE_TAG"
);

const linkApp = base ? `${base}/index.html` : "./index.html";
const linkHapp = base ? `${base}/artifacts/doorstep.happ` : "./artifacts/doorstep.happ";
const linkWebhapp = base
  ? `${base}/artifacts/doorstep.webhapp`
  : "./artifacts/doorstep.webhapp";

const installNote = base
  ? `<div class="box"><p><strong>Edge base URL</strong> (baked into this page): <code>${escapeHtml(base)}</code></p><p class="hint">Deploy the <code>edge-bundle</code> folder so these URLs respond on that host.</p></div>`
  : `<div class="box hint"><p>URLs above are <strong>relative</strong>. Set <code>DOORSTEP_EDGE_BASE_URL</code> when running <code>npm run edge:bundle</code> to generate full links for install-by-URL on your Edge node. (<code>COVENANT_EDGE_BASE_URL</code> is still accepted.)</p></div>`;

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function brandEdgeIndexHtml(indexPath, name, tag) {
  let html = fs.readFileSync(indexPath, "utf8");
  if (tag) {
    const meta = `<meta name="hosted-at" content="${escapeHtml(tag)}">`;
    if (/<meta[^>]*name="viewport"[^>]*>/i.test(html)) {
      html = html.replace(
        /(<meta[^>]*name="viewport"[^>]*>)/i,
        `$1\n${meta}`
      );
    } else {
      html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${meta}`);
    }
  }
  /* ui/index.html defaults to Doorstep; support DOORSTEP_EDGE_DISPLAY_NAME / COVENANT_EDGE_DISPLAY_NAME and legacy Covenant dist. */
  if (name !== "Doorstep") {
    html = html
      .replace(
        /<meta name="description" content="Doorstep —/g,
        `<meta name="description" content="${escapeHtml(name)} —`
      )
      .replace(/<title>Doorstep —/g, `<title>${escapeHtml(name)} —`)
      .replace(
        /<span class="nav-wm">Doorstep<\/span>/g,
        `<span class="nav-wm">${escapeHtml(name)}</span>`
      )
      .replace(
        /<h1 class="brand-title">Doorstep<\/h1>/g,
        `<h1 class="brand-title">${escapeHtml(name)}</h1>`
      )
      .replace(
        /<meta name="description" content="Covenant —/g,
        `<meta name="description" content="${escapeHtml(name)} —`
      )
      .replace(/<title>Covenant —/g, `<title>${escapeHtml(name)} —`)
      .replace(
        /<span class="nav-wm">Covenant<\/span>/g,
        `<span class="nav-wm">${escapeHtml(name)}</span>`
      )
      .replace(
        /<h1 class="brand-title">Covenant<\/h1>/g,
        `<h1 class="brand-title">${escapeHtml(name)}</h1>`
      );
  }
  fs.writeFileSync(indexPath, html, "utf8");
}

/** Optional release URL for the in-app “Download app” control (meta tag read at runtime). */
function injectClientDownloadMeta(indexPath, urlRaw) {
  const u = (urlRaw || "").trim();
  if (!u) return;
  let html = fs.readFileSync(indexPath, "utf8");
  if (/name="client-download-url"/i.test(html)) return;
  const meta = `<meta name="client-download-url" content="${escapeHtml(u)}">`;
  if (/<meta[^>]*name="viewport"[^>]*>/i.test(html)) {
    html = html.replace(
      /(<meta[^>]*name="viewport"[^>]*>)/i,
      `$1\n${meta}`
    );
  } else {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${meta}`);
  }
  fs.writeFileSync(indexPath, html, "utf8");
}

const deploySiteMeta = siteTag
  ? `  <meta name="hosted-at" content="${escapeHtml(siteTag)}">\n`
  : "";

let pilotHtml = fs.readFileSync(pilotSrc, "utf8");
pilotHtml = pilotHtml
  .replace(/\{\{LINK_APP\}\}/g, linkApp)
  .replace(/\{\{LINK_HAPP\}\}/g, linkHapp)
  .replace(/\{\{LINK_WEBHAPP\}\}/g, linkWebhapp)
  .replace(/\{\{INSTALL_NOTE\}\}/g, installNote)
  .replace(/\{\{DISPLAY_NAME\}\}/g, escapeHtml(displayName))
  .replace(/\{\{DEPLOY_SITE_META\}\}/g, deploySiteMeta)
  .replace(/\{\{APP_VERSION\}\}/g, escapeHtml(appVersion))
  .replace(/\{\{URL_OPERATOR_DOCS\}\}/g, escapeHtml(URL_OPERATOR_DOCS));

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(artifactsOut, { recursive: true });
copyDir(dist, out);
for (const file of legacyStaticFiles) {
  fs.rmSync(path.join(out, file), { force: true });
}
brandEdgeIndexHtml(path.join(out, "index.html"), displayName, siteTag);
injectClientDownloadMeta(
  path.join(out, "index.html"),
  envFirst(
    "DOORSTEP_EDGE_CLIENT_DOWNLOAD_URL",
    "COVENANT_EDGE_CLIENT_DOWNLOAD_URL"
  )
);
fs.copyFileSync(happ, path.join(artifactsOut, "doorstep.happ"));
const webhapp = path.join(workdir, "covenant.webhapp");
if (fs.existsSync(webhapp)) {
  fs.copyFileSync(webhapp, path.join(artifactsOut, "doorstep.webhapp"));
}
fs.writeFileSync(path.join(out, "pilot.html"), pilotHtml, "utf8");

console.log("[edge-bundle] Wrote", out);
if (base) {
  console.log("[edge-bundle] Edge base URL (DOORSTEP_EDGE_BASE_URL / COVENANT_EDGE_BASE_URL):", base);
  console.log("[edge-bundle] Install URL (.happ):", linkHapp);
} else {
  console.log(
    "[edge-bundle] Relative links in pilot.html (set DOORSTEP_EDGE_BASE_URL to bake absolute URLs)."
  );
}
if (
  process.env.DOORSTEP_EDGE_DISPLAY_NAME ||
  process.env.COVENANT_EDGE_DISPLAY_NAME
) {
  console.log("[edge-bundle] display name:", displayName);
} else {
  console.log("[edge-bundle] display name (default):", displayName);
}
if (siteTag) {
  console.log("[edge-bundle] hosted-at site tag:", siteTag);
}
console.log("[edge-bundle] Deploy this folder as the static site root (see docs/EDGE_NODE_QUICKSTART.md).");

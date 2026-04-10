const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { getHcExecutable } = require("./hc-bin.cjs");

const root = path.join(__dirname, "..");
const workdir = path.join(root, "workdir");
const zip = path.join(workdir, "covenant_ui.zip");
const happ = path.join(workdir, "covenant.happ");
const manifest = path.join(workdir, "web-happ.yaml");

for (const [label, p] of [
  ["covenant_ui.zip", zip],
  ["covenant.happ", happ],
  ["web-happ.yaml", manifest],
]) {
  if (!fs.existsSync(p)) {
    console.error(`Missing ${label} at ${p}`);
    process.exit(1);
  }
}

const hcBin = getHcExecutable();
const r = spawnSync(hcBin, ["web-app", "pack", workdir], {
  stdio: "inherit",
  cwd: root,
  shell: process.platform === "win32",
  env: process.env,
});

process.exit(r.status === null ? 1 : r.status);

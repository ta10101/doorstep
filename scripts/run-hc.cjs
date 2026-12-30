#!/usr/bin/env node
const { spawnSync } = require("child_process");
const { getHcExecutable } = require("./hc-bin.cjs");

const hc = getHcExecutable();
const args = process.argv.slice(2);
const r = spawnSync(hc, args, {
  stdio: "inherit",
  cwd: process.cwd(),
  env: process.env,
  windowsHide: true,
});

if (r.error) {
  if (r.error.code === "ENOENT") {
    console.error(
      "Holochain CLI (hc) not found. Install hc for Holochain 0.7, or set HC_BIN to the full path to hc/hc.exe.",
    );
    console.error("See https://developer.holochain.org/get-started/");
  } else {
    console.error(r.error.message || String(r.error));
  }
  process.exit(1);
}

process.exit(r.status === null ? 1 : r.status);

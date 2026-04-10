#!/usr/bin/env node
/**
 * Run `cargo` from the repo root. On Windows, if `cargo` is not on PATH, delegate to WSL
 * (typical when Rust is only installed inside Ubuntu via rustup).
 */
"use strict";

const { spawnSync } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);

function cargoOnPath() {
  const r = spawnSync("cargo", ["--version"], {
    encoding: "utf8",
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return !r.error && r.status === 0;
}

/** C:\foo\bar -> /mnt/c/foo/bar */
function toWslPath(winPath) {
  const norm = path.resolve(winPath);
  const m = norm.match(/^([a-zA-Z]):[\\/](.*)$/);
  if (!m) {
    return norm.replace(/\\/g, "/");
  }
  const drive = m[1].toLowerCase();
  const rest = m[2].replace(/\\/g, "/");
  return `/mnt/${drive}/${rest}`;
}

/** Safe single-quoted fragment for bash -lc (POSIX: end quote, \\', reopen). */
function shellSingleQuote(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

if (cargoOnPath()) {
  const r = spawnSync("cargo", args, {
    stdio: "inherit",
    cwd: root,
    env: process.env,
  });
  process.exit(r.status === null ? 1 : r.status);
}

if (process.platform !== "win32") {
  console.error("cargo-run: cargo not found on PATH and not on Windows/WSL fallback.");
  process.exit(1);
}

const wslRoot = toWslPath(root);
const rf = process.env.RUSTFLAGS || "";
const parts = [`cd ${shellSingleQuote(wslRoot)}`];
if (rf) {
  parts.push(`export RUSTFLAGS=${shellSingleQuote(rf)}`);
}
parts.push(`cargo ${args.map(shellSingleQuote).join(" ")}`);
const bashCmd = parts.join(" && ");

const r = spawnSync("wsl", ["-e", "bash", "-lc", bashCmd], {
  stdio: "inherit",
  cwd: root,
  env: process.env,
});

if (r.error) {
  console.error(
    "cargo-run: WSL failed. Install Rust in WSL (rustup) or add Windows cargo to PATH.",
  );
  console.error(r.error.message);
  process.exit(1);
}

process.exit(r.status === null ? 1 : r.status);

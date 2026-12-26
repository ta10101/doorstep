// Resolve the Holochain CLI binary for Covenant builds.
// WSL: Linux hc on PATH, else Windows hc.exe under each user's AppData\Local\Holochain\bin.
// Windows: LOCALAPPDATA Holochain install, else where hc.
// Override: HC_BIN or COVENANT_HC (full path to hc or hc.exe).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const REQUIRED_HC_LINE = "0.7.";

function isWSL() {
  try {
    return /microsoft/i.test(fs.readFileSync("/proc/version", "utf8"));
  } catch {
    return false;
  }
}

function findWindowsHcExeUnderMntC() {
  const usersRoot = "/mnt/c/Users";
  if (!fs.existsSync(usersRoot)) return null;
  const candidates = [];
  for (const name of fs.readdirSync(usersRoot)) {
    if (
      name === "Public" ||
      name === "Default" ||
      name === "Default User" ||
      name === "All Users"
    ) {
      continue;
    }
    const full = path.join(usersRoot, name);
    let st;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }
    if (!st.isDirectory()) continue;
    const exe = path.join(
      full,
      "AppData",
      "Local",
      "Holochain",
      "bin",
      "hc.exe",
    );
    if (fs.existsSync(exe)) candidates.push(exe);
  }
  const prefer = process.env.COVENANT_WINDOWS_USER;
  if (prefer) {
    const hit = candidates.find((c) =>
      c.includes(`${path.sep}${prefer}${path.sep}`),
    );
    if (hit) return hit;
  }
  candidates.sort();
  return candidates[0] || null;
}

function unixWhichHc() {
  const r = spawnSync("sh", ["-c", "command -v hc"], {
    encoding: "utf8",
    shell: false,
  });
  if (r.status !== 0) return null;
  const p = (r.stdout || "").trim();
  return p || null;
}

function windowsWhereHc() {
  const r = spawnSync("where", ["hc"], {
    encoding: "utf8",
    shell: true,
  });
  if (r.status !== 0) return null;
  const line = (r.stdout || "").trim().split(/\r?\n/)[0];
  return line || null;
}

function resolveHc() {
  const fromEnv = process.env.HC_BIN || process.env.COVENANT_HC;
  if (fromEnv && fs.existsSync(fromEnv)) return path.normalize(fromEnv);

  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA;
    if (local) {
      const p = path.join(local, "Holochain", "bin", "hc.exe");
      if (fs.existsSync(p)) return p;
    }
    const w = windowsWhereHc();
    if (w) return w.trim();
    return "hc";
  }

  const unixHc = unixWhichHc();
  if (unixHc) return unixHc;

  if (process.platform === "linux" && isWSL()) {
    const wsl = findWindowsHcExeUnderMntC();
    if (wsl) return wsl;
  }

  return "hc";
}

/** An hc from another Holochain line packs bundles the conductor cannot read, so stop early. */
function getHcExecutable() {
  const hc = resolveHc();
  const r = spawnSync(hc, ["--version"], { encoding: "utf8", windowsHide: true });
  const version = /\d+\.\d+\.\S+/.exec(r.stdout || "")?.[0];
  if (version && !version.startsWith(REQUIRED_HC_LINE)) {
    console.error(
      `[covenant] ${hc} is version ${version}, but this project needs ${REQUIRED_HC_LINE}x. Install a matching hc, or set HC_BIN to its full path.`,
    );
    process.exit(1);
  }
  return hc;
}

module.exports = { getHcExecutable, isWSL };

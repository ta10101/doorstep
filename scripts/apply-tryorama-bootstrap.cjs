#!/usr/bin/env node
/**
 * Tryorama spawns `kitsune2-bootstrap-srv` by default. This flake omits Holonix bootstrap-srv
 * (often fails to build); point conductors at Holochain’s public dev-test bootstrap instead.
 *
 * Set COVENANT_SKIP_TRYORAMA_BOOTSTRAP=1 before `npm install` to leave Tryorama untouched
 * (then put a working `kitsune2-bootstrap-srv` on PATH yourself).
 */
"use strict";

const fs = require("fs");
const path = require("path");

if (process.env.COVENANT_SKIP_TRYORAMA_BOOTSTRAP === "1") {
  process.exit(0);
}

const scenarioJs = path.join(
  __dirname,
  "..",
  "node_modules",
  "@holochain-open-dev",
  "tryorama",
  "lib",
  "scenario.js",
);

if (!fs.existsSync(scenarioJs)) {
  process.exit(0);
}

let s = fs.readFileSync(scenarioJs, "utf8");

if (s.includes("covenant-dev-bootstrap")) {
  process.exit(0);
}

const vanilla = `    async ensureLocalServices() {
        if (this.disableLocalServices) {
            this.bootstrapServerUrl = new URL("https://BAD_URL");
            this.signalingServerUrl = new URL("wss://BAD_URL");
        }
        if (!this.serviceProcess) {
            ({
                servicesProcess: this.serviceProcess,
                bootstrapServerUrl: this.bootstrapServerUrl,
                signalingServerUrl: this.signalingServerUrl,
            } = await runLocalServices());
        }
    }`;

const patched = `    async ensureLocalServices() {
        // covenant-dev-bootstrap: Holochain dev-test URLs (no local kitsune2-bootstrap-srv)
        if (this.serviceProcess) {
            return;
        }
        if (this.disableLocalServices) {
            this.bootstrapServerUrl = new URL("https://BAD_URL");
            this.signalingServerUrl = new URL("wss://BAD_URL");
        }
        else {
            this.bootstrapServerUrl = new URL(
                "https://dev-test-bootstrap2.holochain.org/",
            );
            this.signalingServerUrl = new URL(
                "wss://dev-test-bootstrap2.holochain.org/",
            );
        }
        const closeListeners = [];
        this.serviceProcess = {
            pid: 1,
            stdout: { removeAllListeners: () => {} },
            stderr: { removeAllListeners: () => {} },
            addListener: (event, cb) => {
                if (event === "close")
                    closeListeners.push(cb);
            },
            removeAllListeners: () => {
                closeListeners.length = 0;
            },
            kill: () => {
                const cbs = closeListeners.splice(0, closeListeners.length);
                for (const cb of cbs)
                    cb(0);
            },
        };
    }`;

if (!s.includes(vanilla)) {
  console.warn(
    "[covenant] apply-tryorama-bootstrap: expected Tryorama ensureLocalServices block not found; skip (wrong @holochain-open-dev/tryorama version?)",
  );
  process.exit(0);
}

fs.writeFileSync(scenarioJs, s.replace(vanilla, patched));
console.log("[covenant] Tryorama scenario.js → dev-test bootstrap (covenant-dev-bootstrap)");

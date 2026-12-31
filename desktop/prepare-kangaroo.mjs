// Puts Doorstep into a clone of holochain/kangaroo-electron, before `yarn build`.
//
//   node desktop/prepare-kangaroo.mjs <kangaroo folder>
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const kangaroo = process.argv[2];
if (!kangaroo) throw new Error("Usage: node desktop/prepare-kangaroo.mjs <kangaroo folder>");
const here = import.meta.dirname;

copyFileSync(join(here, "covenant.webhapp"), join(kangaroo, "pouch", "covenant.webhapp"));
copyFileSync(join(here, "kangaroo.config.covenant.ts"), join(kangaroo, "kangaroo.config.ts"));

// Holochain needs a Microsoft library that not every Windows computer has. Windows looks for it next
// to the file that needs it: Holochain and Lair in resources/bins, and one of the app's own modules.
if (process.platform === "win32") {
  const name = "vcruntime140.dll";
  const library = join(process.env.SystemRoot, "System32", name);
  const bins = join(kangaroo, "resources", "bins");
  mkdirSync(bins, { recursive: true });
  copyFileSync(library, join(bins, name));

  const template = join(kangaroo, "templates", "electron-builder-template.yml");
  const settings = readFileSync(template, "utf8").replaceAll("\r\n", "\n");
  if (!settings.includes(name)) {
    if (settings.split("\nwin:\n").length !== 2) {
      throw new Error("Kangaroo has changed: expected win: once in electron-builder-template.yml");
    }
    const module = "node_modules/@holochain/hc-spin-rust-utils-win32-x64-msvc";
    const to = `resources/app.asar.unpacked/${module}/${name}`;
    const extra = `  extraFiles:\n    - from: resources/bins/${name}\n      to: '${to}'\n`;
    writeFileSync(template, settings.replace("\nwin:\n", `\nwin:\n${extra}`));
  }
}

// Update the zome functions of an existing install each time the app starts.
const main = join(kangaroo, "src", "main");
copyFileSync(join(here, "updateFunctions.ts"), join(main, "updateFunctions.ts"));
writeFileSync(join(main, "blake2b.d.ts"), "declare module '@bitgo/blake2b';\n");

const launch = join(main, "launch.ts");
let code = readFileSync(launch, "utf8").replaceAll("\r\n", "\n"); // Git on Windows
if (!code.includes("updateFunctions")) {
  for (const [old, extra] of [
    ["import {\n  HAPP_APP_ID,\n", "  HAPP_PATH,\n"],
    [
      "import { HolochainManager } from './holochainManager';\n",
      "import { updateFunctions } from './updateFunctions';\n",
    ],
    [
      "  await holochainManager.installHappIfNecessary(runOptions.networkSeed);\n",
      "  await updateFunctions(holochainManager.adminWebsocket, HAPP_APP_ID, HAPP_PATH);\n",
    ],
  ]) {
    if (code.split(old).length !== 2) {
      throw new Error(`Kangaroo has changed: expected this once in launch.ts:\n${old}`);
    }
    code = code.replace(old, old + extra);
  }
  writeFileSync(launch, code);
}

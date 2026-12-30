// Uses the built desktop app like a new user would: set up, connect, create a neighborhood, post,
// restart, and find it all again. With --other it also waits for the post of a second computer
// that runs this script at the same time with the same --seed. With --old it does the first part in
// an older version of the app, and checks that the new one takes over its data and updates it.
//
//   node desktop/try-app.mjs <app executable> --seed <name> --me <name> [--other <name>]
//     [--old <executable of an older version>]
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    seed: { type: "string" },
    me: { type: "string" },
    other: { type: "string" },
    old: { type: "string" },
  },
});
const [executable] = positionals;
const { seed, me, other, old } = values;
if (!executable || !seed || !me) throw new Error("Usage: see the top of this file");

const WINDOWS = process.platform === "win32";
const OUT = "try-output";
mkdirSync(OUT, { recursive: true });
const log = createWriteStream(`${OUT}/app.log`);
let output = "";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Repeats `check` until it returns something truthy. Errors count as "not yet". */
async function until(what, seconds, check) {
  const start = Date.now();
  let last;
  while (Date.now() - start < seconds * 1000) {
    try {
      last = await check();
      if (last) {
        console.log(`ok   ${what} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
        return last;
      }
    } catch (error) {
      last = error.message;
    }
    await sleep(400);
  }
  throw new Error(`${what}: not within ${seconds} s (last: ${last})`);
}

/** Runs code in the app's main process through the Node inspector. */
async function inMain(code) {
  const [target] = await (await fetch("http://127.0.0.1:9229/json/list")).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const reply = await new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error("the app did not answer")), 30_000).unref();
    ws.onerror = () => reject(new Error("inspector connection failed"));
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression: `(async () => {
              const { BrowserWindow } = process.mainModule.require("electron");
              const win = BrowserWindow.getAllWindows()[0];
              // Windows pauses pages behind other windows, and dialogs then never finish closing.
              win?.webContents.setBackgroundThrottling(false);
              ${code}
            })()`,
            awaitPromise: true,
            returnByValue: true,
          },
        }),
      );
    ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.id === 1) resolve(data.result);
    };
  }).finally(() => ws.close());
  if (reply.exceptionDetails) {
    throw new Error(reply.exceptionDetails.exception?.description ?? "error in the app");
  }
  return reply.result.value;
}

const inPage = (code) =>
  inMain(`return win.webContents.executeJavaScript(${JSON.stringify(`(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const text = () => document.body.innerText;
    const dialog = () => document.querySelector("[role=dialog]");
    const button = (label, root = document) =>
      [...root.querySelectorAll("button")].filter((b) => b.innerText.trim() === label).pop();
    const fill = (element, value) => {
      const type = element.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
      Object.getOwnPropertyDescriptor(type.prototype, "value").set.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    };
    ${code}
  })()`)}, true)`);

async function screenshot(name) {
  const png = await inMain(
    `return (await win.webContents.capturePage()).toPNG().toString("base64")`,
  );
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(png, "base64"));
}

async function start(program = executable) {
  output = "";
  const app = spawn(
    program,
    ["--profile", "try", "--network-seed", seed, "--print-holochain-logs"],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  app.stdout.pipe(log, { end: false });
  app.stderr.pipe(log, { end: false });
  app.stdout.on("data", (data) => (output += data));
  app.exited = new Promise((resolve) => app.once("exit", resolve));
  process.once("exit", () => kill(app));
  await sleep(4000);
  if (app.exitCode !== null) throw new Error(`the app stopped with code ${app.exitCode}`);
  if (WINDOWS) process._debugProcess(app.pid); // opens the inspector
  else app.kill("SIGUSR1");
  await until("app window is open", 60, () => inMain("return !!win"));
  return app;
}

const boardIsOpen = () => inPage(`return text().includes("Neighborhood Board")`);
const connect = () =>
  until("connected", 60, () =>
    inPage(`button("Connect as me")?.click(); await wait(500);
      return /CONNECTION\\s+Connected/.test(text())`),
  );

/** Windows has no signals: killing only the app would leave its Holochain running. */
function kill(app) {
  if (!WINDOWS) app.kill();
  else if (app.exitCode === null) spawnSync("taskkill", ["/pid", String(app.pid), "/t", "/f"]);
}

/** Quits like a user does, so that Windows also closes Holochain properly. */
async function quit(app) {
  if (WINDOWS) await inMain('setTimeout(() => process.mainModule.require("electron").app.quit(), 200)');
  else app.kill();
  await Promise.race([app.exited, sleep(15_000)]);
  if (WINDOWS && app.exitCode === null) throw new Error("the app did not quit");
}

/** Closes the app and opens the given version on the same data. */
async function restart(app, what) {
  await quit(app);
  app = await start();
  await until(`board opens after ${what}`, 90, boardIsOpen);
  await connect();
  await until(`own post survived ${what}`, 30, () =>
    inPage(`button("All neighborhoods")?.click(); await wait(500);
      return text().includes("Post from ${me}")`),
  );
  return app;
}

const UPDATED = "Zome functions updated.";

async function main() {
  let app = await start(old);
  await until("setup without password", 60, () =>
    inPage(`const b = document.getElementById("without-password-btn"); b?.click(); return !!b`),
  );
  await until("board opens", 90, boardIsOpen);
  await inPage(`fill(document.getElementById("nickname"), "Tester ${me}"); await wait(300)`);
  await connect();

  await inPage(`button("New neighborhood").click(); await wait(600);
    const [name, area] = dialog().querySelectorAll("input");
    fill(name, "Street ${me}"); fill(area, "North"); await wait(300);
    button("Create neighborhood", dialog()).click()`);
  await until("neighborhood created", 30, () => inPage(`return !dialog()`));

  await inPage(`button("New Post").click(); await wait(600);
    const inputs = dialog().querySelectorAll("input");
    fill(inputs[0], "North"); fill(inputs[3], "Post from ${me}");
    fill(dialog().querySelector("textarea"), "Test"); await wait(300);
    button("Post", dialog()).click()`);
  await until("own post is on the board", 30, () =>
    inPage(`return !dialog() && text().includes("Post from ${me}")`),
  );
  await screenshot("board");

  if (old) {
    app = await restart(app, "the update");
    await until("functions were updated", 5, () => output.includes(UPDATED));
  }

  if (other) {
    // Its neighborhood reaches the picker by itself; its posts show under "All neighborhoods".
    await until(`post from the other computer (${other}) arrives`, 300, () =>
      inPage(`button("All neighborhoods")?.click(); await wait(500);
        return text().includes("Post from ${other}")`),
    );
    // With --old the post can be from before the other computer's update, and the name from after.
    await until(`name of the other user (Tester ${other}) shows`, 300, () =>
      inPage(`return text().includes("Tester ${other}")`),
    );
    await screenshot("other");
    await sleep(180_000); // stay online so the other computer gets ours too
  }

  app = await restart(app, "a restart");
  if (output.includes(UPDATED)) throw new Error("the functions were updated twice");
  await screenshot("after-restart");
  await quit(app);
}

try {
  await main();
  process.exit(0);
} catch (error) {
  console.error(`FAIL ${error.message}`);
  await screenshot("failure").catch(() => {});
  process.exit(1);
}

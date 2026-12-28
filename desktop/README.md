# Covenant desktop (Unyt-style Kangaroo shell)

This matches the pattern used by projects like **Unyt**: ship **Holochain + Lair + your UI** as one **Electron** app via **[holochain/kangaroo-electron](https://github.com/holochain/kangaroo-electron)** (`main-0.7` for Holochain **0.7**).

Kangaroo loads your **`.webhapp`** from its `pouch/` folder, starts the embedded conductor, and **injects** `window.__HC_LAUNCHER_ENV__` (app port + **app auth token**) into the bundled UI. Ship a real UI zip inside the webhapp; the repo’s default pack uses a **stub** HTML shell unless you replace it.

Before shipping: set a unique **`appId`** in `kangaroo.config.covenant.ts` (reverse-DNS). See **`../docs/PORTABLE_INSTALL.md`** for fork-specific settings and what never belongs in git.

## 1. Build `workdir/covenant.webhapp` (canonical pilot artifact)

This **`.webhapp`** is the **primary** file to ship to neighbors using Kangaroo (UI + hApp, Holochain **0.7** line). Browser-only pilots use the hosted UI + ticket instead — see root **README** and **`docs/PORTABLE_INSTALL.md`**.

From the **Covenant repo root**, with **`hc` on your PATH** (e.g. `nix develop`):

```bash
npm install
npm run build:webhapp
```

This runs: zomes → `covenant.happ` → **`npm run build -w ui`** → `covenant_ui.zip` from **`ui/dist`** → `hc web-app pack` → **`workdir/covenant.webhapp`**.

Replace **`ui/public/icon.png`** with a real **≥256×256** icon before releases (a cyan placeholder is generated once if missing).

## 2. Clone Kangaroo (Electron) for 0.7

```bash
git clone --depth 1 -b main-0.7 https://github.com/holochain/kangaroo-electron.git covenant-kangaroo
cd covenant-kangaroo
yarn install
yarn setup
```

## 3. Point Kangaroo at Covenant

1. Copy **`workdir/covenant.webhapp`** from the Covenant repo into **`pouch/`** here (next to any `.gitkeep`), e.g.  
   `cp /path/to/Covenant/workdir/covenant.webhapp pouch/`

2. Replace **`kangaroo.config.ts`** in the Kangaroo clone with **`desktop/kangaroo.config.covenant.ts`** from the Covenant repo (copy the file and rename it to `kangaroo.config.ts`), **or** merge: set **`appId`**, **`productName`**, **`version`**, and keep **`bins`** in sync with your Holonix `hc` / Holochain patch if needed.

3. **`autoUpdates`**: the sample sets **`false`** so the app does not look for upstream Kangaroo releases. Turn on only if you run your own release feed.

## 4. Run and ship

```bash
yarn dev
```

Platform builds: `yarn build:linux`, `yarn build:win`, `yarn build:mac-arm64`, `yarn build:mac-x64`. Each one has to run on its own platform.

On Linux the result is an AppImage and a `.deb` in `dist/`. Build in a Linux filesystem, not under `/mnt/c` in WSL. To try two users on one machine, start the app twice with `--profile a` and `--profile b`, and add `--network-seed some-test-name` to both so test posts stay off the real network.

## Build the Mac app on GitHub

No Mac needed: **Actions > Build Mac app > Run workflow**. It builds a `.dmg` for Apple chips and one for Intel, then installs each on a Mac of its own and runs `try-app.mjs`. The files are under *Artifacts* on the run's page. GitHub is often short of Macs; if a job is cancelled while waiting, choose **Re-run failed jobs**, or build for one chip type at a time.

The workflow packs `desktop/covenant.webhapp`. After changing the zomes or the UI, run `npm run build:webhapp` and copy `workdir/covenant.webhapp` over it. Every platform has to ship the same file, or installs may end up on separate networks.

The app has no Apple certificate. On first start macOS refuses to open it; the user has to allow it under **System Settings > Privacy & Security > Open Anyway**.

## Test two computers

**Actions > Test two computers > Run workflow** runs the app on a Linux machine and an Intel Mac at the same time and checks that each gets the other's post. It asks for the number of the *Build Mac app* run whose Mac app to use. Run it before each new version.

## Network URLs

The built-in **bootstrap / relay** addresses are Holochain's public test servers. Before you invite real users, set up your own with [server/README.md](../server/README.md) and build the app with that address. Changing it later can split the network.

## See also

- [Kangaroo README (main-0.7)](https://github.com/holochain/kangaroo-electron/blob/main-0.7/README.md)
- Covenant root **README** → UI section for **browser-only** builds (`VITE_APP_*`).

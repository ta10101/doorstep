# Build the desktop app

This packs **Holochain + Lair + the Doorstep UI** as one **Electron** app via **[holochain/kangaroo-electron](https://github.com/holochain/kangaroo-electron)** (`main-0.7` for Holochain **0.7**).

Kangaroo loads your **`.webhapp`** from its `pouch/` folder, starts the embedded conductor, and **injects** `window.__HC_LAUNCHER_ENV__` (app port + **app auth token**) into the bundled UI.

Before shipping: set a unique **`appId`** in `kangaroo.config.covenant.ts` (reverse-DNS) if you publish your own version.

## 1. Build `workdir/covenant.webhapp` (canonical pilot artifact)

This **`.webhapp`** is the **primary** file to ship to neighbors using Kangaroo (UI + hApp, Holochain **0.7** line).

From the **repo root**, with **`hc` on your PATH** (e.g. `nix develop`):

```bash
npm install
npm run build:webhapp
```

This runs: zomes → `covenant.happ` → **`npm run build:desktop -w ui`** → `covenant_ui.zip` from **`ui/dist-desktop`** → `hc web-app pack` → **`workdir/covenant.webhapp`**.

The app icon is **`ui/public/icon.png`**. Forks: replace it with your own, at least 256×256. If it is missing, a cyan placeholder is generated.

## 2. Clone Kangaroo (Electron) for 0.7

```bash
git clone --depth 1 -b main-0.7 https://github.com/holochain/kangaroo-electron.git covenant-kangaroo
cd covenant-kangaroo
yarn install
yarn setup
```

## 3. Put Doorstep into Kangaroo

1. Copy **`workdir/covenant.webhapp`** over **`desktop/covenant.webhapp`**, and check **`appId`**, **`productName`**, **`version`** and **`bins`** in **`desktop/kangaroo.config.covenant.ts`**.

2. Run `node desktop/prepare-kangaroo.mjs path/to/covenant-kangaroo` from this repo. It copies both files into the clone and adds the step that updates existing installs (see below).

3. **`autoUpdates`**: the sample sets **`false`** so the app does not look for upstream Kangaroo releases. Turn on only if you run your own release feed.

## 4. Run and ship

```bash
yarn dev
```

Platform builds: `yarn build:linux`, `yarn build:win`, `yarn build:mac-arm64`, `yarn build:mac-x64`. Each one has to run on its own platform.

On Linux the result is an AppImage and a `.deb` in `dist/`. Build in a Linux filesystem, not under `/mnt/c` in WSL. To try two users on one machine, start the app twice with `--profile a` and `--profile b`, and add `--network-seed some-test-name` to both so test posts stay off the real network.

## Update existing installs

People install a new version over the old one. Kangaroo itself only installs the hApp the first time, so `updateFunctions.ts` replaces the zome functions when the app starts and they differ from the ones in the new version. Posts and identity stay.

Two changes still give everyone a new, empty start:

- **The integrity zome.** It decides the network. An app with other integrity code leaves the old functions alone.
- **The first or second number of `version`.** Kangaroo keeps data in a folder per version line, so 0.1.0 to 0.1.1 keeps the data and 0.2.0 does not.

## Build the Mac app on GitHub

No Mac needed: **Actions > Build Mac app > Run workflow**. It builds a `.dmg` for Apple chips and one for Intel, then installs each on a Mac of its own and runs `try-app.mjs`. The files are under *Artifacts* on the run's page. GitHub is often short of Macs; if a job is cancelled while waiting, choose **Re-run failed jobs**, or build for one chip type at a time.

The workflow packs `desktop/covenant.webhapp`. After changing the zomes or the UI, run `npm run build:webhapp` and copy `workdir/covenant.webhapp` over it. Every platform has to ship the same file, or installs may end up on separate networks.

The app has no Apple certificate. On first start macOS refuses to open it; the user has to allow it under **System Settings > Privacy & Security > Open Anyway**.

## Build the Windows app on GitHub

**Actions > Build Windows app > Run workflow**. It builds an installer, installs it on a clean Windows machine and runs `try-app.mjs`. The file is under *Artifacts* on the run's page. The workflow also runs on pull requests that change `desktop/`.

To build on your own Windows computer, follow steps 2 and 3 above and run `yarn build:win`. The installer lands in `dist/`.

The app has no Windows certificate. On first start Windows shows **Windows protected your PC**; the user has to choose **More info > Run anyway**.

## Test two computers

**Actions > Test two computers > Run workflow** runs the app on a Linux machine and an Intel Mac at the same time and checks that each gets the other's post. It asks for the number of the *Build Mac app* run whose Mac app to use. Run it before each new version. To test an update as well, also give the numbers of older runs: each computer then starts with the older app and continues with the new one on the same data.

## Network URLs

The built-in **bootstrap / relay** addresses are Holochain's public test servers. Before you invite real users, set up your own with [server/README.md](../server/README.md) and build the app with that address. Changing it later can split the network.

## See also

- [Kangaroo README (main-0.7)](https://github.com/holochain/kangaroo-electron/blob/main-0.7/README.md)
- [Browser demo on your own server](../docs/EDGE_NODE_QUICKSTART.md)

# Changelog

All notable changes to this project are documented here. Coordinator-only zome updates that keep the same integrity DNA should be noted under each release; integrity zome changes imply a new DNA hash and network partition — call that out explicitly in release notes.

## [Unreleased]

## [0.1.2]

Same network and data as 0.1.1.

### Always-on node

- Guide and settings for a node that keeps a copy of the board while neighbors are offline (`server/node/`), tested with Holochain 0.7.3.

### Website

- A public site without demo credentials links to the desktop app, with a download page, instead of showing demo buttons that can't connect. Sites with a demo set up keep them.
- **Install Guide** opens the install guide instead of the organizer page.
- Text uses the system's normal font where Geist is missing. On Windows it was a serif font.

### Desktop app

- The app has its own icon, a white house on green, instead of a light blue placeholder.
- Windows installer for version 0.1.1, with the same app file as the Mac and Linux versions.
- GitHub workflow that builds the Windows installer, installs it and tries it out (`.github/workflows/build-windows.yml`).
- The Windows installer includes `vcruntime140.dll`, which Holochain needs and not every Windows computer has.
- The app no longer shows **Try Demo** and **Install Guide** in its own menu.

## [0.1.1] - 2026-12-30

First test version to download, for Mac and Linux.

### Desktop app

- Kangaroo settings for Holochain 0.7.3 (`desktop/kangaroo.config.covenant.ts`).
- GitHub workflow that builds and tries out the Mac app (`.github/workflows/build-mac.yml`).
- The desktop app opens on the board, shows **Connect as me** in every build, and remembers the nickname.
- Installing a new version over an old one now also updates the zome functions, and keeps posts and identity. Before, only the screens were updated (`desktop/updateFunctions.ts`).
- **`npm run build:webhapp`** no longer copies a hosted site's token and signing key from `ui/.env.production.local` into the app. It builds with `vite build --mode desktop` into `ui/dist-desktop` and reads no env files. The hosted site still builds from `ui/dist`.

### Meeting server

- Guide and one-command setup for your own bootstrap and relay server (`server/`), tested on clean Ubuntu machines.

### Board (coordinator and UI only, same DNA hash)

- The board now shows only what passed the network's rules. Before, someone with a modified app could make fake posts show up, mark other people's requests as done, or make their posts disappear.
- Neighbors see each other's nicknames on posts and messages instead of a shortened ID. Names are not checked: when two people use the same one, both also show the end of their ID. The name is shared when you connect, and everyone on the network can see it.
- New posts, neighborhoods and messages appear by themselves within about 10 seconds.
- The board reads the device's own copy, so it no longer waits for a neighbor who is offline.
- Overview has a **Need help** section for needs that are not urgent; they were only visible under the tab before.
- Joining, creating a neighborhood and posting now show why they failed.

### Security — integrity zome change: new DNA hash, new empty network

Existing posts and neighborhoods do not carry over. Everyone in a pilot must install the new build together.

- Only the author of a link or entry can delete it.
- Only the poster can update an offer, and only to cancel it. All other fields, including `contact_hint` and `tags`, are locked.
- Links must match their base, target type and author, so a bad link can no longer break the board or hijack a join code.
- Accepted / in progress / fulfilled are derived from the participants' own records (new `ProgressMark` entry). `FulfillmentNote`, `Attestation` and `ThreadReply` cite the record that proves the author's role.
- One attestation and one report per agent per offer. Only the poster and acceptor can attest.
- The same rules run for every op type, and entries that cannot be decoded are rejected.
- `OfferSummary` gains `acceptor`; the board only shows progress, complete and thanks buttons to the people involved.
- **`tests/hostile_peer.test.ts`** with the test-only **`tests/hostile`** zome (never bundled in the released app).

### Holochain 0.7.3 (new DNA hash)

- **Breaking:** the integrity zome is rebuilt on **`hdi` 0.8.3** / **`hdk` 0.7.3**, so the DNA hash changes. Peers on the 0.6 build are on a **separate network** and existing data does not carry over. Validation rules are unchanged.
- **Tooling:** needs **`hc`** / **`holochain` 0.7.x**, Rust **1.96.1** (pinned in **`rust-toolchain.toml`**), and Node **22.12+** or **24+**.
- **Tests:** Tryorama moved to **`@holochain-open-dev/tryorama` 0.21**; added a test that invalid entries are rejected.
- **Packaging:** `dna.yaml`, `happ.yaml`, and `web-happ.yaml` are now committed, so a clean clone can build the app.

### Tooling

- **`scripts/run-hc.cjs` + `scripts/hc-bin.cjs`:** resolve **`hc`** on Windows, WSL (incl. **`hc.exe`** on `/mnt/c/...`), or **`HC_BIN`** override; **`build:happ`** and **`hc-web-app-pack`** use it.
- **`npm run edge:bundle`:** production UI + **`pilot.html`** + **`artifacts/`** → **`workdir/edge-bundle/`**; optional **`DOORSTEP_EDGE_BASE_URL`** (legacy **`COVENANT_EDGE_BASE_URL`**) for absolute install links.
- **`npm run edge:site`:** **`build:webhapp`** then edge bundle (includes **`.webhapp`** in artifacts).
- **`scripts/covenant-dev-env.mjs`:** **`COVENANT_PUBLIC_APP_WS_URL`**, **`COVENANT_ALLOWED_ORIGINS`**, **`COVENANT_APP_INTERFACE_PORT`** (pin port on first attach), **`COVENANT_TOKEN_EXPIRY_SECONDS`**, **`COVENANT_ENV_OUT`** for remote Edge / tighter pilots.
- **`npm run list-app-interfaces`**, **`scripts/vps-patch-hello-nginx-covenant-wss.py`**, **`edge/vps/hello-nginx-wss-snippet.conf.example`:** discover app ports and add **`wss`** **`/covenant/ws`** on the hello nginx stack.
- **`scripts/run-with-admin-ws.ps1`:** Windows helper — checks **`127.0.0.1`** admin forward, then **`list-app-interfaces`** or **`dev:env`** (avoids wrong-directory / paste mistakes).
- **`scripts/vps-holo-admin-bridge.sh`**, **`scripts/vps-wscat-admin.sh`**, **`scripts/vps-wscat-bridge.sh`:** VPS admin reachability (Docker + socat) and quick **wscat** checks; **`docs/CONNECTIVITY_AND_PORTS.md`** §G documents **`-L …:BRIDGE_IP:4445`** for Holo edgenode.
- **`scripts/list-app-interfaces.cjs`**, **`scripts/covenant-dev-env.mjs`:** send **`Origin`** on admin WebSocket (Holochain **`Missing Origin header`** / **400** without it); optional **`COVENANT_ADMIN_WS_ORIGIN`**.
- **`scripts/vps-holo-app-ws-bridge.sh`**, **`docs/CONNECTIVITY_AND_PORTS.md`** §H: app WS loopback inside edgenode → socat publish port; **`hello`** on **`holo-edge-net`**; nginx **`/covenant/ws`** → **`holo-edgenode:<publish>`**.
- **`scripts/covenant-dev-launcher.bat`**, **`scripts/install-covenant-desktop-shortcut.ps1`:** one-click / Desktop **Covenant Dev** launcher for **`npm run dev`** on Windows.
- **`scripts/wsl-setup-ubuntu-node.sh`:** optional Ubuntu NodeSource + build-essential install.

### Documentation

- **`docs/PLAN_DOORSTEP_EDGE.md`:** Phase B/C/D; **edge-bundle** + **B.7**; **firewall / gossip** checklist for peer reachability.
- **`docs/PHASE_B_RUNBOOK.md`**, **`edge/README.md`**, **`edge/nginx-snippet.conf.example`**, **`docs/WSL_SETUP.md`**, **`docs/WORLD_OF_AI_EDGE_COVENANT.md`** (example Edge site integration).
- **`docs/PORTABLE_INSTALL.md`:** remote Edge **`dev:env`** env vars.
- **`docs/CONNECTIVITY_AND_PORTS.md`:** §G SSH tunnel for admin WS; §H pin app port + nginx **`wss`**.
- **`README.md`:** WSL setup link; VPS demo pointers.

### UI

- Clearer, shorter copy for Connect, board, coordinator, thread, and toasts (friendlier reading level).
- Connect fields labeled **YOUR ID CODE** / **APP CODE** in **`ui/index.html`**.

### Fixed


## [1.0.0] - 2026-04-04

### Release (pilot / distribution)

- **Packaging:** `npm run build:webhapp` produces `workdir/covenant.webhapp` (UI zip + `.happ`) for Launcher / Kangaroo / Moss-style distribution; `npm run build:happ` produces `workdir/covenant.happ`.
- **CI:** GitHub Actions runs `npm test` and `npm run build:webhapp` under Holonix 0.6 (`nix develop`).
- **UI:** Vite + TypeScript shell wired to coordinator zome (board, thread, coordinator dashboard, thread replies, fulfill, attestations after fulfill, reports).
- **Tests:** Tryorama flows in `tests/` (shared conductor; optional multi-conductor script documented in README).

### Zomes (summary)

- Offers/needs, accept, in progress, fulfill, cancel, steward reports, thread replies, thread-level attestations (post-fulfill), coordinator stats and list surfaces.

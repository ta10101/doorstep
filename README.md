# Doorstep

Doorstep is a Holochain mutual-aid hApp for small neighborhood groups. People post offers and needs on a shared DHT, reply in threads, and coordinate help without a central database.

**Status: early test version.** It uses Holochain's public test servers to help computers find each other, and a later release may start a new, empty network.

**What you post is not private.** Everyone on the same network can read posts and messages, and copies stay on other people's computers. Do not share addresses, phone numbers or anything sensitive.

## Install

Download Doorstep for Windows, Mac or Linux and follow [docs/INSTALL.md](docs/INSTALL.md).

## Screenshots

The neighbors and posts in these pictures are invented.

![The start of the board: nickname, neighborhood and join code](docs/screenshots/start.png)

![The board with an urgent request for a ride, marked as accepted](docs/screenshots/board.png)

![Two offers from a neighbor: tools to borrow and homework help](docs/screenshots/offers.png)

<img src="docs/screenshots/messages.png" width="420" alt="The message thread on the ride request, with a reply from a neighbor">

## Stack

- Holochain 0.7 zomes under `dnas/covenant/`
- Vite + TypeScript UI under `ui/`
- Tryorama-based integration tests under `tests/`

## Prerequisites

- Node.js 22.12+ or 24+
- Rust with `wasm32-unknown-unknown`
- Holochain `hc` and `holochain` binaries compatible with the 0.7 line

## Local development

From the repo root:

```bash
npm install
npm run build:happ
npm run dev:conductor
npm run dev:env
npm run dev
```

If you rerun `npm run dev:env`, restart the Vite dev server so the browser picks up the fresh token and signing credentials.

## Build artifacts

```bash
npm run build:happ
npm run build:webhapp
```

Outputs are written under `workdir/`.

## Desktop app

The desktop app runs Holochain on the user's own computer, so it needs no server. It builds for Windows, Mac and Linux. Each version for download is tested on a Linux machine and an Intel Mac that exchange posts, and the Apple chip version on a Mac of its own. The Windows version is installed and tried out on Windows, where it exchanges posts with a Linux system. To build it yourself, see [desktop/README.md](desktop/README.md).

## Do I need a server?

| You want to | You need |
|---|---|
| Try Doorstep or develop it | No server |
| Invite real users | A small [meeting server](server/README.md) |
| See posts from neighbors who are offline | An [always-on node](server/node/README.md), optional |
| Show a demo in a web browser | A [server that runs Holochain](docs/EDGE_NODE_QUICKSTART.md) |

### Meeting server

The app uses Holochain's public test server to help computers find each other. Before you invite real users, set up your own: [server/README.md](server/README.md). It takes a small Linux server, a domain name and one command.

### Always-on node

Posts live on the neighbors' own computers, so somebody who has a post must be online for you to get it. One computer that is always on can keep a copy for everyone: [server/node/README.md](server/node/README.md).

### Browser demo

The website alone cannot run a board: static hosting such as Vercel has no Holochain behind it. A browser demo needs a server that runs Holochain, and everyone who uses it shares one identity. See [docs/EDGE_NODE_QUICKSTART.md](docs/EDGE_NODE_QUICKSTART.md).

## Tests

```bash
npm test
```

For a lighter check:

```bash
npm run test:quick
```

## Project docs

- [desktop/README.md](desktop/README.md): build the desktop app
- [server/README.md](server/README.md): set up a meeting server
- [server/node/README.md](server/node/README.md): keep your board online
- [docs/EDGE_NODE_QUICKSTART.md](docs/EDGE_NODE_QUICKSTART.md): browser demo on your own server
- [docs/MVP_SPEC.md](docs/MVP_SPEC.md)
- [docs/CRISIS_AND_OFFLINE.md](docs/CRISIS_AND_OFFLINE.md)
- [docs/PILOT_AND_RELEASE.md](docs/PILOT_AND_RELEASE.md)

## Security

Do not commit:

- `.env` files with real values
- browser app tokens
- zome signing credentials
- SSH keys
- operator-only deployment notes with real hosts or usernames

See [SECURITY.md](SECURITY.md).

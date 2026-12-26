# Doorstep

Doorstep is a Holochain mutual-aid hApp for small neighborhood groups. People post offers and needs on a shared DHT, reply in threads, and coordinate help without a central database.

This repository is intended to be safe to mirror into a fresh private GitHub repo. It should not contain private keys, API tokens, personal SSH settings, or operator-specific hostnames.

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

## Edge node deployment

For a clean VPS setup, start with [docs/EDGE_NODE_QUICKSTART.md](docs/EDGE_NODE_QUICKSTART.md).

That guide covers:

- starting a Holo Edge Node with Docker Compose
- attaching an app interface
- minting a browser token safely
- using the bootstrap auth service so browser sessions do not depend on a baked token
- building a static bundle for your own hostname
- proxying `/ws` over HTTPS/WSS

## Tests

```bash
npm test
```

For a lighter check:

```bash
npm run test:quick
```

## Project docs

- [docs/EDGE_NODE_QUICKSTART.md](docs/EDGE_NODE_QUICKSTART.md)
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

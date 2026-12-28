# Edge Node Quickstart

This is the shortest clean path to run Doorstep on a Linux VPS with a Holo Edge Node and a static web bundle.

## 1. Start the edge node

Create a folder on the VPS, for example `~/doorstep-edge/`.

`docker-compose.yml`

```yaml
services:
  edgenode:
    image: ghcr.io/holo-host/edgenode:latest
    container_name: holo-edgenode
    restart: unless-stopped
    volumes:
      - ${HOLO_EDGE_DATA:-/home/USER/holo-edge-data}:/data
    ports:
      - "127.0.0.1:4444:4444"
    networks:
      - holo-edge-net

networks:
  holo-edge-net:
    external: true
```

`.env.example`

```env
HOLO_EDGE_DATA=/home/USER/holo-edge-data
```

On the VPS:

```bash
cp .env.example .env
mkdir -p "$HOLO_EDGE_DATA"
docker network create holo-edge-net || true
docker compose pull
docker compose up -d
```

The admin port stays on `127.0.0.1:4444`, so you can reach it with SSH port forwarding when needed.

## 2. Install the hApp

Build the hApp locally:

```bash
npm install
npm run build:happ
```

Copy `workdir/covenant.happ` to the VPS or host it at a URL the edge node can fetch.

Install and enable it with the edgenode tooling inside the container.

To share a board with people who use the desktop app, the node has to be on the same network. Use the same `bootstrapUrl` and `relayUrl` as in `desktop/kangaroo.config.covenant.ts`, and the network seed the app was built with (`Doorstep-0.1.x` for version 0.1). This combination has not been tested yet.

## 3. Attach an app interface

Use an admin WebSocket connection to:

1. find the installed app id
2. attach an app interface
3. note the returned app port
4. issue an app authentication token

For browser use, make sure `allowed_origins` includes the final HTTPS origin that will host the UI.

## 4. Build the web bundle

Create a local production env file with your own values:

`ui/.env.production.local`

```env
VITE_APP_WS_URL=wss://your-host.example/ws
VITE_APP_INTERFACE_TOKEN=[...]
VITE_ZOME_SIGNING_CREDENTIALS={...}
```

Then build:

```bash
npm run edge:bundle
```

This writes `workdir/edge-bundle/`.

If you want stable browser sign-in after conductor restarts, run the optional bootstrap service in `edge/doorstep-auth-service/` and build the UI with `VITE_EDGE_AUTH_URL=https://your-host.example/doorstep-auth`. That service mints a fresh app token and zome signing bundle on demand instead of baking them into static assets.

Minimal bootstrap env on the VPS:

```env
DOORSTEP_AUTH_HOST=127.0.0.1
DOORSTEP_AUTH_PORT=8787
DOORSTEP_AUTH_SECRET=replace-with-random-secret
DOORSTEP_AUTH_DATA=/opt/apps/doorstep-auth/data/store.json
DOORSTEP_AUTH_PUBLIC_URL=https://your-host.example/doorstep-auth
DOORSTEP_PUBLIC_UI_ORIGIN=https://your-host.example
DOORSTEP_AUTH_CORS_ORIGIN=https://your-host.example
DOORSTEP_PUBLIC_APP_WS_URL=wss://your-host.example/ws
COVENANT_ADMIN_WS_URL=ws://127.0.0.1:4444
DOORSTEP_ALLOWED_ORIGINS=https://your-host.example,https://www.your-host.example
DOORSTEP_APP_INTERFACE_PORT=43134
```

## 5. Serve the static site

Copy `workdir/edge-bundle/` to your web root, for example:

```bash
scp -r workdir/edge-bundle/* user@your-vps:/var/www/doorstep/
```

## 6. Proxy WebSockets

Your reverse proxy should:

- serve the static bundle over `https://your-host.example`
- proxy `wss://your-host.example/ws` to the Holochain app interface port
- preserve WebSocket upgrade headers
- allow long-lived connections

Example nginx location:

```nginx
location /ws {
    proxy_pass http://127.0.0.1:APP_PORT;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 86400s;
    proxy_send_timeout 86400s;
    proxy_buffering off;
}
```

If you enable the bootstrap service, add a same-origin proxy for it too:

```nginx
location ^~ /doorstep-auth/ {
    rewrite ^/doorstep-auth/(.*)$ /$1 break;
    proxy_pass http://host.docker.internal:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## 7. Verify

Check these before inviting users:

- `https://your-host.example/` loads
- `wss://your-host.example/ws` upgrades successfully
- `https://your-host.example/doorstep-auth/healthz` returns JSON
- the browser can connect with the minted token
- posts and replies appear on the live board

## Notes

- Do not commit real `ui/.env.production.local` values.
- If you mint a new token, rebuild and redeploy the static bundle.
- If you want safer long-term browser auth, add a small bootstrap service that mints short-lived tokens instead of baking one into static assets.

# Keep your board online

Doorstep has no central server. Posts live on the neighbors' own computers, so a new post only reaches you when someone who has it is online at the same time as you.

An **always-on node** fixes that. It is one computer that never sleeps and keeps a copy of the board for everyone else. It uses Holo's free Edge Node software.

**It is optional, and one is enough.** Your neighbors install nothing extra. If the node stops, the app works as before.

## Before you start

- **Whoever runs the node can read every post on the network**, like any other member. The node has no neighborhood filter, so it keeps posts from everyone who uses the same version of the app.
- It is not a backup you can restore from, but it does hand posts back to computers that come online.
- It does not replace the [meeting server](../README.md), which helps computers find each other.

You need a computer that is always on, with [Docker](https://docs.docker.com/engine/install/). A small Linux server, or an old PC at home, will do. In our test the node used about 60 MB of memory. No ports have to be opened.

## 1. Build the node

```bash
docker build -t doorstep-node --build-arg HOLOCHAIN_VERSION=0.7.3 --build-arg HC_VERSION=0.7.3 "https://github.com/Holo-Host/edgenode.git#ed76b36f0e09d6e20feaa6bf0b4adac5b2d8d2e6:docker"
```

This takes a few minutes. Do not use Holo's ready-made image (`ghcr.io/holo-host/edgenode:latest`). In December 2026 it had Holochain 0.6. It says that Doorstep is installed, but ends up on a network of its own and never sees your posts.

## 2. Start it

```bash
docker run -d --name doorstep-node --restart unless-stopped -v doorstep-node:/data doorstep-node
```

It starts again by itself after a reboot, as long as Docker does.

## 3. Add Doorstep

```bash
curl -fsSLO https://raw.githubusercontent.com/ta10101/doorstep/main/server/node/doorstep.json
docker cp doorstep.json doorstep-node:/tmp/doorstep.json
docker exec -u nonroot doorstep-node install_happ /tmp/doorstep.json
```

Do this once. The last line should say **installed and enabled**.

## 4. Check that it is on the right network

```bash
docker exec -u nonroot doorstep-node sh -c "hc client call -p 4444 list-dnas"
```

For Doorstep 0.1 the answer has to contain exactly this:

```
uhC0kpCld1jrv40EtKPLBeKaGGdJ3phCn2VhzumCV59dST3MptxnS
```

Anything else means the node is on another network and cannot help your neighbors.

Then try it: write a post, keep the app open for a couple of minutes and close it. Someone who was offline the whole time should see the post when they open the app.

## If you have your own meeting server

The node has to use the same one as your app. The address in `doorstep.json` has no effect, so change the node's own settings before step 2:

```bash
docker run --rm --entrypoint cat doorstep-node /usr/local/share/holochain/conductor-config.template.yaml > conductor.yaml
sed -i 's|https://dev-test-bootstrap2.holochain.org|https://meet.example.org|' conductor.yaml
```

Then start it with this instead:

```bash
docker run -d --name doorstep-node --restart unless-stopped -v doorstep-node:/data -v "$PWD/conductor.yaml:/usr/local/share/holochain/conductor-config.template.yaml:ro" doorstep-node
```

## Looking after it

| Task | Command |
|---|---|
| Is it running? | `docker ps` |
| See what it is doing | `docker logs doorstep-node` |
| Stop it | `docker stop doorstep-node` |
| Start it again | `docker start doorstep-node` |
| Remove it and its copy of the posts | `docker rm -f doorstep-node && docker volume rm doorstep-node` |

A new Doorstep version can need a new `doorstep.json`. The [changelog](../../CHANGELOG.md) says so when it does.

## What was tested

On 31 December 2026, with Holochain 0.7.3 and the app file from Doorstep 0.1.1, on a test network:

- One neighbor posted and went offline. Another, never online at the same time, saw the post within half a minute. Without the node, the post did not show up in two minutes.
- The node was restarted while both were offline. A third neighbor still got both their posts within a minute.

The neighbors ran Holochain with Doorstep's app file on one computer. The finished desktop apps on separate computers have not been tested with a node yet.

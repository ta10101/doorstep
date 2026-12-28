#!/usr/bin/env bash
# Sets up a Doorstep meeting server: the always-on computer that helps neighbors' computers find
# each other and passes traffic along when they cannot connect directly. It stores no posts.
#
#   sudo bash setup-meeting-server.sh meet.example.org
#   sudo bash setup-meeting-server.sh meet.example.org --email you@example.org
#   sudo bash setup-meeting-server.sh meet.example.org --cert fullchain.pem --key privkey.pem
#
# Needs Debian 12+ or Ubuntu 22.04+ and a name that already points to this server. See README.md.
# Safe to run again, for example to upgrade.
set -euo pipefail

# Keep in step with `holochainVersion` in desktop/kangaroo.config.covenant.ts.
HOLOCHAIN_VERSION=0.7.3
SHA256_X86_64=e4711f02a8e302bba140eb0e8a9cea2f0a51ad7fbf4b696d99c8e65bfef38991
SHA256_AARCH64=c4abf3ee40610dff72a2e59f0883f00cf3480011650b25d8cdcdadb0a0591344

NAME=doorstep-meeting
PROGRAM=/usr/local/bin/kitsune2-bootstrap-srv
CERT_DIR=/etc/$NAME

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

domain='' email='' cert='' key=''
while [ $# -gt 0 ]; do
  case $1 in
    --email | --cert | --key) [ $# -ge 2 ] || die "$1 needs a value"; declare "${1#--}=$2"; shift 2 ;;
    -*) die "unknown option $1" ;;
    *) [ -z "$domain" ] || die "give one server name only"; domain=$1; shift ;;
  esac
done
[[ $domain =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] ||
  die "give the server's name, for example: sudo bash $0 meet.example.org"
[ -n "$cert" ] && [ -z "$key" ] && die "--cert needs --key"
[ -n "$key" ] && [ -z "$cert" ] && die "--key needs --cert"
[ "$(id -u)" = 0 ] || die "run this with sudo"
[ -d /run/systemd/system ] || die "this script needs a Linux with systemd"
command -v apt-get >/dev/null || die "this script supports Debian and Ubuntu"

case $(uname -m) in
  x86_64) arch=x86_64 sha=$SHA256_X86_64 ;;
  aarch64) arch=aarch64 sha=$SHA256_AARCH64 ;;
  *) die "no server program for $(uname -m)" ;;
esac

if ! systemctl is-active --quiet $NAME && [ -n "$(ss -Hltn 'sport = :443')" ]; then
  ss -Hltnp 'sport = :443' >&2
  die "another program (shown above) already uses port 443. Use a server without a website on it."
fi

say "Installing what is needed"
packages="ca-certificates curl"
[ -n "$cert" ] || packages="$packages certbot"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# shellcheck disable=SC2086
apt-get install -y -qq $packages >/dev/null

say "Downloading the meeting server (Holochain $HOLOCHAIN_VERSION)"
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
curl -fsSL -o "$tmp" "https://github.com/holochain/holochain/releases/download/holochain-$HOLOCHAIN_VERSION/kitsune2-bootstrap-srv-$arch-unknown-linux-gnu"
echo "$sha  $tmp" | sha256sum --check --quiet || die "the download is damaged, try again"
install -m 755 "$tmp" $PROGRAM
$PROGRAM --help >/dev/null || die "the program does not run here. Use Debian 12+ or Ubuntu 22.04+."

id $NAME >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin $NAME
install -d -m 750 -o root -g $NAME $CERT_DIR

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  say "Opening the ports in this server's firewall"
  ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 7842/udp
fi

if [ -n "$cert" ]; then
  install -m 640 -o root -g $NAME "$cert" $CERT_DIR/cert.pem
  install -m 640 -o root -g $NAME "$key" $CERT_DIR/key.pem
else
  say "Getting a free certificate from Let's Encrypt (this accepts their terms)"
  # Runs now and after every renewal. The server itself picks up new files within an hour.
  hook=/etc/letsencrypt/renewal-hooks/deploy/$NAME
  mkdir -p "${hook%/*}"
  cat >"$hook" <<HOOK
#!/bin/sh
set -e
from=/etc/letsencrypt/live/$domain
install -m 640 -o root -g $NAME "\$from/fullchain.pem" $CERT_DIR/cert.pem
install -m 640 -o root -g $NAME "\$from/privkey.pem" $CERT_DIR/key.pem
HOOK
  chmod 755 "$hook"
  if [ -n "$email" ]; then contact=(--email "$email"); else contact=(--register-unsafely-without-email); fi
  certbot certonly --standalone --non-interactive --agree-tos --keep-until-expiring \
    "${contact[@]}" -d "$domain" ||
    die "no certificate. Check that $domain points to this server and that port 80 is open."
  "$hook"
fi

# Give one address: the program's own default claims port 443 for IPv4 and IPv6 separately and
# hangs. On Linux "[::]" covers both; without IPv6 it does not exist.
if grep -qs . /proc/net/if_inet6; then any='[::]'; else any='0.0.0.0'; fi

say "Starting the server, now and after every reboot"
cat >/etc/systemd/system/$NAME.service <<UNIT
[Unit]
Description=Doorstep meeting server
After=network-online.target
Wants=network-online.target

[Service]
User=$NAME
ExecStart=$PROGRAM --production --listen $any:443 --quic-bind-addr $any:7842 --tls-cert $CERT_DIR/cert.pem --tls-key $CERT_DIR/key.pem
Restart=always
RestartSec=5
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --quiet $NAME
systemctl restart $NAME

# --insecure: this only asks whether the program answers. The README's check from another
# computer tests the certificate, the name and the firewall.
healthy=''
for _ in $(seq 20); do
  if curl -fsS --insecure --max-time 3 --resolve "$domain:443:127.0.0.1" "https://$domain/health" >/dev/null 2>&1; then
    healthy=yes
    break
  fi
  sleep 1
done
[ -n "$healthy" ] || { journalctl -u $NAME -n 20 --no-pager; die "the server does not answer"; }

cat <<DONE

The meeting server is running.

1. On another computer, open  https://$domain/health
   It should show  {}  without a security warning. If not, open ports 80 and 443 (TCP) and
   7842 (UDP) in your hosting company's firewall.

2. Put this in desktop/kangaroo.config.covenant.ts and build new installers for everyone:

     bootstrapUrl: 'https://$domain/',
     relayUrl: 'https://$domain/',
DONE

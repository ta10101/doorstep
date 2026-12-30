# Set up your own meeting server

Doorstep runs on people's own computers. The **meeting server** is the one part that has to be hosted: it tells the computers how to reach each other, and passes their encrypted traffic along when two of them cannot connect directly. It does not store posts.

You do not need one to try Doorstep. The app comes with Holochain's public test server, which is free but has no guarantees.

**Set up your own before you invite real users.** The address is built into the app. If you change it later, everyone needs a new version of the app, and people on the old and the new one may not find each other.

## What you need

- **A small Linux server that is always on**, with Debian 12+ or Ubuntu 22.04+ and no website on it. The smallest size at most hosting companies should do to begin with. A computer at home works too if your router can forward the ports, but then everyone who uses the app can see your home's IP address.
- **A name for it**, such as `meet.example.org`. At the company where you have your domain, add an **A record** for the name with the server's IP address. On Cloudflare, set it to **DNS only** (grey cloud).
- **Three open ports** in the hosting company's firewall:

| Port | Used for |
|---|---|
| 80 TCP | Getting and renewing the certificate |
| 443 TCP | The server itself |
| 7842 UDP | Helping computers connect directly to each other |

## 1. Run the setup

Log in to the server and run these two commands, with your own name in the second:

```bash
curl -fsSLO https://raw.githubusercontent.com/ta10101/doorstep/main/server/setup-meeting-server.sh
sudo bash setup-meeting-server.sh meet.example.org
```

The script installs Holochain's official server program, gets a free certificate from Let's Encrypt (which accepts [their terms](https://letsencrypt.org/repository/)) and starts the server, also after a reboot. Certificates renew by themselves.

## 2. Check it from another computer

Open `https://meet.example.org/health` in a browser. It should show `{}` without a security warning.

The certificate has to be a real one. With a homemade certificate the app opens but never finds anyone, and says nothing about why.

## 3. Build the app with your address

In `desktop/kangaroo.config.covenant.ts`, change both lines:

```ts
bootstrapUrl: 'https://meet.example.org/',
relayUrl: 'https://meet.example.org/',
```

Then build new installers as described in [desktop/README.md](../desktop/README.md). Everyone has to use an app built with the same address.

To try the address before building, start the installed app with these options. They only count for that one start:

```bash
<the app> --profile test --network-seed my-test --bootstrap-url https://meet.example.org/ --relay-url https://meet.example.org/
```

Do this on two computers with the same `--network-seed`. A post made on one should show up on the other within a minute.

## Looking after it

| Task | Command |
|---|---|
| Is it running? | `systemctl status doorstep-meeting` |
| See what it says | `journalctl -u doorstep-meeting -n 50` |
| Restart it | `sudo systemctl restart doorstep-meeting` |
| Test certificate renewal | `sudo certbot renew --dry-run` |
| Upgrade | Download the script again and run it like the first time |

If the server is down, people keep the posts they already have, but new computers cannot find the others.

**Privacy:** the server sees the IP addresses of the computers that use it. Anyone who knows the address can use it, also for other Holochain apps.

## What has been tested

- Two copies of the desktop app found each other and exchanged posts through this server program, on one computer and without encryption.
- The script works on clean systems (containers) with Ubuntu 22.04 (Intel/AMD) and 24.04 (ARM), with a certificate made for the test. The server also comes back by itself after a crash.
- **Not tested yet:** the Let's Encrypt step, Debian, and the app together with a server on the open internet. If you try it, please open an issue and say how it went.

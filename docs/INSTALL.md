# Install Doorstep

Doorstep is an early test version for Windows, Mac and Linux.

## Before you start

- **What you post is not private.** Anyone who has the app can read posts, messages and nicknames, and copies stay on other people's computers. Do not share addresses, phone numbers or anything sensitive.
- **Your posts may not last.** A later version may start with a new, empty board.
- **It uses public test servers** to help computers find each other. They belong to the Holochain project and come with no guarantees.

## Download

Get the file for your computer from the [Releases page](https://github.com/ta10101/doorstep/releases).

| Your computer | File |
|---|---|
| Windows | `Doorstep-…-setup.exe` |
| Mac with an Apple chip (M1 or newer) | `Doorstep-…-arm64.dmg` |
| Mac with an Intel processor | `Doorstep-…-x64.dmg` |
| Ubuntu, Debian, Linux Mint | `Doorstep-…-amd64.deb` |
| Other Linux | `Doorstep-…-x86_64.AppImage` |

Not sure which Mac you have? Choose **Apple menu > About This Mac** and look at **Chip** or **Processor**.

## Windows

1. Open the downloaded file. Windows may show **Windows protected your PC**, because the app has no Windows certificate. Choose **More info > Run anyway**.
2. Open **Doorstep** from the desktop or the Start menu.

The app keeps running in the notification area by the clock when you close its window. To stop it, right-click the icon there and choose **Quit**.

## Mac

1. Open the downloaded file and drag **Doorstep** to **Applications**.
2. Open Doorstep. macOS refuses the first time, because the app has no Apple certificate. Close the message.
3. Open **System Settings > Privacy & Security**, scroll down and choose **Open Anyway** next to Doorstep.
4. Confirm. macOS only asks this the first time.

## Ubuntu, Debian, Linux Mint

In the folder with the downloaded file:

```bash
sudo apt install ./Doorstep-*-amd64.deb
```

Then open **Doorstep** from the app menu.

## Other Linux

```bash
chmod +x Doorstep-*-x86_64.AppImage
./Doorstep-*-x86_64.AppImage
```

If it does not start, your system may be missing FUSE 2. Add `--appimage-extract-and-run` after the file name to start it without. On Ubuntu and Debian, use the `.deb` file instead.

## First time

1. Choose whether to protect the app with a password. If you forget it, nobody can reset it.
2. Wait for the board. The first start can take a minute.
3. Write a nickname and choose **Connect as me**. Everyone on the network can see the nickname.
4. Choose **New neighborhood** to start one, or **Join by code** if a neighbor gave you a code.

New posts from others appear by themselves, but it can take a minute or more after you connect. Someone has to be online at the same time as you for posts to get across, unless your neighborhood has an [always-on node](../server/node/README.md).

## Install a new version

Install it over the old one. Your posts and your identity stay.

## Something is wrong

[Open an issue](https://github.com/ta10101/doorstep/issues) and say what you did, what happened, and what kind of computer you have. Issues are public, so leave out anything private.

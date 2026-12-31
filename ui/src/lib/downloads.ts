/** Update the version and file names together when a new release is published. */
export const APP_VERSION = "0.1.1";

const repo = "https://github.com/ta10101/doorstep";
const files = `${repo}/releases/download/v${APP_VERSION}/Doorstep-${APP_VERSION}`;

export const INSTALL_GUIDE_URL = `${repo}/blob/main/docs/INSTALL.md`;
export const RELEASE_URL = `${repo}/releases/tag/v${APP_VERSION}`;

export const downloads = [
  { system: "Windows", detail: "Installer", url: `${files}-setup.exe` },
  { system: "Mac with an Apple chip", detail: "M1 or newer", url: `${files}-arm64.dmg` },
  { system: "Mac with an Intel processor", detail: "Older Macs", url: `${files}-x64.dmg` },
  { system: "Ubuntu, Debian, Linux Mint", detail: ".deb file", url: `${files}-amd64.deb` },
  { system: "Other Linux", detail: "AppImage file", url: `${files}-x86_64.AppImage` },
];

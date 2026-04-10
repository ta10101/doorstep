/**
 * Kangaroo expects icon.png (≥256×256) at the root of the UI bundle.
 */
const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");

const iconPath = path.join(__dirname, "..", "ui", "public", "icon.png");

if (fs.existsSync(iconPath)) {
  process.exit(0);
}

const publicDir = path.dirname(iconPath);
fs.mkdirSync(publicDir, { recursive: true });

const size = 256;
const png = new PNG({ width: size, height: size });
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const idx = (size * y + x) << 2;
    png.data[idx] = 34;
    png.data[idx + 1] = 211;
    png.data[idx + 2] = 238;
    png.data[idx + 3] = 255;
  }
}

fs.writeFileSync(iconPath, PNG.sync.write(png));
console.warn(
  "[covenant] Wrote placeholder ui/public/icon.png — replace before release.",
);

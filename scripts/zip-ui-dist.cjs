const fs = require("fs");
const path = require("path");
const { ZipArchive } = require("archiver");

const dist = path.join(__dirname, "..", "ui", "dist");
const out = path.join(__dirname, "..", "workdir", "covenant_ui.zip");

if (!fs.existsSync(path.join(dist, "index.html"))) {
  console.error("ui/dist/index.html not found — run: npm run build -w ui");
  process.exit(1);
}

fs.mkdirSync(path.dirname(out), { recursive: true });

const output = fs.createWriteStream(out);
const archive = new ZipArchive({ zlib: { level: 9 } });

archive.on("error", (err) => {
  console.error(err);
  process.exit(1);
});

output.on("close", () => {
  console.log(`[covenant] UI zip → ${out} (${archive.pointer()} bytes)`);
});

archive.pipe(output);
archive.directory(dist, false);
archive.finalize();

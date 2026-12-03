// QR code untuk Google Form reason CM (dipasang di bawah tabel email Productivity Alert).
//   NODE_PATH=<folder node_modules yang berisi qrcode> node scripts/make-qr.mjs
// Membaca config.json → reasonForm.shortUrl (atau url) dan menulis src/assets/qr-reason-form.png.
// Butuh paket npm "qrcode" (cukup dipasang sementara di luar repo: npm i qrcode).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const req = createRequire(path.join(process.env.NODE_PATH || ROOT, "noop.js"));
const QRCode = req("qrcode");
const f = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8")).reasonForm || {};
const url = f.shortUrl || f.url;
if (!url) { console.error("config.json → reasonForm.shortUrl kosong"); process.exit(1); }
const out = path.join(ROOT, "src", "assets", "qr-reason-form.png");
// Navy of the email's table head on white, 2-module quiet zone, sized for a sharp 120px display on 2x screens.
await QRCode.toFile(out, url, {errorCorrectionLevel: "M", margin: 2, width: 360, color: {dark: "#2b3354", light: "#ffffff"}});
console.log(`QR → ${path.relative(ROOT, out)} (${url})`);

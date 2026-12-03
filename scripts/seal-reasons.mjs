// Reason dari CM (Google Form "MH DW - Reason from CM") → secure/r/<YYYY-MM>/<all|r1..r6>.json
//   node scripts/seal-reasons.mjs raw/reasons-sheet.json
// Input: respons Google Sheets untuk Sheet jawaban form, salah satu dari:
//   • get_spreadsheet (includeGridData, fields ...formattedValue + ...effectiveValue) — disarankan: tanggal tidak ambigu
//   • get_values ({range, values}) — tanggal teks; urutan hari/bulan ditebak, atau pakai config.json reasonForm.sheetDateOrder ("dmy"|"mdy")
// Kolom dikenali dari judulnya: Timestamp, Nama cinema, Tanggal kena Prod Alert, Reason.
// Cinema dicocokkan ke site lewat nomor depan namanya ("69-SENAYAN PARK" → 69). Yang tidak cocok masuk "unmatched" (admin saja).
// Setiap run membangun ulang semua bulan dari seluruh isi Sheet. Memperbarui secure/index.json → "reasonMonths".
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { SCOPES, slug, sealFor } from "./lib/seal.mjs";

const file = process.argv[2];
if (!file) { console.error("usage: node scripts/seal-reasons.mjs raw/reasons-sheet.json"); process.exit(1); }
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const keys = read(path.join(ROOT, "secure", "keys.json")).scopes;
const sites = read(path.join(ROOT, "targets.json")).sites;
const cfg = (() => { try { return read(path.join(ROOT, "config.json")).reasonForm || {}; } catch (e) { return {}; } })();

// ---- 1 · rows as [{text, num}] cells -------------------------------------------------------------
let src = read(file);
if (src && src.content && !src.sheets && !src.values) src = src.content;
let rows;
if (Array.isArray(src.values)) rows = src.values.map(r => r.map(v => ({text: String(v ?? ""), num: null})));
else if (Array.isArray(src.sheets)) {
  const data = (src.sheets[0].data || [])[0] || {};
  rows = (data.rowData || []).map(r => (r.values || []).map(c => ({
    text: c.formattedValue != null ? String(c.formattedValue) : "",
    num: c.effectiveValue && typeof c.effectiveValue.numberValue === "number" ? c.effectiveValue.numberValue : null,
  })));
} else { console.error("format tidak dikenali (butuh values[] atau sheets[])"); process.exit(1); }
if (!rows.length) { console.error("Sheet kosong"); process.exit(1); }

const head = rows[0].map(c => c.text.toLowerCase());
const col = re => head.findIndex(h => re.test(h));
const C = {ts: col(/timestamp|stempel|cap waktu/), cinema: col(/cinema|bioskop/), date: col(/tanggal|date/), reason: col(/reason|alasan/)};
if (C.cinema < 0 || C.date < 0 || C.reason < 0) { console.error("kolom tidak ditemukan di baris judul:", rows[0].map(c => c.text).join(" | ")); process.exit(1); }

// ---- 2 · dates ----------------------------------------------------------------------------------
const pad = n => String(n).padStart(2, "0");
const fromSerial = n => { const d = new Date(Math.round((n - 25569) * 86400000)); return {iso: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`}; };
const textParts = s => { const m = String(s).trim().match(/^(\d{1,4})[\/.-](\d{1,2})[\/.-](\d{1,4})(?:[ T,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/); return m ? m.slice(1).map(x => x == null ? null : +x) : null; };
// Guess day/month order from every text date in the sheet: a first part > 12 means dmy, a second part > 12 means mdy.
let order = cfg.sheetDateOrder || "";
if (!order) {
  let dmy = 0, mdy = 0;
  rows.slice(1).forEach(r => [C.ts, C.date].forEach(i => { const c = r[i]; if (!c || c.num != null) return; const p = textParts(c.text); if (!p || p[0] > 31) return; if (p[0] > 12) dmy++; if (p[1] > 12) mdy++; }));
  order = mdy > dmy ? "mdy" : "dmy";
}
const toDate = c => {
  if (!c) return null;
  if (c.num != null) return fromSerial(c.num);
  const p = textParts(c.text); if (!p) return null;
  let y, m, d;
  if (p[0] > 31) [y, m, d] = p; else if (order === "mdy") [m, d, y] = p; else [d, m, y] = p;
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  return {iso: `${y}-${pad(m)}-${pad(d)}`, time: p[3] != null ? `${pad(p[3])}:${pad(p[4])}:${pad(p[5] || 0)}` : "00:00:00"};
};

// ---- 3 · responses → items ----------------------------------------------------------------------
// Dropdown texts that differ from the dashboard's site names (config.json → reasonForm.cinemaOptions: code → text)
const optionCode = Object.fromEntries(Object.entries(cfg.cinemaOptions || {}).map(([c, txt]) => [String(txt).trim().toUpperCase(), c]));
const codeOf = name => {
  const alias = optionCode[String(name).trim().toUpperCase()];
  if (alias && sites[alias]) return alias;
  const m = String(name).trim().match(/^(\d+)\s*-/);
  if (m && sites[m[1]]) return m[1];
  const n = String(name).trim().toUpperCase();
  const hit = Object.entries(sites).find(([, s]) => s.name.toUpperCase() === n || s.name.toUpperCase().replace(/^\d+-/, "") === n);
  return hit ? hit[0] : null;
};
const items = [], unmatched = [];
rows.slice(1).forEach(r => {
  const cinema = (r[C.cinema] || {}).text || "", reason = ((r[C.reason] || {}).text || "").trim();
  if (!cinema && !reason) return;
  const d = toDate(r[C.date]), t = C.ts >= 0 ? toDate(r[C.ts]) : null;
  const ts = t ? `${t.iso}T${t.time}+07:00` : "";
  const id = createHash("sha1").update([ts, cinema, d ? d.iso : "", reason].join("|")).digest("hex").slice(0, 12);
  const code = codeOf(cinema);
  const it = {id, ts, site: code || "", cinema: code ? sites[code].name : cinema, formCinema: cinema, date: d ? d.iso : "", reason};
  (code && d ? items : unmatched).push(code && d ? it : {...it, why: !d ? "date" : "cinema"});
});

// ---- 4 · seal per month × scope -----------------------------------------------------------------
const monthOf = it => (it.date || it.ts || "").slice(0, 7);
const months = [...new Set([...items, ...unmatched].map(monthOf).filter(k => /^\d{4}-\d{2}$/.test(k)))].sort();
const newest = (a, b) => b.ts.localeCompare(a.ts);
const rDir = path.join(ROOT, "secure", "r");
if (fs.existsSync(rDir)) fs.readdirSync(rDir).filter(k => !months.includes(k)).forEach(k => fs.rmSync(path.join(rDir, k), {recursive: true, force: true}));
for (const k of months) {
  const mine = items.filter(it => monthOf(it) === k).sort(newest), un = unmatched.filter(it => monthOf(it) === k).sort(newest);
  const dir = path.join(rDir, k);
  fs.mkdirSync(dir, {recursive: true});
  for (const scope of SCOPES) {
    const part = scope === "ALL" ? {month: k, items: mine, unmatched: un}
      : {month: k, items: mine.filter(it => (sites[it.site] || {}).region === scope), unmatched: []};
    fs.writeFileSync(path.join(dir, slug(scope) + ".json"), JSON.stringify(await sealFor(keys[scope], part)));
  }
  console.log(`reasons ${k}: ${mine.length} matched, ${un.length} unmatched`);
}
const idxPath = path.join(ROOT, "secure", "index.json");
const idx = fs.existsSync(idxPath) ? read(idxPath) : {months: []};
idx.reasonMonths = months;
fs.writeFileSync(idxPath, JSON.stringify(idx, null, 1));
console.log(`reasons: ${items.length} response(s) matched, ${unmatched.length} unmatched, date order ${order}, ${months.length} month(s)`);

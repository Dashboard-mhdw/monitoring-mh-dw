// Productivity Alert email — always English (it goes to Regional Managers and cinemas).
// Two sections: every site BELOW target that used daily workers, and the top N sites FAR ABOVE target
// (very high productivity usually means too few people on the floor for the admits).
// Email-safe HTML: tables + inline styles only, so it pastes cleanly into Outlook and Gmail.
import { esc } from "../ui/dom.js";
import { dateEN, f1, fInt } from "../format.js";
import { formLink, formShare } from "../reasons.js";

const EN_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const asD = iso => new Date(iso + "T00:00:00");
const dayName = iso => EN_DAY[asD(iso).getDay()];
const wkStart = iso => { const d = asD(iso); return `${EN_DAY[d.getDay()].slice(0, 3)} ${String(d.getDate()).padStart(2, "0")} ${EN_MON[d.getMonth()]}`; };
const dShortEN = iso => { const d = asD(iso); return `${EN_DAY[d.getDay()].slice(0, 3)} ${d.getDate()} ${EN_MON[d.getMonth()]}`; };
const when = a => a.multi ? `<b>${dateEN(a.from)}</b> to <b>${dateEN(a.date)}</b>` : `<b>${dateEN(a.date)}</b>`;
const whenTxt = a => a.multi ? `${dateEN(a.from)} to ${dateEN(a.date)}` : dateEN(a.date);
export { dShortEN };

const dwTxt = r => `${fInt(r.pkdw)} (${fInt(r.spkdw)} + ${fInt(r.tpkdw)}${r.kpkdw ? " + " + fInt(r.kpkdw) + " kiosk" : ""})`;
export { dwTxt };
// Flagged rows whose DW hours include Training PKDW keep their flag, but carry this note.
const trainNote = r => !(r.tpkdw > 0) ? "" : r.tpkdw >= r.pkdw ? "all DW hours are Training PKDW" : `incl. ${fInt(r.tpkdw)} hrs Training PKDW`;
export { trainNote };

const pct = v => (v >= 0 ? "+" : "") + Math.round(v * 100) + "%";
const gap = r => (r.over >= 0 ? "+" : "−") + f1(Math.abs(r.over));
const regionName = r => String(r).replace(/^REGION/i, "Region");
const greet = a => a.region ? `Dear ${regionName(a.region)} Regional Manager and Cinema teams,` : "Dear Regional Managers and Cinema teams,";
const highOf = a => a.high || [];
const topN = a => a.highTop || 5;

// Footnote — the rules behind both lists.
const foot = a => {
  const week = a.multi
    ? `<b>Warnings this week</b> = days in that day's fiscal week (Wednesday to Tuesday), up to and including that day, the cinema was flagged.`
    : `<b>Warnings this week</b> = days in the running fiscal week (from ${wkStart(a.window[0])}, Wednesday to Tuesday) up to and including ${dayName(a.date)} this cinema was flagged.`;
  return `Productivity = Admits / total man-hours. Target is 14 (12 for protected cinemas), with a ±${a.tolerance} tolerance. <b>Below target</b> = daily workers used and productivity under target − ${a.tolerance}. <b>Far above target</b> = productivity over target + ${a.tolerance}; the ${topN(a)} highest by % above target are listed${a.multi ? " (each cinema once, on its highest day)" : ""}. ${week} A repeat count is a pattern, not one bad day. Previous-day figures only. Automated reminder.`;
};

// Palette — calm navy frame, one accent per section.
const C = {ink: "#1d2433", sub: "#5b6474", line: "#e4e7ee", soft: "#f5f6f9", navy: "#1f2a44",
  low: "#c2410c", lowBg: "#fff4ec", high: "#1d4ed8", highBg: "#eef3ff"};
const FONT = "font-family:Arial,Helvetica,sans-serif";

const th = (label, al = "left") => `<th style="${FONT};background:${C.soft};color:${C.sub};font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:.4px;padding:9px 10px;border-bottom:1px solid ${C.line};text-align:${al};white-space:nowrap">${label}</th>`;
const td = (v, al = "left", extra = "") => `<td style="${FONT};font-size:13px;color:${C.ink};padding:9px 10px;border-bottom:1px solid ${C.line};text-align:${al};vertical-align:middle;${extra}">${v}</td>`;
const pill = (text, color, bg) => `<span style="display:inline-block;background:${bg};color:${color};font-weight:bold;font-size:12px;padding:2px 8px;border-radius:10px;white-space:nowrap">${text}</span>`;
const sub = text => `<br><span style="color:${C.sub};font-size:11px">${text}</span>`;

const stat = (num, label, color) => `<td width="32%" style="${FONT};padding:14px 16px;background:#ffffff;border:1px solid ${C.line};border-top:3px solid ${color};vertical-align:top">
<div style="font-size:24px;font-weight:bold;color:${color};line-height:1.1">${num}</div><div style="font-size:12px;color:${C.sub};margin-top:4px">${label}</div></td>`;

const sectionHead = (color, bg, title, text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:22px 0 10px"><tr>
<td style="${FONT};border-left:4px solid ${color};background:${bg};padding:10px 14px">
<div style="font-size:15px;font-weight:bold;color:${color}">${title}</div><div style="font-size:13px;color:${C.ink};line-height:1.5;margin-top:2px">${text}</div></td></tr></table>`;

export function mailHTML(a) {
  const L = a.flagged, H = highOf(a);
  const withForm = !!formLink("", "");
  const dwSum = L.reduce((s, r) => s + r.pkdw, 0);
  // "Fill in reason" — a one-cell table carries the button colour, because Outlook desktop ignores padding and background on a bare link.
  const fillBtn = r => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:0 auto"><tr><td bgcolor="${C.navy}" style="background:${C.navy};border-radius:4px;padding:5px 11px;white-space:nowrap"><a href="${esc(formLink(r.cinema, r.date, r.code))}" target="_blank" title="Reason for ${esc(r.cinema)}, ${dateEN(r.date)}" style="color:#ffffff;font-weight:bold;font-size:12px;text-decoration:none;${FONT}">Fill in reason</a></td></tr></table>`;
  const dateCell = r => a.multi ? td(dShortEN(r.date), "left", "white-space:nowrap") : "";

  const lowRows = L.map(r => `<tr>${dateCell(r)}${td(esc(regionName(r.region)), "left", "white-space:nowrap")}${td(`<b>${esc(r.cinema)}</b>${trainNote(r) ? `<br><span style="display:inline-block;margin-top:3px;background:${C.highBg};color:${C.high};font-size:11px;font-weight:bold;padding:1px 7px;border-radius:9px">Note: ${trainNote(r)}</span>` : ""}`)}
${td(pill(r.warn + "× this week", r.warn >= 5 ? "#b91c1c" : C.low, r.warn >= 5 ? "#fde8e8" : C.lowBg), "center")}
${td(`<b style="color:${C.low}">${f1(r.prod)}</b> <span style="color:${C.sub}">/ ${r.target}</span>${sub(gap(r) + " vs target")}`, "center", "white-space:nowrap")}
${td(`<b>${fInt(r.pkdw)}</b>${sub(`${fInt(r.spkdw)} station + ${fInt(r.tpkdw)} training${r.kpkdw ? " + " + fInt(r.kpkdw) + " kiosk" : ""}`)}`, "right", "white-space:nowrap")}
${td(fInt(r.admits), "right")}${td(fInt(r.mh), "right")}${withForm ? td(fillBtn(r), "center", "padding:9px 8px") : ""}</tr>`).join("");
  const lowTable = L.length ? `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;border:1px solid ${C.line}">
<tr>${a.multi ? th("Date") : ""}${th("Region")}${th("Cinema")}${th("Warnings", "center")}${th("Prod / Target", "center")}${th("DW hrs", "right")}${th("Admits", "right")}${th("Total MH", "right")}${withForm ? th("Reason", "center") : ""}</tr>
${lowRows}</table>` : `<p style="${FONT};font-size:13px;color:${C.sub};margin:0">No cinema used daily workers below target${a.multi ? " in this period" : " on this day"}.</p>`;

  const highRows = H.map((r, i) => `<tr>${td(`<span style="display:inline-block;width:22px;height:22px;line-height:22px;border-radius:11px;background:${C.highBg};color:${C.high};font-weight:bold;font-size:12px;text-align:center">${i + 1}</span>`, "center", "width:36px")}
${dateCell(r)}${td(esc(regionName(r.region)), "left", "white-space:nowrap")}${td(`<b>${esc(r.cinema)}</b>`)}
${td(`<b style="color:${C.high}">${f1(r.prod)}</b> <span style="color:${C.sub}">/ ${r.target}</span>`, "center", "white-space:nowrap")}
${td(pill(pct(r.overPct), C.high, C.highBg), "center")}
${td(fInt(r.admits), "right")}${td(fInt(r.mh), "right")}${td(r.pkdw ? fInt(r.pkdw) : `<span style="color:${C.sub}">0</span>`, "right")}</tr>`).join("");
  const highTable = H.length ? `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;border:1px solid ${C.line}">
<tr>${th("#", "center")}${a.multi ? th("Date") : ""}${th("Region")}${th("Cinema")}${th("Prod / Target", "center")}${th("Above", "center")}${th("Admits", "right")}${th("Total MH", "right")}${th("DW hrs", "right")}</tr>
${highRows}</table>` : `<p style="${FONT};font-size:13px;color:${C.sub};margin:0">No cinema was far above target${a.multi ? " in this period" : " on this day"}.</p>`;

  const ask = withForm && L.length ? `<p style="${FONT};font-size:13px;color:${C.ink};line-height:1.5;margin:10px 0 0"><b>Cinema Managers:</b> please send the reason for each day below target with the <b>Fill in reason</b> button. Cinema and date are already filled in.</p>` : "";
  const share = formShare();
  const qrBlock = withForm && share.qr && L.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:14px 0 0"><tr>
<td style="padding:0 14px 0 0;vertical-align:middle"><a href="${esc(share.url)}" target="_blank"><img src="${esc(share.qr)}" width="96" height="96" alt="QR code: Fill in reason form" style="display:block;width:96px;height:96px;border:1px solid ${C.line}"></a></td>
<td style="${FONT};vertical-align:middle;font-size:13px;color:${C.ink};line-height:1.5"><b>Scan to fill in the reason</b><br><span style="color:${C.sub}">Choose your cinema and the alert date, then write the reason. Or open </span><a href="${esc(share.url)}" target="_blank" style="color:${C.high};font-weight:bold">${esc(share.url.replace(/^https?:\/\//, ""))}</a></td>
</tr></table>` : "";

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background:${C.soft}"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="760" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:760px;background:#ffffff;border:1px solid ${C.line}">
<tr><td style="${FONT};background:${C.navy};padding:18px 24px">
<div style="font-size:11px;font-weight:bold;letter-spacing:1.2px;color:#aab4cc;text-transform:uppercase">Productivity Alert${a.region ? " · " + esc(regionName(a.region)) : ""}</div>
<div style="font-size:20px;font-weight:bold;color:#ffffff;margin-top:4px">Daily-worker usage vs productivity</div>
<div style="font-size:13px;color:#d6dbe8;margin-top:4px">${a.multi ? `${dateEN(a.from)} to ${dateEN(a.date)}` : dateEN(a.date)}</div></td></tr>
<tr><td style="${FONT};padding:20px 24px 24px;font-size:14px;color:${C.ink};line-height:1.5">
<p style="margin:0 0 12px">${greet(a)}</p>
<p style="margin:0 0 16px">Please review the productivity below for ${when(a)}. Productivity <b>under target</b> means daily-worker hours were not matched by admits. Productivity <b>far above target</b> can mean the floor is understaffed for the admits, which puts service and the team at risk.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>
${stat(L.length, `below target${a.multi ? " (site × day)" : ""}`, C.low)}<td width="10" style="font-size:0">&nbsp;</td>${stat(H.length, `far above target (top ${topN(a)})`, C.high)}<td width="10" style="font-size:0">&nbsp;</td>${stat(fInt(dwSum), "DW hours at below-target sites", C.navy)}
</tr></table>
${sectionHead(C.low, C.lowBg, `Below target · ${L.length} ${L.length === 1 ? "cinema" : "cinemas"}`, "Daily workers were used while productivity stayed under target. Please check whether the DW hours were needed.")}
${lowTable}${ask}${qrBlock}
${sectionHead(C.high, C.highBg, `Far above target · top ${topN(a)}`, "Productivity well above target. Please check staffing and service levels on these days, and whether more people were needed.")}
${highTable}
<p style="font-size:11px;color:#8a909c;line-height:1.5;margin:20px 0 0;border-top:1px solid ${C.line};padding-top:12px">${foot(a)}</p>
</td></tr></table>
</td></tr></table>`;
}

export function mailText(a) {
  const L = a.flagged, H = highOf(a);
  const withForm = !!formLink("", "");
  const low = L.map((r, i) => `${i + 1}. ${a.multi ? dShortEN(r.date) + " | " : ""}${regionName(r.region)} | ${r.cinema}\n   ${r.warn}x this week · Prod ${f1(r.prod)} vs target ${r.target} (${gap(r)}) · DW ${dwTxt(r)} hrs · Admits ${fInt(r.admits)} · Total MH ${fInt(r.mh)}${trainNote(r) ? `\n   Note: ${trainNote(r)}` : ""}${withForm ? `\n   Fill in reason: ${formLink(r.cinema, r.date, r.code)}` : ""}`);
  const high = H.map((r, i) => `${i + 1}. ${a.multi ? dShortEN(r.date) + " | " : ""}${regionName(r.region)} | ${r.cinema}\n   Prod ${f1(r.prod)} vs target ${r.target} (${pct(r.overPct)}) · Admits ${fInt(r.admits)} · Total MH ${fInt(r.mh)} · DW ${fInt(r.pkdw)} hrs`);
  const share = formShare();
  const qrTxt = withForm && share.url && L.length ? `\nOr open ${share.url} and choose your cinema and the alert date.\n` : "";
  return `*Productivity Alert${a.region ? " · " + regionName(a.region) : ""} · ${whenTxt(a)}*\n\n${greet(a)}\n\nPlease review the productivity below. Under target = daily-worker hours not matched by admits. Far above target = the floor may be understaffed for the admits.\n\n` +
    `*BELOW TARGET · ${L.length}*\n${low.length ? low.join("\n") : "None."}\n${qrTxt}\n*FAR ABOVE TARGET · TOP ${topN(a)}*\n${high.length ? high.join("\n") : "None."}\n\n${foot(a).replace(/<\/?b>/g, "")}`;
}

/** Subject line, e.g. "Productivity Alert: below & above target - 15 Oct 2026" or "... - 16-18 Oct 2026 - Region 1". */
export function mailSubject(a) {
  const p = iso => { const d = asD(iso); return {d: d.getDate(), m: EN_MON[d.getMonth()], y: d.getFullYear()}; };
  const t = p(a.date);
  let when = `${t.d} ${t.m} ${t.y}`;
  if (a.multi) {
    const f = p(a.from);
    when = f.y !== t.y ? `${f.d} ${f.m} ${f.y} - ${when}` : f.m !== t.m ? `${f.d} ${f.m} - ${when}` : `${f.d}-${when}`;
  }
  return `Productivity Alert: below & above target - ${when}${a.region ? " - " + regionName(a.region) : ""}`;
}

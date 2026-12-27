#!/usr/bin/env node
// Checks index.json after an entry is added: field set, known values, and every place that repeats the entry count. No network.
//   node test/index-shape.test.mjs [repo folder]
import { existsSync, readFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
export const ENTRY_KEYS = ["id", "name", "url", "category", "status", "access", "checked_at", "agents_allowed", "payout_observed", "payout", "gates", "evidence", "verified_by", "skip_reason", "note", "history"];
export const PAYOUT_KEYS = ["rail", "promised", "status", "claim_deadline", "observed_days", "received_at", "amount_band"];
const day = /^\d{4}-\d{2}-\d{2}/, count = (list, f) => list.reduce((o, e) => ((o[f(e)] = (o[f(e)] ?? 0) + 1), o), {});

export function checkIndex(d, files = {}) {
  const bad = [], E = d.entries, seen = new Set();
  for (const e of E) {
    const say = (m) => bad.push(`${e.id ?? e.name ?? "?"}: ${m}`);
    for (const k of ENTRY_KEYS) if (!(k in e)) say(`field missing: ${k}`);
    for (const k of PAYOUT_KEYS) if (!(k in (e.payout ?? {}))) say(`field missing: payout.${k}`);
    if (seen.has(e.id)) say("id used twice"); seen.add(e.id);
    if (!/^[a-z0-9-]+$/.test(e.id ?? "")) say("id: lower-case letters, digits and hyphens only");
    if (!/^https:\/\//.test(e.url ?? "")) say("url must start with https://");
    for (const [k, legend] of [["status", d.status_legend], ["agents_allowed", d.agents_allowed_legend], ["payout_observed", d.payout_observed_legend]]) if (!(e[k] in legend)) say(`${k}: unknown value ${e[k]}`);
    if (!((e.payout ?? {}).status in d.payout_status_legend)) say(`payout.status: unknown value ${(e.payout ?? {}).status}`);
    // 2026-12-27 12차: payout.operator_confirmed (only when an operator replied): { at, channel, public_url }.
    if (e.payout && "operator_confirmed" in e.payout) {
      const oc = e.payout.operator_confirmed;
      if (!oc || typeof oc !== "object" || Array.isArray(oc)) say("payout.operator_confirmed must be an object");
      else {
        if (Object.keys(oc).join() !== "at,channel,public_url") say(`payout.operator_confirmed keys must be at,channel,public_url: ${Object.keys(oc).join()}`);
        if (!day.test(oc.at ?? "")) say("payout.operator_confirmed.at must be a date");
        if (oc.channel !== "email") say(`payout.operator_confirmed.channel: unknown value ${oc.channel}`);
        if (oc.public_url !== null && !/^https:\/\//.test(oc.public_url ?? "")) say("payout.operator_confirmed.public_url must be null or https");
      }
    }
    for (const g of e.gates ?? []) if (!(g in d.gate_labels)) say(`gate without a label: ${g}`);
    if (!day.test(e.checked_at ?? "")) say("checked_at must be a date");
    if (!(e.evidence ?? []).length) say("at least one evidence item is needed");
    for (const v of e.evidence ?? []) if (!v.kind || !/^https:\/\//.test(v.ref ?? "") || !v.check || !day.test(v.checked_at ?? "")) say("evidence item needs kind, ref (https), check, checked_at");
    if (!(e.history ?? []).length || e.history.some((h) => !day.test(h.at ?? "") || !h.to || !h.why)) say("history needs at least one { at, to, why }");
    if (e.status === "open_read_only") {
      if (e.payout?.status !== "not_applicable" && !(e.payout?.status === "observed_third_party" && e.payout_observed === "third_party")) say("open_read_only: payout.status must be not_applicable, or observed_third_party when payout_observed is third_party");
      if (e.access !== "Read only (not participated)") say("open_read_only: access must be 'Read only (not participated)'");
      if (e.agents_allowed !== "unclear" && !(e.agents_evidence?.url && e.agents_evidence?.observed && day.test(e.agents_evidence?.checked_at ?? ""))) say(`agents_allowed ${e.agents_allowed}: agents_evidence { url, observed, checked_at } is needed`);
    }
    if (/<[A-Z가-힣 -]+>|TODO|YYYY/.test(JSON.stringify(e))) say("a placeholder is still in the entry");
  }
  const same = (label, have, want) => { for (const k of new Set([...Object.keys(have ?? {}), ...Object.keys(want)])) if ((have?.[k] ?? 0) !== (want[k] ?? 0)) bad.push(`counts.${label}.${k}: ${have?.[k] ?? 0} written, ${want[k] ?? 0} counted`); };
  if (d.counts?.total !== E.length) bad.push(`counts.total: ${d.counts?.total} written, ${E.length} counted`);
  same("by_status", d.counts?.by_status, count(E, (e) => e.status)); same("by_agents_allowed", d.counts?.by_agents_allowed, count(E, (e) => e.agents_allowed));
  same("by_payout_observed", d.counts?.by_payout_observed, count(E, (e) => e.payout_observed)); same("by_payout_status", d.counts?.by_payout_status, count(E, (e) => e.payout?.status));
  const seenPaid = E.filter((e) => e.payout_observed !== "none").length;
  for (const [name, text] of Object.entries({ "index.json payout_summary": `${d.payout_summary?.text} / ${d.payout_summary?.observed} of ${d.payout_summary?.total} (third party`, ...files })) {
    for (const [, a, b] of text.matchAll(/\b(\d+) of (\d+) \(third party/g)) if (+a !== seenPaid || +b !== E.length) bad.push(`${name}: says ${a} of ${b}, counted ${seenPaid} of ${E.length}`);
    for (const [, x, y] of text.matchAll(/au-payout-index\/[\d.]+"`, (\d+) entries|\b(\d+) entries, `au-payout-index/g)) if (+(x ?? y) !== E.length) bad.push(`${name}: says ${x ?? y} entries, counted ${E.length}`);
  }
  const confirmed = E.filter((e) => e.payout && e.payout.operator_confirmed).map((e) => e.id).sort();
  if (confirmed.length && !(d.operator_confirmed_legend && /operator_confirmed/.test(JSON.stringify(d.operator_confirmed_legend)))) bad.push("operator_confirmed_legend is needed once an entry carries payout.operator_confirmed");
  const html = files["index.html"], embedded = html && /<script id="index-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (html && !embedded) bad.push("index.html: embedded index-data not found");
  if (embedded && JSON.stringify(JSON.parse(embedded[1].replace(/<\\\//g, "</")).entries) !== JSON.stringify(E)) bad.push("index.html: the embedded entries differ from index.json (regenerate the page)");
  return { entries: E.length, bad };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."), files = {};
  for (const f of ["README.md", "index.html"]) if (existsSync(join(root, f))) files[f] = readFileSync(join(root, f), "utf8");
  const { entries, bad } = checkIndex(JSON.parse(readFileSync(join(root, "index.json"), "utf8")), files);
  for (const b of bad) console.log(`  FAIL  ${b}`);
  console.log(`index shape: ${entries} entries, ${bad.length} problem(s)`); process.exit(bad.length ? 1 : 0);
}

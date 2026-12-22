#!/usr/bin/env node
// make-closing.mjs — "Closing in 72h / Just Opened": a small static JSON built from index.json.
//   node .github/scripts/make-closing.mjs [--index index.json] [--deadlines deadlines.json] [--out closing.json] [--hours 72] [--new-days 7] [--baseline 2026-12-22] [--now ISO]
// Where a closing time comes from, in this order (each item says which one was used):
//   1. the entry's own field  closes_at  (ISO 8601 with a zone), if the index has it;
//   2. deadlines.json  { "<id>": { "closes_at": "…", "opened_at": "…" } };
//   3. a date AND time AND zone (UTC, Z or KST) written next to "ends / closes / deadline / close / period" in the entry's own text.
// A date without a time or zone, or without a year, is never guessed: the entry is printed under "needs a date" so it can be added to deadlines.json.
// Only typed index fields are copied out: no note, no free text.
import { pathToFileURL } from "node:url";
import { iso, day, hostOf, readJsonFile, writeJsonFile, arg, DISCLAIMER } from "./lib-feeds.mjs";
export const HOUR_MS = 3_600_000;
const KEYWORD = /\b(ends?|closes?|close|deadline|period|until|through)\b/i, PAST = /\b(closed|ended|expired)\b/i;
const STAMP = /(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|UTC|KST)\b/g;
const LOOSE = /\b(?:\d{4}-)?\d{1,2}-\d{1,2}\b/;
/** Every zone-qualified time written in a deadline phrase of this text. [] when there is none. */
export function stampsIn(text) {
  const out = [];
  for (const seg of String(text ?? "").split(/[;·]|\.\s/)) {
    if (!KEYWORD.test(seg) || (PAST.test(seg) && !KEYWORD.test(seg.replace(PAST, "")))) continue;
    for (const m of seg.matchAll(STAMP)) { const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) - (m[7] === "KST" ? 9 * HOUR_MS : 0); if (Number.isFinite(ms)) out.push(ms); }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
const textsOf = (e) => [e?.payout?.expected_by_basis, e?.note, e?.payout?.promised];
const hasLooseDeadline = (e) => textsOf(e).some((t) => String(t ?? "").split(/[;·]|\.\s/).some((seg) => KEYWORD.test(seg) && !PAST.test(seg) && LOOSE.test(seg)));
const isOpen = (e) => e.status !== "excluded_safe" && e.status !== "risk_warning" && !(e.gates ?? []).includes("closed");
const parseStamp = (v) => (typeof v === "string" && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) ? Date.parse(v) : undefined);
const clean = (v, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
/** The typed fields copied into a feed item. No free text. */
export const card = (e) => ({ id: clean(e.id, 80), name: clean(e.name), url: clean(e.url, 300), host: hostOf(e.url), category: e.category ?? null, status: e.status, agents_allowed: e.agents_allowed, payout_observed: e.payout_observed, payout_rail: clean(e.payout?.rail, 60) || null, amount_band: e.payout?.amount_band ?? null, gates: (e.gates ?? []).map((g) => clean(g, 40)).slice(0, 20), checked_at: e.checked_at ?? null });
/** → { closes: ms | undefined, basis, later: [ms] }. The first time still ahead is the one reported; later ones are listed. */
export function closingOf(e, deadlines, nowMs) {
  const field = parseStamp(e.closes_at), side = parseStamp(deadlines?.[e.id]?.closes_at);
  if (field !== undefined) return { closes: field, basis: "index field closes_at", later: [] };
  if (side !== undefined) return { closes: side, basis: "deadlines.json", later: [] };
  const all = textsOf(e).flatMap(stampsIn), ahead = [...new Set(all)].filter((ms) => ms > nowMs).sort((a, b) => a - b);
  if (ahead.length) return { closes: ahead[0], basis: "date, time and zone written in the entry's own text", later: ahead.slice(1) };
  return { closes: undefined, basis: null, later: [], passed: all.length > 0 };
}
export function buildClosing(index, { nowMs = Date.now(), hours = 72, newDays = 7, deadlines = {}, baseline = null } = {}) {
  const entries = Array.isArray(index?.entries) ? index.entries : [], closing = [], needsDate = [];
  for (const e of entries) {
    if (!isOpen(e)) continue;
    const c = closingOf(e, deadlines, nowMs);
    if (c.closes === undefined) { if (!c.passed && hasLooseDeadline(e)) needsDate.push(e.id); continue; }
    if (c.closes <= nowMs || c.closes > nowMs + hours * HOUR_MS) continue;
    closing.push({ ...card(e), closes_at: iso(c.closes), hours_left: Math.floor((c.closes - nowMs) / HOUR_MS), closes_at_basis: c.basis, ...(c.later.length ? { later_dates: c.later.slice(0, 4).map(iso) } : {}) });
  }
  closing.sort((a, b) => (a.closes_at < b.closes_at ? -1 : a.closes_at > b.closes_at ? 1 : a.id < b.id ? -1 : 1));
  // "Just opened": an opening date the index states (opened_at), else the day the entry first appeared in the index.
  // Entries first listed on the baseline day (the day the index itself started) are not counted as new.
  const firstListed = (e) => (Array.isArray(e.history) && e.history.length ? e.history.map((h) => h.at).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? "")).sort()[0] : undefined);
  const base = baseline ?? entries.map(firstListed).filter(Boolean).sort()[0] ?? null, fromDay = day(nowMs - newDays * 24 * HOUR_MS), today = day(nowMs), opened = [];
  for (const e of entries) {
    if (!isOpen(e)) continue;
    const stated = (typeof e.opened_at === "string" && e.opened_at.slice(0, 10)) || (typeof deadlines?.[e.id]?.opened_at === "string" && deadlines[e.id].opened_at.slice(0, 10)) || null, listed = firstListed(e);
    if (stated && /^\d{4}-\d{2}-\d{2}$/.test(stated) && stated >= fromDay && stated <= today) opened.push({ ...card(e), opened_on: stated, opened_basis: "opening date stated in the index" });
    else if (!stated && listed && listed > (base ?? "") && listed >= fromDay && listed <= today) opened.push({ ...card(e), opened_on: listed, opened_basis: "first listed in the index on this day" });
  }
  opened.sort((a, b) => (a.opened_on > b.opened_on ? -1 : a.opened_on < b.opened_on ? 1 : a.id < b.id ? -1 : 1));
  const doc = { schema: "au-payout-closing/1", generated_at: iso(nowMs), index_generated_at: index?.generated_at ?? null, window: { closing_within_hours: hours, opened_within_days: newDays, index_baseline_day: base },
    note: `Closing times are copied from the index (field, deadlines.json, or a date with time and zone in the entry's text). hours_left is counted at generated_at; recompute it from closes_at. ${DISCLAIMER}`,
    counts: { closing: closing.length, just_opened: opened.length, open_entries_without_a_closing_time: entries.filter((e) => isOpen(e) && closingOf(e, deadlines, nowMs).closes === undefined).length }, closing, just_opened: opened };
  doc.lines = [`Closing within ${hours}h — ${closing.length} (as of ${doc.generated_at})`, ...closing.map((c) => `- ${c.name} — closes ${c.closes_at} (${c.hours_left}h left) · agents: ${c.agents_allowed} · payout observed: ${c.payout_observed} · ${c.url}`), `Just opened (last ${newDays} days) — ${opened.length}`, ...opened.slice(0, 20).map((o) => `- ${o.name} — ${o.opened_on} (${o.opened_basis}) · agents: ${o.agents_allowed} · ${o.url}`)];
  return { doc, needsDate };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), index = readJsonFile(arg(a, "--index", "index.json"));
  if (!index || !Array.isArray(index.entries)) { console.error("index.json could not be read"); process.exit(2); }
  const { doc, needsDate } = buildClosing(index, { nowMs: arg(a, "--now") ? Date.parse(arg(a, "--now")) : Date.now(), hours: Number(arg(a, "--hours", 72)), newDays: Number(arg(a, "--new-days", 7)), deadlines: readJsonFile(arg(a, "--deadlines", "deadlines.json"), {}), baseline: arg(a, "--baseline", null) });
  writeJsonFile(arg(a, "--out", "closing.json"), doc); console.log(doc.lines.join("\n"));
  if (needsDate.length) console.log(`Needs a date (a deadline is written without a time, zone or year — add closes_at to deadlines.json): ${needsDate.join(", ")}`);
}

// lib-feeds.mjs — shared by make-paid-week.mjs, make-changes.mjs and make-closing.mjs.
// Rules that hold for every feed built here:
//   - only counts, sums, dates and index fields are written: no winner name, handle, wallet or transaction hash;
//   - a source that cannot be read is reported as "unreadable", never as zero;
//   - GET only, https only, one request per source per run (plus a bounded number of pages where stated).
import { createHash } from "node:crypto"; import { readFileSync, writeFileSync, existsSync } from "node:fs";
export const USER_AGENT = "payout-skip-index-feeds (+https://github.com/remtion/payout-skip-index)";
export const DISCLAIMER = "Observed facts read from public pages, with dates. Not a rating or a recommendation, and no payment is promised.";
export async function getText(url, { fetchImpl = fetch, timeoutMs = 15000, maxBytes = 3_000_000, accept = "application/json, text/html;q=0.8" } = {}) {
  let u; try { u = new URL(url); } catch { return { error: "not an address" }; }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && u.hostname === "127.0.0.1")) return { error: "refused: https only" };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
  try { const r = await fetchImpl(u, { method: "GET", headers: { accept, "user-agent": USER_AGENT }, redirect: "follow", signal: ctl.signal }); const text = await r.text(); if (text.length > maxBytes) return { status: r.status, error: `answer over ${maxBytes} bytes` }; return r.ok ? { status: r.status, text } : { status: r.status, error: `HTTP ${r.status}` }; }
  catch (e) { return { error: e?.name === "AbortError" ? `no answer in ${timeoutMs} ms` : `request failed (${String(e?.cause?.code ?? e?.message ?? e).slice(0, 60)})` }; } finally { clearTimeout(t); }
}
export const parseJson = (text) => { try { return JSON.parse(text); } catch { return undefined; } };
/** "6.62" → 6620000 (millionths of a dollar), so sums carry no floating-point error. undefined when it is not a plain amount. */
export function toMicro(v) { const s = String(v ?? "").replace(/[$,\s]/g, ""); if (!/^\d+(\.\d{1,6})?$/.test(s)) return undefined; const [a, b = ""] = s.split("."); return Number(a) * 1_000_000 + Number((b + "000000").slice(0, 6)); }
export const usd = (micro) => Math.round(micro / 10_000) / 100;
export const money = (micro) => `$${usd(micro).toFixed(2)}`;
export const day = (ms) => new Date(ms).toISOString().slice(0, 10);
export const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
export const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const readJsonFile = (path, fallback = null) => (existsSync(path) ? parseJson(readFileSync(path, "utf8")) ?? fallback : fallback);
export const writeJsonFile = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
// ── the change log: typed events, newest first, added to but never rewritten ──
export const CHANGES_SCHEMA = "au-payout-changes/1", MAX_EVENTS = 3000;
export const eventId = (e) => createHash("sha1").update([e.entry, e.kind, JSON.stringify(e.from ?? null), JSON.stringify(e.to ?? null), e.at].join("|")).digest("hex").slice(0, 12);
export function emptyChanges(nowMs) { return { schema: CHANGES_SCHEMA, note: `Typed changes to the index, newest first. ${DISCLAIMER}`, baseline_at: day(nowMs), generated_at: iso(nowMs), events: [] }; }
/** Adds events that are not there yet. Returns how many were added. Existing events are left as they are. */
export function appendEvents(log, events, nowMs) {
  const have = new Set(log.events.map((e) => e.id)); let added = 0;
  for (const e of events) { const id = eventId(e); if (have.has(id)) continue; have.add(id); log.events.unshift({ id, ...e }); added++; }
  log.events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)); if (log.events.length > MAX_EVENTS) log.events.length = MAX_EVENTS;
  if (added) log.generated_at = iso(nowMs); return added;
}
export const arg = (argv, name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback; };

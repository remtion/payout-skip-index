#!/usr/bin/env node
// first-call-notes.mjs — what the index's own runs saw on a first request to an entry's API or page: the request, the client, the result
// and the day. Observations only. A note has no free text, so it cannot carry advice, a cause or a way around a block. No dependencies.
//
//   node .github/scripts/first-call-notes.mjs [--file first-call-notes.json] [--index index.json] [--today YYYY-MM-DD]
//       checks the file and prints every note as the line a page will show; exit 1 when a note is refused.
//
// first-call-notes.json:  { "schema": "au-payout-first-call/1", "notes": { "<entry id>": [ <note>, … ] } }
// A note:
//   observed_on           day of the run, YYYY-MM-DD                                             required
//   request               method and path only, e.g. "POST /api/skill-cup/compete"               required   (no host, no query string)
//   client                one of CLIENTS                                                         required
//   user_agent            "default" when the client's own default User-Agent was sent            optional   (no other value is stored)
//   status                HTTP status, 100–599                                                   one of status / error is required
//   error                 one of ERRORS (no HTTP response arrived)
//   code                  a code the response itself showed, e.g. "Cloudflare 1010"              optional
//   times                 how many times it was seen that day, 1–999                             optional
//   also_observed         { request, status | error [, code] } — another request with the SAME client on the same day            optional
//   operator_notified_on  day the operator was told                                              optional
//   not_observed_since    day a re-check no longer saw it                                        optional
// Any other key is refused. also_observed cannot name another client or User-Agent: "it answers when you send something else" is a way
// around a block, not an observation.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const NOTES_SCHEMA = "au-payout-first-call/1";
export const CLIENTS = ["python-urllib", "python-requests", "python-httpx", "python-aiohttp", "curl", "node-fetch", "go-http", "browser", "other"];
export const ERRORS = { connection_reset: "connection reset", remote_disconnected: "connection closed without a response", timeout: "no response (timeout)", tls_error: "TLS error", dns_error: "name not resolved", empty_response: "empty response" };
const KEYS = new Set(["observed_on", "request", "client", "user_agent", "status", "error", "code", "times", "also_observed", "operator_notified_on", "not_observed_since"]);
const ALSO_KEYS = new Set(["request", "status", "error", "code"]);
const REQUEST = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\/[A-Za-z0-9._~\-\/{}:]{0,119})$/;
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

function resultProblems(o, where) {
  const out = [];
  if (o.status !== undefined && !(Number.isInteger(o.status) && o.status >= 100 && o.status <= 599)) out.push(`${where}status must be a whole number from 100 to 599`);
  if (o.error !== undefined && !Object.hasOwn(ERRORS, o.error)) out.push(`${where}error must be one of: ${Object.keys(ERRORS).join(", ")}`);
  if (o.status === undefined && o.error === undefined) out.push(`${where}needs status or error`);
  if (o.code !== undefined && !(typeof o.code === "string" && /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(o.code))) out.push(`${where}code is a short code the response showed (letters, digits, space . _ -), at most 40 characters`);
  return out;
}
function requestProblems(v, where) {
  if (typeof v !== "string" || !REQUEST.test(v)) return [`${where}request is a method and a path, e.g. "POST /api/submit" (no host, no query string, at most 120 characters)`];
  if (/0x[0-9a-fA-F]{16,}|[A-Za-z0-9]{32,}/.test(v)) return [`${where}request holds what looks like an address, a key or an id; write {id} in its place`];
  return [];
}

/** { ok: true, note } with the note in a fixed key order, or { ok: false, reasons }. `latest` is the last day a note may carry. */
export function validateNote(raw, { latest } = {}) {
  if (!isObj(raw)) return { ok: false, reasons: ["a note is an object"] };
  const r = [], extra = Object.keys(raw).filter((k) => !KEYS.has(k));
  if (extra.length) r.push(`unknown key${extra.length > 1 ? "s" : ""}: ${extra.join(", ")} (a note has no free text)`);
  if (!isDay(raw.observed_on)) r.push("observed_on is a day, YYYY-MM-DD");
  else if (latest && raw.observed_on > latest) r.push(`observed_on is after ${latest}`);
  r.push(...requestProblems(raw.request, ""));
  if (!CLIENTS.includes(raw.client)) r.push(`client must be one of: ${CLIENTS.join(", ")}`);
  if (raw.user_agent !== undefined && raw.user_agent !== "default") r.push(`user_agent can only be "default" (the client's own default was sent); other values are not stored`);
  r.push(...resultProblems(raw, ""));
  if (raw.times !== undefined && !(Number.isInteger(raw.times) && raw.times >= 1 && raw.times <= 999)) r.push("times is a whole number from 1 to 999");
  if (raw.also_observed !== undefined) {
    const a = raw.also_observed;
    if (!isObj(a)) r.push("also_observed is an object");
    else {
      const more = Object.keys(a).filter((k) => !ALSO_KEYS.has(k));
      if (more.length) r.push(`also_observed: unknown key${more.length > 1 ? "s" : ""}: ${more.join(", ")} (it is the same client on the same day; another client or User-Agent cannot be named)`);
      r.push(...requestProblems(a.request, "also_observed: "), ...resultProblems(a, "also_observed: "));
      if (a.request === raw.request) r.push("also_observed: the request is the same as the note's own");
    }
  }
  for (const k of ["operator_notified_on", "not_observed_since"]) if (raw[k] !== undefined) {
    if (!isDay(raw[k])) r.push(`${k} is a day, YYYY-MM-DD`);
    else if (isDay(raw.observed_on) && raw[k] < raw.observed_on) r.push(`${k} is before observed_on`);
    else if (latest && raw[k] > latest) r.push(`${k} is after ${latest}`);
  }
  if (r.length) return { ok: false, reasons: r };
  const note = {}; for (const k of KEYS) if (raw[k] !== undefined) note[k] = k === "also_observed" ? Object.fromEntries([...ALSO_KEYS].filter((x) => raw[k][x] !== undefined).map((x) => [x, raw[k][x]])) : raw[k];
  return { ok: true, note };
}

const resultText = (o) => [o.status !== undefined ? `HTTP ${o.status}` : "", o.error !== undefined ? ERRORS[o.error] : ""].filter(Boolean).join("; ") + (o.code ? ` (${o.code})` : "");
/** The parts of the one line a page shows. `code` parts are requests; the rest is fixed wording around the note's own values. */
export function noteParts(n) {
  const parts = [{ text: `${n.observed_on} — ` }, { code: n.request }, { text: ` with ${n.client}${n.user_agent === "default" ? " (default User-Agent)" : ""}: ${resultText(n)}${n.times > 1 ? `, ${n.times} times` : ""}.` }];
  if (n.also_observed) parts.push({ text: " Same day, same client: " }, { code: n.also_observed.request }, { text: ` answered ${resultText(n.also_observed)}.` });
  if (n.operator_notified_on) parts.push({ text: ` Operator notified ${n.operator_notified_on}.` });
  if (n.not_observed_since) parts.push({ text: ` Not observed on re-check ${n.not_observed_since}.` });
  return parts;
}
/** A short form for a page description: the day, the result, the request and the client. */
export const noteShort = (n) => `first call ${n.observed_on}: ${resultText(n)} on ${n.request} with ${n.client}${n.user_agent === "default" ? " (default User-Agent)" : ""}`;
export const noteLine = (n) => noteParts(n).map((p) => p.code ?? p.text).join("");

/**
 * Notes per entry id, newest first, from first-call-notes.json and from an entry's own first_call_notes in index.json.
 * A refused note is left out and reported; it never reaches a page.
 */
export function collectNotes(file, index, { latest } = {}) {
  const byEntry = new Map(), problems = [], ids = new Set((Array.isArray(index?.entries) ? index.entries : []).filter(isObj).map((e) => e.id));
  const take = (id, list, from) => {
    if (!Array.isArray(list)) { problems.push({ entry: id, index: null, from, reasons: ["the notes of an entry are a list"] }); return; }
    list.forEach((raw, i) => { const v = validateNote(raw, { latest }); if (v.ok) byEntry.set(id, [...(byEntry.get(id) ?? []), v.note]); else problems.push({ entry: id, index: i, from, reasons: v.reasons }); });
  };
  if (file !== null && file !== undefined) {
    if (!isObj(file) || file.schema !== NOTES_SCHEMA || !isObj(file.notes)) problems.push({ entry: null, index: null, from: "first-call-notes.json", reasons: [`the file needs "schema": "${NOTES_SCHEMA}" and a "notes" object`] });
    else for (const [id, list] of Object.entries(file.notes)) { if (!ids.has(id)) problems.push({ entry: id, index: null, from: "first-call-notes.json", reasons: ["no entry with this id in index.json"] }); else take(id, list, "first-call-notes.json"); }
  }
  for (const e of Array.isArray(index?.entries) ? index.entries : []) if (isObj(e) && e.first_call_notes !== undefined) take(e.id, e.first_call_notes, "index.json");
  for (const [id, list] of byEntry) {
    const seen = new Set(), unique = list.filter((n) => { const k = JSON.stringify(n); return !seen.has(k) && seen.add(k); });
    byEntry.set(id, unique.sort((a, b) => (a.observed_on < b.observed_on ? 1 : a.observed_on > b.observed_on ? -1 : a.request < b.request ? -1 : 1)));
  }
  return { byEntry, problems };
}

/** The last day a note may carry: one day after the index's own newest date, so a build never depends on the clock. */
export function latestDay(index) {
  const days = [typeof index?.generated_at === "string" ? index.generated_at.slice(0, 10) : "", ...(Array.isArray(index?.entries) ? index.entries : []).map((e) => (isObj(e) && typeof e.checked_at === "string" ? e.checked_at.slice(0, 10) : ""))].filter(isDay).sort();
  const last = days.pop(); if (!last) return undefined;
  return new Date(Date.parse(`${last}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2), arg = (name, fallback) => { const i = a.indexOf(name); return i >= 0 && a[i + 1] ? a[i + 1] : fallback; };
  let file, index;
  try { file = JSON.parse(readFileSync(arg("--file", "first-call-notes.json"), "utf8")); } catch (error) { console.error(`first-call-notes.json cannot be read: ${error.message}`); process.exit(2); }
  try { index = JSON.parse(readFileSync(arg("--index", "index.json"), "utf8")); } catch (error) { console.error(`index.json cannot be read: ${error.message}`); process.exit(2); }
  const today = arg("--today", new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)), { byEntry, problems } = collectNotes(file, index, { latest: today });
  for (const [id, list] of byEntry) for (const n of list) console.log(`${id}: ${noteLine(n)}`);
  for (const p of problems) console.error(`REFUSED ${p.entry ?? "(file)"}${p.index === null ? "" : ` #${p.index + 1}`}: ${p.reasons.join("; ")}`);
  console.log(`${[...byEntry.values()].reduce((s, l) => s + l.length, 0)} note(s) accepted, ${problems.length} refused`);
  process.exit(problems.length ? 1 : 0);
}

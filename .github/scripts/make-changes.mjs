#!/usr/bin/env node
// make-changes.mjs — keeps changes.json: a typed, append-only list of what changed in index.json (read by GET /watch).
//   node .github/scripts/make-changes.mjs [--index index.json] [--state changes.state.json] [--out changes.json] [--deadlines deadlines.json] [--answers answers.json] [--backfill] [--now ISO]
// au-102: also records the derived lifecycle state (open → closed_awaiting_result → paid_after_close / overdue / closed → archived) as kind "lifecycle",
// and dates every event with the KST day of the run that noticed it, so a poller asking "since yesterday" sees clock-driven changes too.
// Each run compares index.json with the snapshot saved by the previous run (changes.state.json), appends one event per changed field,
// and saves the new snapshot. Running it twice on the same index adds nothing. Events carry field values only: no note, no free text.
//   --backfill (first run only): also writes one "listed" event per entry and the status steps already recorded in each entry's history[].
import { pathToFileURL } from "node:url";
import { readJsonFile, writeJsonFile, appendEvents, emptyChanges, arg } from "./lib-feeds.mjs";
import { closingOf } from "./make-closing.mjs";
import { lifecycleOf, kstDay } from "./make-lifecycle.mjs";
/** kind → group. GET /watch?kinds=status,payout,deadline,conditions filters by group. */
export const GROUP = { listed: "status", delisted: "status", status: "status", lifecycle: "status", check_answered: "status", correction_accepted: "status", external_check: "payout", payout_observed: "payout", payout_status: "payout", payout_received_at: "payout", payout_expected_by: "payout", payout_rail: "payout", payout_amount_band: "payout",
  ledger_paid_mainnet: "payout", ledger_paid_testnet: "payout", ledger_paid_network_unstated: "payout", closes_at: "deadline", claim_deadline: "deadline", claim_by: "deadline",
  agents_allowed: "conditions", gate_added: "conditions", gate_removed: "conditions", terms_unverified: "conditions" };
/** Fable live QA (2026-12-24): every new event carries a cause. Readers classify setup-era events (at <= 2026-12-24)
 *  at read time; events after that day without one are never published. site_change = the site changed;
 *  evidence_added = a payout/evidence observation was added; our_correction = we fixed our own record. */
export const CAUSES = ["site_change", "evidence_added", "our_correction"];
const v = (x) => (x === undefined ? null : x);
/** The tracked fields of one entry, as plain values. */
export function snapshotOf(e, deadlines = {}, nowMs = undefined) {
  const c = closingOf(e, deadlines, 0), p = e.payout ?? {};
  return { ...(nowMs === undefined ? {} : { lifecycle: lifecycleOf(e, { nowMs, deadlines }).state }), status: v(e.status), agents_allowed: v(e.agents_allowed), payout_observed: v(e.payout_observed), payout_status: v(p.status), payout_received_at: v(p.received_at), payout_expected_by: v(p.expected_by), payout_rail: v(p.rail), payout_amount_band: v(p.amount_band),
    claim_deadline: v(p.claim_deadline), claim_by: v(p.claim_by), closes_at: c.closes !== undefined ? new Date(c.closes).toISOString().replace(/\.\d{3}Z$/, "Z") : null, terms_unverified: Boolean(e.terms_unverified), gates: [...(e.gates ?? [])].map(String).sort() };
}
export function diffIndex(prevState, index, { at, deadlines = {}, nowMs = undefined, cause = "site_change" }) {
  if (!CAUSES.includes(cause)) throw new Error(`unknown cause: ${cause}`);
  const events = [], next = {}, prev = prevState?.entries ?? null;
  for (const e of index.entries) {
    const now = snapshotOf(e, deadlines, nowMs), was = prev?.[e.id]; next[e.id] = now;
    if (!prev) continue;                                            // no snapshot yet: this run only records the baseline
    if (!was) { events.push({ at, entry: e.id, kind: "listed", from: null, to: now.status, cause }); continue; }
    for (const k of Object.keys(now)) {
      if (!(k in was)) continue;                                    // a field this snapshot did not track before: record it, raise no event
      if (k === "gates") { for (const g of now.gates) if (!was.gates?.includes(g)) events.push({ at, entry: e.id, kind: "gate_added", from: null, to: g, cause }); for (const g of was.gates ?? []) if (!now.gates.includes(g)) events.push({ at, entry: e.id, kind: "gate_removed", from: g, to: null, cause }); continue; }
      if (JSON.stringify(v(was[k])) !== JSON.stringify(now[k])) events.push({ at, entry: e.id, kind: k, from: v(was[k]), to: now[k], cause });
    }
  }
  if (prev) for (const id of Object.keys(prev)) if (!next[id]) events.push({ at, entry: id, kind: "delisted", from: prev[id].status ?? null, to: null, cause });
  return { events, state: { schema: "au-payout-changes-state/1", saved_at: at, entries: next } };
}
/**
 * au-103: one "check_answered" event per accepted answer in answers.json, dated the day it was accepted.
 * from = the kind of check, to = the ticket id, so the agent that answered can find its own ticket in GET /watch.
 * au-104: an accepted correction (ticket issue_<number>, check <entry id>:correction) becomes "correction_accepted" with to = "#<number>":
 * the issue number only, never an account name.
 */
export function answerEvents(answers, index) {
  const known = new Set((index?.entries ?? []).map((e) => e.id)), events = [];
  for (const a of Array.isArray(answers?.answers) ? answers.answers : []) {
    if (a?.status !== "accepted" || typeof a.check !== "string" || typeof a.ticket !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(a.on ?? "")) continue;
    const cut = a.check.lastIndexOf(":"), entry = a.check.slice(0, cut), kind = a.check.slice(cut + 1), issue = /^issue_(\d{1,6})$/.exec(a.ticket);
    if (cut < 1 || !known.has(entry) || !/^[a-z_]{1,40}$/.test(kind)) continue;
    if (issue && kind === "correction") events.push({ at: a.on, entry, kind: "correction_accepted", from: null, to: `#${issue[1]}` });
    else if (!issue && kind !== "correction" && /^ans_[0-9a-f]{6,32}$/.test(a.ticket)) events.push({ at: a.on, entry, kind: "check_answered", from: kind, to: a.ticket });
  }
  return events;
}
/** One "listed" event per entry on its first history day, and each status step history[] records. */
export function backfill(index) {
  const events = [];
  for (const e of index.entries) {
    const h = (e.history ?? []).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x?.at ?? "") && typeof x.to === "string"); if (!h.length) continue;
    events.push({ at: h[0].at, entry: e.id, kind: "listed", from: null, to: h[0].to });
    for (let i = 1; i < h.length; i++) if (h[i].to !== h[i - 1].to) events.push({ at: h[i].at, entry: e.id, kind: "status", from: h[i - 1].to, to: h[i].to });
  }
  return events;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), nowMs = arg(a, "--now") ? Date.parse(arg(a, "--now")) : Date.now(), index = readJsonFile(arg(a, "--index", "index.json"));
  if (!index || !Array.isArray(index.entries)) { console.error("index.json could not be read"); process.exit(2); }
  const statePath = arg(a, "--state", "changes.state.json"), outPath = arg(a, "--out", "changes.json"), deadlines = readJsonFile(arg(a, "--deadlines", "deadlines.json"), {});
  const cause = arg(a, "--cause", "site_change");
  if (!CAUSES.includes(cause)) { console.error(`--cause must be one of: ${CAUSES.join(", ")}`); process.exit(2); }
  const at = kstDay(nowMs), prevState = readJsonFile(statePath), log = readJsonFile(outPath) ?? emptyChanges(nowMs);
  const { events, state } = diffIndex(prevState, index, { at, deadlines, nowMs, cause });
  const adding = [...(a.includes("--backfill") && !prevState ? backfill(index) : []), ...events, ...answerEvents(readJsonFile(arg(a, "--answers", "answers.json")), index)]
    .map((e) => (e.cause ? e : { ...e, cause: e.kind === "check_answered" || e.kind === "correction_accepted" || e.kind === "listed" ? "evidence_added" : cause }));
  const uncaused = adding.filter((e) => !CAUSES.includes(e.cause));
  if (uncaused.length) { console.error(`new event without a cause: ${uncaused.map((e) => `${e.entry}|${e.kind}`).join(", ")}`); process.exit(2); }
  const added = appendEvents(log, adding, nowMs);
  if (added || !readJsonFile(outPath)) writeJsonFile(outPath, log);
  if (JSON.stringify(prevState?.entries) !== JSON.stringify(state.entries)) writeJsonFile(statePath, state);
  console.log(`changes.json: ${added} event(s) added, ${log.events.length} in total${prevState ? "" : " (first run: baseline snapshot saved)"}`);
}

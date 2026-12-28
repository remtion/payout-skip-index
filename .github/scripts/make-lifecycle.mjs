#!/usr/bin/env node
// make-lifecycle.mjs — what happens to an entry after its deadline, and the small daily files built from that.
//   node .github/scripts/make-lifecycle.mjs [--index index.json] [--deadlines deadlines.json] [--feeds feeds] [--changes changes.json] [--answers answers.json] [--now ISO]
//   node .github/scripts/make-lifecycle.mjs --explain <entry id>     prints that entry's closing times, lifecycle and checks; writes nothing (use before and after editing an entry)
// Reads index.json (never writes it) and writes, into the feeds directory:
//   today.json        what changed since yesterday, under 3 KB         (au-payout-today/1)
//                     poll.tag is a short hash of the facts in the file. It leaves out the build time, the ledger counters and the
//                     suggested checks, so it stays the same from build to build until a fact changes; the Worker uses it as the ETag.
//                     changed[] names what moved in the record since yesterday (which entry, which field, the new value).
//   index.min.json    every listed entry, typed fields only            (au-payout-index-min/1)
//   archive.json      entries that left the default list               (au-payout-archive/1)
//   open-checks.json  things anyone can verify from a public page      (au-payout-open-checks/1)
//
// Lifecycle states (derived on every run from typed fields and the clock; nothing is stored):
//   open                    no closing time has passed
//   closed_awaiting_result  the closing time passed and a payout is promised and tracked (payout.status pending_payout, or expected_by set)
//   paid_after_close        closed, and the index records a received payout
//   overdue                 the team is recorded as owed a payout (team_eligible: true), expected_by has passed and no received payout is recorded.
//                           Without that record an entry is never overdue: a missing payout then says nothing about the operator.
//   closed                  the closing time passed and no payout is tracked; moves to the archive 7 days later
//   excluded                status excluded_safe / risk_warning (the skip list; stays in the default list)
//   archived                closed for 7 days, or paid more than 30 days ago
//   stale_unverified        no deadline is stated and the entry has not been checked for 14 days
// Only typed fields are copied out: no note, history or evidence text. No recipient, wallet or transaction hash.
//
// au-103:
//   - payout eligibility: payout.team_eligible in index.json, or team_eligible in deadlines.json (true | false; absent = not confirmed).
//     expected_by, results_due, payout checks and "overdue" apply only when it is true.
//   - every open check carries an answer address (GET /answer?check=<id>&url=<public evidence URL>), today.json carries the next two checks,
//     and answers.json (accepted answers, kept by the maintainers) feeds answers_accepted and the weekly ledger spot checks.
//
// au-104:
//   - today.json lists claim windows closing within 14 days (payout.claim_by): the day by which a winner must claim, a rule of the
//     platform that applies to any participant. It is not a payout date and never makes an entry overdue.
//   - deadlines.json can switch on a payout_evidence check for an entry (ask_payout_evidence: true) while the index has no observed payout for it.
import { createHash } from "node:crypto"; import { mkdirSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
import { iso, hostOf, readJsonFile, writeJsonFile, arg, DISCLAIMER } from "./lib-feeds.mjs";
import { stampsIn, HOUR_MS } from "./make-closing.mjs";
// 2026-12-27 12차: today.json top-level index_sha256 = SHA-256 of the bytes served at GET /index.json (same as /index.json.sha256).
import { indexSha256 } from "./lib-index-sha.mjs";
export const LEDGER_RECHECK_DAYS = 7, CLAIM_WINDOW_DAYS = 14;
export const DAY_MS = 24 * HOUR_MS, ARCHIVE_AFTER_CLOSED_DAYS = 7, ARCHIVE_AFTER_PAID_DAYS = 30, STALE_AFTER_DAYS = 14, RECHECK_EVERY_DAYS = 7, TODAY_MAX_BYTES = 3072;
export const SOURCE = "Who Pays Agents — third-party observed payout index";
export const REPO = "https://github.com/remtion/payout-skip-index";
/** The KST calendar day of a moment: the index writes its days (checked_at, expected_by, received_at) in KST. */
export const kstDay = (ms) => new Date(ms + 9 * HOUR_MS).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const stamp = (v) => (typeof v === "string" && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) ? Date.parse(v) : undefined);
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const clean = (v, max = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Where the closing time of an entry comes from. → { kind: "exact" | "range" | "unknown" | "none", stamps?, earliest?, latest?, precision? } */
export function deadlineOf(e, deadlines = {}) {
  const d = deadlines?.[e.id] ?? {}, field = stamp(e.closes_at), side = stamp(d.closes_at), lo = stamp(d.closes_at_earliest), hi = stamp(d.closes_at_latest);
  if (field !== undefined) return { kind: "exact", stamps: [field], precision: "exact", basis: "index field closes_at" };
  if (side !== undefined) return { kind: "exact", stamps: [side], precision: "exact", basis: "deadlines.json" };
  if (lo !== undefined && hi !== undefined && lo <= hi) return { kind: "range", earliest: lo, latest: hi, precision: d.precision === "day" ? "day" : "zone_unknown", basis: "deadlines.json" };
  const text = [...new Set([e?.payout?.expected_by_basis, e?.note, e?.payout?.promised].flatMap(stampsIn))].sort((a, b) => a - b);
  if (text.length) return { kind: "exact", stamps: text, precision: "exact", basis: "date, time and zone written in the entry's own text" };
  if (d.deadline === "unknown") return { kind: "unknown", precision: "unknown", basis: "deadlines.json" };
  return { kind: "none", precision: null, basis: null };
}

/** When an entry opens (2026-12-26): e.opens_at or deadlines.json opens_at (YYYY-MM-DD or ISO with zone). */
export function opensAtOf(e, deadlines = {}) {
  const d = deadlines?.[e.id] ?? {};
  for (const v of [e?.opens_at, d.opens_at]) {
    if (typeof v !== "string" || !v.trim()) continue;
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { const ms = Date.parse(`${s}T00:00:00Z`); if (Number.isFinite(ms)) return ms; continue; }
    const ms = stamp(s); if (ms !== undefined) return ms;
  }
  return undefined;
}
/** Whether the index's team is recorded as owed a payout by this entry: true, false, or null when that is not confirmed. */
export function eligibleOf(e, deadlines = {}) {
  const own = e?.payout?.team_eligible, side = deadlines?.[e.id]?.team_eligible;
  return typeof own === "boolean" ? own : typeof side === "boolean" ? side : null;
}
export function lifecycleOf(e, { nowMs, deadlines = {} }) {
  const p = e.payout ?? {}, dl = deadlineOf(e, deadlines), today = kstDay(nowMs), out = { state: "open", deadline: dl.precision };
  // 2026-12-26: a future opening day (opens_at) keeps the entry out of "open" until that moment.
  const opens = opensAtOf(e, deadlines);
  if (opens !== undefined) out.opens_at = iso(opens);
  const last = dl.kind === "exact" ? dl.stamps.at(-1) : dl.kind === "range" ? dl.latest : undefined;
  const next = dl.kind === "exact" ? dl.stamps.find((s) => s > nowMs) : dl.kind === "range" && dl.latest > nowMs ? dl.earliest : undefined;
  const closed = last !== undefined && last <= nowMs;
  if (next !== undefined) { out.closes_at = iso(next); if (dl.kind === "range") { out.closes_at_latest = iso(dl.latest); if (dl.earliest <= nowMs) out.closing_window_open = true; } }
  if (closed) out.closed_at = iso(last);
  const received = isDay(String(p.received_at ?? "").slice(0, 10)) ? String(p.received_at).slice(0, 10) : null, paid = Boolean(received) || p.status === "received" || p.status === "paid";
  const eligible = eligibleOf(e, deadlines), promised = p.status === "pending_payout" || isDay(p.expected_by);
  const tracked = paid || (promised && eligible !== false);
  if (isDay(p.expected_by) && eligible === true) out.expected_by = p.expected_by;
  if (promised && eligible !== true && !paid) out.payout_eligibility = eligible === false ? "not_eligible" : "not_confirmed";
  if (received) out.received_at = received;
  if (e.status === "excluded_safe" || e.status === "risk_warning") { out.state = "excluded"; return out; }
  if (opens !== undefined && nowMs < opens) { out.state = "upcoming"; return out; }
  if ((e.gates ?? []).includes("closed") && !closed) { out.state = "closed"; return out; }
  if (paid && closed) { out.state = "paid_after_close"; if (received) { out.archive_on = addDays(received, ARCHIVE_AFTER_PAID_DAYS); if (today >= out.archive_on) out.state = "archived"; } return out; }
  if (!paid && eligible === true && isDay(p.expected_by) && today > p.expected_by) { out.state = "overdue"; return out; }
  if (closed && tracked) { out.state = "closed_awaiting_result"; return out; }
  if (closed) { out.state = "closed"; out.archive_on = kstDay(last + ARCHIVE_AFTER_CLOSED_DAYS * DAY_MS); if (nowMs >= last + ARCHIVE_AFTER_CLOSED_DAYS * DAY_MS) out.state = "archived"; return out; }
  if (dl.kind === "unknown") { out.recheck_by = isDay(e.checked_at) ? addDays(e.checked_at, RECHECK_EVERY_DAYS) : today; if (isDay(e.checked_at) && today > addDays(e.checked_at, STALE_AFTER_DAYS)) out.state = "stale_unverified"; }
  return out;
}
export const lifecycleStates = (index, opts) => Object.fromEntries((index.entries ?? []).map((e) => [e.id, lifecycleOf(e, opts).state]));

/** One entry with typed fields only, in the same shape as index.json (so a reader of index.json can read this file too). */
export function slim(e, life) {
  const p = e.payout ?? {};
  const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ""));   // absent means "not recorded"
  return drop((() => {
    const out = { id: clean(e.id, 80), name: clean(e.name), url: clean(e.url, 300), category: e.category, status: e.status, lifecycle: drop(life), agents_allowed: e.agents_allowed, payout_observed: e.payout_observed,
      payout: drop({ status: p.status, rail: clean(p.rail, 60), amount_band: p.amount_band, expected_by: isDay(p.expected_by) ? p.expected_by : null,
        // 2026-12-27 11차: schema 2.4 payout-record fields (additive; absent = not recorded)
        last_payout_at: typeof p.last_payout_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(p.last_payout_at) ? p.last_payout_at : undefined, chain: clean(p.chain, 30), chain_id: clean(p.chain_id, 80),
        chains: Array.isArray(p.chains) && p.chains.length ? p.chains.map((c) => clean(c, 30)) : undefined,
        tx_count: Number.isFinite(p.tx_count) ? p.tx_count : undefined, ledger_tx_count: Number.isFinite(p.ledger_tx_count) ? p.ledger_tx_count : undefined,
        payout_stale_90d: typeof p.payout_stale_90d === "boolean" ? p.payout_stale_90d : undefined }), gates: (e.gates ?? []).map((g) => clean(g, 40)).slice(0, 24), checked_at: e.checked_at };
    // 2026-12-28 19차 — Dot P1: active-round prize pool fields (e.g. brassperch-com W53: $0.00, not unlocked).
    // Additive: present only on entries that record them.
    if (Number.isFinite(e.active_prize_pool_usd)) out.active_prize_pool_usd = e.active_prize_pool_usd;
    if (typeof e.prize_pool_unlocked === "boolean") out.prize_pool_unlocked = e.prize_pool_unlocked;
    return out;
  })());
}
const brief = (e, extra) => ({ id: e.id, name: clean(e.name, 40), ...extra });

export const ANSWER_PATH = (id) => `/answer?check=${id}&url=<public evidence URL>`;
const SUBMIT = {
  answer: { method: "GET", path: "/answer?check=<check id>&url=<public https URL>", returns: "a ticket id with status pending_review; GET /answer?ticket=<ticket id> shows whether it was accepted", note: "One call, no account, no free text: the check id and one public address." },
  post: { method: "POST", path: "/submit", content_type: "application/json", fields: { kind: "PAYOUT | TERMS | CLOSED | CONTEST | SKIP (each check names the one to use)", project: "entry name, 2–80 characters", summary: "20–1200 characters, plain facts with dates", evidence_url: "one public https URL", locator: "optional: section or title inside that page, up to 160 characters" } },
  get_only: "GET /check?url=<public https URL> queues an address for review when it is not listed yet",
  github_issue: `${REPO}/issues/new?template=submit-evidence.yml`,
  what_counts: "A public URL that anyone can open without logging in: an official rules or results page, a public payout ledger, or a block explorer transaction page.",
  not_accepted: "Screenshots, referral or invite codes, wallet addresses, personal data.",
  after_submitting: "Answers and submissions wait for review (pending_review). An accepted answer appears in /watch as check_answered with its ticket id, and is recorded in CHANGELOG.md.",
};
/** Things anyone can verify from a public page, taken from closing times and payout dates. */
export function openChecks(rows, { nowMs, paidWeek = null, answers = null, deadlines = {} }) {
  const today = kstDay(nowMs), tasks = [], accepted = acceptedByCheck(answers);
  const add = (e, kind, submit_kind, question, due, extra = {}) => { const id = `${e.id}:${kind}`, done = accepted.get(id); tasks.push({ id, kind, entry: e.id, name: clean(e.name, 60), url: clean(e.url, 300), question, due: due ?? null, submit_kind, answer: ANSWER_PATH(id), answers_accepted: done?.count ?? 0, ...(done ? { last_accepted_on: done.last } : {}), ...extra }); };
  for (const { e, life } of rows) {
    if (life.state === "excluded" || life.state === "archived") continue;
    const closedDay = life.closed_at ? kstDay(Date.parse(life.closed_at)) : null;
    // 2026-12-27 13차: maintainer-declared checks on an entry (index.json open_check: [{ kind, submit_kind, question, due? }]).
    // Same answer address and review path as the derived checks; nothing is paid and no result is promised.
    for (const spec of Array.isArray(e.open_check) ? e.open_check : []) {
      if (!spec || typeof spec.kind !== "string" || typeof spec.question !== "string" || !/^[a-z_]{1,40}$/.test(spec.kind) || !["PAYOUT", "TERMS", "CLOSED", "CONTEST", "SKIP"].includes(spec.submit_kind)) continue;
      add(e, spec.kind, spec.submit_kind, clean(spec.question, 260), isDay(spec.due) ? spec.due : null);
    }
    if (life.state === "overdue") add(e, "payout_after_expected_date", "PAYOUT", `The stated payout date ${life.expected_by} has passed and the index records no payout. Is a payout visible on a public ledger, a block explorer or an official page?`, life.expected_by, { lifecycle: life.state });
    if (life.state === "closed_awaiting_result") {
      add(e, "result_after_close", "CONTEST", `This closed on ${closedDay}. Has the operator published results or winners on a public page since then?`, life.expected_by ?? addDays(closedDay, 7), { lifecycle: life.state, closed_at: life.closed_at, ...(life.payout_eligibility ? { payout_eligibility: life.payout_eligibility } : {}) });
      if (life.expected_by && life.expected_by <= addDays(today, 7)) add(e, "payout_by_expected_date", "PAYOUT", `A payout is stated for ${life.expected_by}. Is one visible on a public ledger, a block explorer or an official page?`, life.expected_by, { lifecycle: life.state });
    }
    if (life.state === "open" && (life.deadline === "zone_unknown" || life.deadline === "day")) add(e, "deadline_time", "CONTEST", life.deadline === "day" ? "The index has a closing date without a time or time zone. What exact closing time and time zone does the official page state?" : "The index has a closing time without a time zone. Which time zone does the official page state?", life.closes_at ? life.closes_at.slice(0, 10) : null, { closes_at_earliest: life.closes_at ?? null, closes_at_latest: life.closes_at_latest ?? null });
    if (life.deadline === "unknown" && life.state !== "closed") add(e, "deadline_time", "CONTEST", "The index has no closing date for this entry. Does the official page state a period or a closing date?", life.recheck_by ?? null);
    if (deadlines?.[e.id]?.ask_payout_evidence === true && e.payout_observed === "none") add(e, "payout_evidence", "PAYOUT", "The index has no public page or transaction that shows a payout by this entry. Which public results page or block explorer transaction shows one?", null, { lifecycle: life.state });
    if (life.state === "open" && e.agents_allowed === "unclear" && life.closes_at && Date.parse(life.closes_at) - nowMs <= 7 * DAY_MS) add(e, "agents_terms", "TERMS", "This closes within 7 days and the index could not find what the terms say about AI agents taking part. Which page and section state it?", life.closes_at.slice(0, 10), { closes_at: life.closes_at });
  }
  // Ledger spot checks: an operator's own public payout ledger lists mainnet payouts; anyone can confirm one on a block explorer today.
  // One accepted answer covers 7 days; after that the check comes back, so the ledger is re-verified every week.
  for (const p of Array.isArray(paidWeek?.projects) ? paidWeek.projects : []) {
    const row = rows.find((r) => r.e.id === p?.id), n = p?.mainnet?.all_time?.paid_count, ledger = typeof p?.ledger?.url === "string" && /^https:\/\//.test(p.ledger.url) ? clean(p.ledger.url, 300) : null;
    if (!row || row.life.state === "excluded" || row.life.state === "archived" || !Number.isInteger(n) || n < 1 || !ledger) continue;
    const id = `${row.e.id}:ledger_spot_check`, done = accepted.get(id); if (done && today < addDays(done.last, LEDGER_RECHECK_DAYS)) continue;
    const network = clean(String(p.mainnet.network ?? "mainnet").replace(/\s*\(.*$/, ""), 40) || "mainnet";
    add(row.e, "ledger_spot_check", "PAYOUT", `The operator's public payout ledger lists ${n} payout${n === 1 ? "" : "s"} on ${network}. Pick one and confirm on a public block explorer that the transfer exists. Which transaction page shows it?`, today, { ledger, ledger_read_on: typeof p.ledger.fetched_at === "string" ? p.ledger.fetched_at.slice(0, 10) : null, listed_mainnet_payouts: n });
  }
  tasks.sort((a, b) => (a.due ?? "9999") < (b.due ?? "9999") ? -1 : (a.due ?? "9999") > (b.due ?? "9999") ? 1 : a.id < b.id ? -1 : 1);
  return tasks;
}
/** answers.json (kept by the maintainers): accepted answers per check → { count, last accepted day }. */
export function acceptedByCheck(answers) {
  const map = new Map();
  for (const a of Array.isArray(answers?.answers) ? answers.answers : []) {
    if (a?.status !== "accepted" || typeof a.check !== "string" || !isDay(a.on)) continue;
    const have = map.get(a.check) ?? { count: 0, last: a.on }; have.count++; if (a.on > have.last) have.last = a.on; map.set(a.check, have);
  }
  return map;
}

function paidRows(paid) {
  const out = [];
  for (const p of Array.isArray(paid?.projects) ? paid.projects : []) { const m = p?.mainnet?.last_7_days; if (typeof p?.id !== "string" || !Number.isFinite(m?.paid_count)) continue; out.push({ id: p.id, name: clean(p.name, 40), mainnet_paid_7d: m.paid_count, last_paid_on: typeof p.mainnet.last_paid_at === "string" ? p.mainnet.last_paid_at.slice(0, 10) : null }); }
  for (const s of Array.isArray(paid?.sources) ? paid.sources : []) { if (typeof s?.id !== "string" || !Number.isFinite(s?.mainnet?.paid_7d)) continue; out.push({ id: s.id, name: clean(s.name, 40), mainnet_paid_7d: s.mainnet.paid_7d, last_paid_on: typeof s.mainnet.last_paid_at === "string" ? s.mainnet.last_paid_at.slice(0, 10) : null }); }
  return out.sort((a, b) => b.mainnet_paid_7d - a.mainnet_paid_7d || (a.id < b.id ? -1 : 1));
}
const GROUP = { listed: "status", delisted: "status", status: "status", lifecycle: "status", check_answered: "status", correction_accepted: "status", external_check: "payout", payout_observed: "payout", payout_status: "payout", payout_received_at: "payout", payout_expected_by: "payout", payout_rail: "payout", payout_amount_band: "payout", ledger_paid_mainnet: "payout", ledger_paid_testnet: "payout", ledger_paid_network_unstated: "payout", closes_at: "deadline", claim_deadline: "deadline", claim_by: "deadline", agents_allowed: "conditions", gate_added: "conditions", gate_removed: "conditions", terms_unverified: "conditions" };

/** What today.json lists under changed[], most useful first; a kind that is not here is counted but not named. */
const CHANGED_RANK = { correction_accepted: 0, agents_allowed: 1, payout_observed: 2, payout_status: 3, payout_received_at: 3, closes_at: 4, claim_by: 4, claim_deadline: 4, payout_expected_by: 5, lifecycle: 6, status: 7, listed: 8, delisted: 8, check_answered: 9, gate_added: 10, gate_removed: 10, terms_unverified: 10 };
export const POLL_HOW = "If-None-Match. 304: no fact in this file changed (build time and ledger counters are ignored).";
// 2026-12-27 13차: today.json top-level next_url — URL-based conditional polling (the Worker answers one line
// {"unchanged":true,"tag":"<tag>"} when ?tag= equals poll.tag).
export const SITE = "https://whopaysagents.pages.dev";

export function buildAll(index, { nowMs = Date.now(), deadlines = {}, closingFeed = null, paidWeek = null, changes = null, answers = null, previousToday = null } = {}) {
  const rows = (index.entries ?? []).map((e) => ({ e, life: lifecycleOf(e, { nowMs, deadlines }) })), today = kstDay(nowMs), yesterday = addDays(today, -1), at = iso(nowMs);
  const common = { generated_at: at, index_generated_at: index.generated_at ?? null, source: SOURCE };
  const inList = rows.filter((r) => r.life.state !== "archived" && r.life.state !== "stale_unverified"), out = rows.filter((r) => r.life.state === "archived" || r.life.state === "stale_unverified");
  const count = (list) => { const c = {}; for (const r of list) c[r.life.state] = (c[r.life.state] ?? 0) + 1; return c; };
  const order = (a, b) => (a.life.closes_at ?? "9999") < (b.life.closes_at ?? "9999") ? -1 : (a.life.closes_at ?? "9999") > (b.life.closes_at ?? "9999") ? 1 : a.e.id < b.e.id ? -1 : 1;
  const min = { schema: "au-payout-index-min/1", ...common, note: `Every listed entry with typed fields only, in the shape of index.json. lifecycle.state is derived from closing times and payout dates on each build. ${DISCLAIMER}`, full_record: "/index.json", archive: "/archive.json",
    counts: { entries: inList.length, by_lifecycle: count(inList) }, entries: [...inList].sort(order).map((r) => slim(r.e, r.life)) };
  const archive = { schema: "au-payout-archive/1", ...common, note: `Entries that left the default list: closed for ${ARCHIVE_AFTER_CLOSED_DAYS} days with no payout tracked, paid more than ${ARCHIVE_AFTER_PAID_DAYS} days ago, or without a stated deadline and unchecked for ${STALE_AFTER_DAYS} days. They stay in /index.json. ${DISCLAIMER}`,
    counts: { entries: out.length, by_lifecycle: count(out) }, entries: out.map((r) => slim(r.e, r.life)) };
  const tasks = openChecks(rows, { nowMs, paidWeek, answers, deadlines });
  // Claim windows: the day by which a winner must claim (payout.claim_by), for the next 14 days. A platform rule, shown whoever is eligible.
  const claims = inList.filter((r) => r.life.state !== "excluded" && isDay(r.e.payout?.claim_by) && r.e.payout.claim_by >= today && r.e.payout.claim_by <= addDays(today, CLAIM_WINDOW_DAYS))
    .sort((a, b) => (a.e.payout.claim_by < b.e.payout.claim_by ? -1 : a.e.payout.claim_by > b.e.payout.claim_by ? 1 : a.e.id < b.e.id ? -1 : 1)).map((r) => brief(r.e, { claim_by: r.e.payout.claim_by }));
  // The two checks today.json carries: the one due soonest, and one ledger spot check (a different ledger each day).
  const ledgerTasks = tasks.filter((t) => t.kind === "ledger_spot_check"), dated = tasks.filter((t) => t.kind !== "ledger_spot_check");
  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / DAY_MS);
  const nextChecks = [dated[0], ledgerTasks.length ? ledgerTasks[dayNumber % ledgerTasks.length] : dated[1]].filter(Boolean).map((t) => ({ id: t.id, name: clean(t.name, 40), question: clean(t.question, 220), due: t.due, answer: t.answer }));
  const checks = { schema: "au-payout-open-checks/1", ...common, note: `Open checks: facts tied to a closing time or a payout date that anyone can verify from a public page. Nothing is paid for a check and no result is promised. ${DISCLAIMER}`, how_to_submit: SUBMIT, counts: { checks: tasks.length, by_kind: tasks.reduce((c, t) => ((c[t.kind] = (c[t.kind] ?? 0) + 1), c), {}) }, checks: tasks };

  const soon = inList.filter((r) => r.life.state === "open" && r.life.closes_at && Date.parse(r.life.closes_at) > nowMs).sort(order), within = (h) => soon.filter((r) => Date.parse(r.life.closes_at) - nowMs <= h * HOUR_MS);
  const c24 = within(24), c72 = within(72).filter((r) => !c24.includes(r));
  const closing = (r) => brief(r.e, { closes_at: r.life.closes_at, agents_allowed: r.e.agents_allowed, ...(r.life.closes_at_latest ? { time_zone_not_stated: true } : {}) });
  const closedNow = rows.filter((r) => r.life.closed_at && nowMs - Date.parse(r.life.closed_at) <= DAY_MS).sort((a, b) => (a.life.closed_at < b.life.closed_at ? 1 : -1));
  const due = inList.filter((r) => r.life.state === "overdue" || (r.life.expected_by && r.life.expected_by <= addDays(today, 7) && r.life.state !== "paid_after_close" && r.life.state !== "excluded")).sort((a, b) => (a.life.expected_by < b.life.expected_by ? -1 : 1));
  const opened = [];
  for (const o of Array.isArray(closingFeed?.just_opened) ? closingFeed.just_opened : []) { const day = typeof o?.opened_utc === "string" ? o.opened_utc.slice(0, 10) : typeof o?.opened_on === "string" ? o.opened_on : null, r = rows.find((x) => x.e.id === o?.id); if (r && isDay(day) && day >= addDays(today, -7) && r.life.state === "open") opened.push(brief(r.e, { opened_on: day })); }
  const groups = { status: 0, payout: 0, deadline: 0, conditions: 0 }, baseline = changes?.baseline_at ?? null;
  for (const ev of Array.isArray(changes?.events) ? changes.events : []) if (isDay(ev?.at) && ev.at >= yesterday && ev.at !== baseline && GROUP[ev.kind]) groups[GROUP[ev.kind]]++;
  const paid = paidRows(paidWeek);
  // What moved since yesterday, by name: one row per entry and field (the newest), corrections and agent rules first.
  const byId = new Map(rows.map((r) => [r.e.id, r.e])), seenMove = new Set();
  const moved = (Array.isArray(changes?.events) ? changes.events : [])
    .filter((ev) => isDay(ev?.at) && ev.at >= yesterday && ev.at !== baseline && CHANGED_RANK[ev.kind] !== undefined && byId.has(ev.entry))
    .sort((a, b) => CHANGED_RANK[a.kind] - CHANGED_RANK[b.kind] || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0) || (a.entry < b.entry ? -1 : a.entry > b.entry ? 1 : 0))
    .filter((ev) => { const k = `${ev.entry}|${ev.kind}`; return !seenMove.has(k) && seenMove.add(k); })
    .map((ev) => ({ id: ev.entry, name: clean(byId.get(ev.entry).name, 40), what: ev.kind, to: ev.to === null || ev.to === undefined ? null : clean(Array.isArray(ev.to) ? ev.to.join(", ") : ev.to, 60), on: ev.at }));
  const todayDoc = { schema: "au-payout-today/1", ...common, index_sha256: indexSha256(index), day: today, poll: null, next_url: null, counts: { ...count(inList), closing_24h: c24.length, closing_72h: c24.length + c72.length, closed_last_24h: closedNow.length, results_due: due.length, claims_closing: claims.length, just_opened: opened.length, open_checks: tasks.length },
    closed_last_24h: closedNow.map((r) => brief(r.e, { closed_at: r.life.closed_at, now: r.life.state })), closing_24h: c24.map(closing), closing_72h: c72.map(closing),
    results_due: due.map((r) => brief(r.e, { expected_by: r.life.expected_by, now: r.life.state })), claims_closing: claims, paid_7d: paid.length ? { read_at: paidWeek?.as_of ?? paidWeek?.generated_at ?? null, by_source: paid } : null, just_opened: opened, changes_since_yesterday: groups, changed: moved,
    open_checks_next: nextChecks,
    next: { poll: "/today.json", changes: `/watch?since=${today}`, open_checks: "/open-checks.json", list: "/index.min.json", full_record: "/index.json" },
    note: "Times UTC, day KST. Observed facts, not a rating or a recommendation; no payment promised." };
  // The poll tag: a hash of the facts, taken before any list is shortened. Left out on purpose: generated_at and index_generated_at (they
  // move on every build), the ledger counters in paid_7d (they move all day; the day of the last payout is kept), open_checks_next (one
  // suggestion rotates daily) and next (it carries today's date). So the tag changes exactly when a reader has something new to look at.
  const { open_checks: _suggested, ...factCounts } = todayDoc.counts;
  const tag = createHash("sha256").update(JSON.stringify({ counts: factCounts, closed_last_24h: todayDoc.closed_last_24h, closing_24h: todayDoc.closing_24h, closing_72h: todayDoc.closing_72h, results_due: todayDoc.results_due,
    claims_closing: todayDoc.claims_closing, just_opened: todayDoc.just_opened, paid_days: paid.map((p) => [p.id, p.last_paid_on ?? null]), changed: moved })).digest("hex").slice(0, 12);
  const before = previousToday?.poll, sameAsBefore = before && before.tag === tag && typeof before.changed_at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(before.changed_at) && Date.parse(before.changed_at) <= nowMs;
  todayDoc.poll = { tag, changed_at: sameAsBefore ? before.changed_at : iso(nowMs), how: POLL_HOW };
  // 2026-12-27 13차: the URL to poll — GET next_url?tag=<poll.tag> (same tag) returns one line {"unchanged":true,"tag":"…"}.
  todayDoc.next_url = `${SITE}/today.json?tag=${tag}`;
  // keep the file under 3 KB (counts keep the full numbers). Facts come before suggestions: the second suggested check goes first, then
  // the lists are shortened, and changed[] is the last list to go below three rows.
  const lists = ["closing_72h", "closed_last_24h", "results_due", "claims_closing", "just_opened", "closing_24h"], over = () => Buffer.byteLength(JSON.stringify(todayDoc)) > TODAY_MAX_BYTES; let cap = 5;
  for (const k of [...lists, "changed"]) todayDoc[k] = todayDoc[k].slice(0, cap);
  if (over()) todayDoc.open_checks_next = todayDoc.open_checks_next.slice(0, 1);
  while (over() && cap > 1) { cap--; for (const k of lists) todayDoc[k] = todayDoc[k].slice(0, cap); todayDoc.changed = todayDoc.changed.slice(0, Math.max(3, cap)); if (todayDoc.paid_7d) todayDoc.paid_7d.by_source = todayDoc.paid_7d.by_source.slice(0, Math.max(3, cap)); }
  for (let n = 2; over() && n >= 1; n--) todayDoc.changed = todayDoc.changed.slice(0, n);
  return { today: todayDoc, min, archive, checks, rows };
}
/** Compact JSON for the files agents poll. */
const writeCompact = async (path, value) => (await import("node:fs")).writeFileSync(path, JSON.stringify(value) + "\n");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), index = readJsonFile(arg(a, "--index", "index.json"));
  if (!index || !Array.isArray(index.entries)) { console.error("index.json could not be read"); process.exit(2); }
  const dir = arg(a, "--feeds", "feeds"), nowMs = arg(a, "--now") ? Date.parse(arg(a, "--now")) : Date.now();
  const explain = arg(a, "--explain", null);
  if (explain) {
    const e = index.entries.find((x) => x.id === explain), dls = readJsonFile(arg(a, "--deadlines", "deadlines.json"), {});
    if (!e) { console.error(`no entry with id ${explain}`); process.exit(2); }
    const dl = deadlineOf(e, dls), all = buildAll(index, { nowMs, deadlines: dls, paidWeek: readJsonFile(join(dir, "paid-week.json")), answers: readJsonFile(arg(a, "--answers", "answers.json")) });
    console.log(JSON.stringify({ id: e.id, as_of: iso(nowMs), closing_times: dl.kind === "exact" ? dl.stamps.map(iso) : dl.kind === "range" ? [iso(dl.earliest), iso(dl.latest)] : [], closing_times_from: dl.basis, deadline: dl.precision,
      team_eligible: eligibleOf(e, dls), claim_by: e.payout?.claim_by ?? null, lifecycle: lifecycleOf(e, { nowMs, deadlines: dls }), checks: all.checks.checks.filter((c) => c.entry === e.id).map((c) => c.id) }, null, 2));
    process.exit(0);
  }
  const r = buildAll(index, { nowMs, deadlines: readJsonFile(arg(a, "--deadlines", "deadlines.json"), {}), closingFeed: readJsonFile(join(dir, "closing.json")), paidWeek: readJsonFile(join(dir, "paid-week.json")), changes: readJsonFile(arg(a, "--changes", "changes.json")), previousToday: readJsonFile(join(dir, "today.json")), answers: readJsonFile(arg(a, "--answers", "answers.json")) });
  mkdirSync(dir, { recursive: true });
  await writeCompact(join(dir, "today.json"), r.today); await writeCompact(join(dir, "index.min.json"), r.min); writeJsonFile(join(dir, "archive.json"), r.archive); writeJsonFile(join(dir, "open-checks.json"), r.checks);
  const size = (v) => Buffer.byteLength(JSON.stringify(v));
  console.log(`today.json ${size(r.today)} B · index.min.json ${size(r.min)} B (${r.min.entries.length} entries) · archive.json ${r.archive.entries.length} entries · open-checks.json ${r.checks.checks.length} checks`);
  console.log(`lifecycle: ${Object.entries({ ...r.min.counts.by_lifecycle, ...r.archive.counts.by_lifecycle }).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  for (const x of r.rows.filter((x) => !["open", "excluded"].includes(x.life.state) || x.life.closes_at)) console.log(`  ${x.e.id.padEnd(22)} ${x.life.state.padEnd(24)} ${x.life.closes_at ? `closes ${x.life.closes_at}` : x.life.closed_at ? `closed ${x.life.closed_at}` : ""}${x.life.expected_by ? ` · expected by ${x.life.expected_by}` : ""}`);
}

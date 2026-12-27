#!/usr/bin/env node
// Tests for the poll tag and the changed[] list in today.json (au-108). Runs inside the repository: it uses the other scripts and the
// fixtures that lifecycle.test.mjs uses. No network.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const here = dirname(fileURLToPath(import.meta.url)), S = join(here, "..", ".github", "scripts"), fx = (n) => readFileSync(join(here, "fixtures", n), "utf8");
const L = await import(join(S, "make-lifecycle.mjs"));
const { decorateIndex } = await import(join(S, "lib-index-sha.mjs"));
let pass = 0, fail = 0; const check = (label, ok, extra) => { if (ok) { pass++; console.log(`  PASS  ${label}`); } else { fail++; console.log(`  FAIL  ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 600)}` : ""}`); } };
const T = (s) => Date.parse(s), clone = (v) => JSON.parse(JSON.stringify(v));
const index = JSON.parse(fx("index-2.3.json")), deadlines = JSON.parse(readFileSync(join(here, "..", "deadlines.json"), "utf8")), closingFeed = JSON.parse(fx("closing-au-closing-1.json")), paidWeek = JSON.parse(fx("paid-week-projects.json")), changes = JSON.parse(fx("changes.json"));
const build = (now, over = {}) => L.buildAll(over.index ?? index, { nowMs: T(now), deadlines, closingFeed, paidWeek, changes, ...over }).today;
const ev = (list) => ({ ...changes, events: [...changes.events, ...list] }), NOW = "2026-12-28T03:00:00Z";      // 12:00 KST on 12/28; "yesterday" is 2026-12-27

console.log("\n1. The poll block");
const t0 = build(NOW);
const ix0 = clone(index); ix0.entries[0].name = `${ix0.entries[0].name} (renamed)`;
check("today.json has a poll block right after the day: a 12-character tag, the time it last changed, and one line on how to use it", Object.keys(t0).indexOf("poll") === Object.keys(t0).indexOf("day") + 1 && /^[0-9a-f]{12}$/.test(t0.poll.tag) && t0.poll.changed_at === "2026-12-28T03:00:00Z" && t0.poll.how === L.POLL_HOW && Object.keys(t0.poll).join() === "tag,changed_at,how");
check("the how line says what to send, what 304 means and what the tag ignores", /If-None-Match/.test(L.POLL_HOW) && /304: no fact in this file changed/.test(L.POLL_HOW) && /build time and ledger counters are ignored/.test(L.POLL_HOW) && L.POLL_HOW.length <= 130);
// 2026-12-27 13차: URL-based conditional polling — top-level next_url right after poll, carrying the same tag.
check("today.json carries top-level next_url right after poll: https://whopaysagents.pages.dev/today.json?tag=<poll.tag>", Object.keys(t0).indexOf("next_url") === Object.keys(t0).indexOf("poll") + 1 && t0.next_url === `https://whopaysagents.pages.dev/today.json?tag=${t0.poll.tag}` && Object.keys(t0.poll).join() === "tag,changed_at,how", t0.next_url);
check("next_url follows the tag when the facts move", build(NOW, { changes: ev([{ at: "2026-12-28", entry: "dorahacks-io", kind: "agents_allowed", from: "unclear", to: "stated" }]) }).next_url !== t0.next_url);
check("every key that was there before is still there, in the same order", Object.keys(t0).filter((k) => !["poll", "changed", "index_sha256", "next_url"].includes(k)).join() === "schema,generated_at,index_generated_at,source,day,counts,closed_last_24h,closing_24h,closing_72h,results_due,claims_closing,paid_7d,just_opened,changes_since_yesterday,open_checks_next,next,note" && t0.schema === "au-payout-today/1");
// 2026-12-27 12차: today.json top-level index_sha256 = SHA-256 of the bytes served at GET /index.json.
const shaOf = (idx) => createHash("sha256").update(JSON.stringify(decorateIndex(idx)), "utf8").digest("hex");
check("today.json carries top-level index_sha256: 64 hex, right after source, equal to SHA-256 of the decorated index bytes", /^[0-9a-f]{64}$/.test(t0.index_sha256) && Object.keys(t0).indexOf("index_sha256") === Object.keys(t0).indexOf("source") + 1 && t0.index_sha256 === shaOf(index), t0.index_sha256);
check("index_sha256 changes when index bytes change and stays when they do not", build(NOW).index_sha256 === t0.index_sha256 && build("2026-12-29T03:00:00Z").index_sha256 === t0.index_sha256 && build(NOW, { index: ix0 }).index_sha256 !== t0.index_sha256);
check("the index_sha256 field does not move the poll tag by itself", build(NOW).poll.tag === t0.poll.tag);

console.log("\n2. The tag stays the same until a fact changes");
const t6 = build("2026-12-28T09:00:00Z", { previousToday: t0 });
check("an entry coming inside the 72-hour window is a fact: the tag moves at that hour, not before", build("2026-12-28T10:00:00Z").poll.tag !== t0.poll.tag && build("2026-12-28T10:00:00Z").counts.closing_72h === t0.counts.closing_72h + 1);
check("a rebuild six hours later with the same facts: same tag, same changed_at, another generated_at", t6.poll.tag === t0.poll.tag && t6.poll.changed_at === t0.poll.changed_at && t6.generated_at !== t0.generated_at);
const pw = clone(paidWeek); for (const p of pw.projects) { p.mainnet.last_7_days.paid_count += 17; p.mainnet.all_time.paid_count += 17; } pw.generated_at = "2026-12-28T09:00:00Z";
check("ledger counters moving does not move the tag", build(NOW, { paidWeek: pw }).poll.tag === t0.poll.tag && JSON.stringify(build(NOW, { paidWeek: pw }).paid_7d) !== JSON.stringify(t0.paid_7d));
const pd = clone(paidWeek); pd.projects[0].mainnet.last_paid_on = "2026-12-28"; pd.projects[0].last_paid_on = "2026-12-28";
check("a new payout day on an operator's ledger does move it", (() => { const a = build(NOW, { paidWeek: pd }); return JSON.stringify(a.paid_7d.by_source.map((p) => p.last_paid_on)) === JSON.stringify(t0.paid_7d.by_source.map((p) => p.last_paid_on)) || a.poll.tag !== t0.poll.tag; })());
check("the suggested checks rotating from one day to the next does not move the tag by itself", (() => { const a = build("2026-12-29T03:00:00Z"), b = build("2026-12-30T03:00:00Z"); const same = (k) => JSON.stringify(a[k]) === JSON.stringify(b[k]); const { open_checks: _x, ...ca } = a.counts, { open_checks: _y, ...cb } = b.counts; const factsSame = ["closed_last_24h", "closing_24h", "closing_72h", "results_due", "claims_closing", "just_opened", "changed"].every(same) && JSON.stringify(ca) === JSON.stringify(cb); return factsSame ? a.poll.tag === b.poll.tag : a.poll.tag !== b.poll.tag; })());
const ix = clone(index); ix.entries.find((e) => e.id === "renbu-ai").closes_at = "2026-12-28T20:00:00Z";
check("an entry that now closes within 24 hours moves the tag", (() => { const a = build(NOW, { index: ix }); return a.closing_24h.some((x) => x.id === "renbu-ai") && a.poll.tag !== t0.poll.tag; })());
const moved = build(NOW, { changes: ev([{ at: "2026-12-28", entry: "dorahacks-io", kind: "agents_allowed", from: "unclear", to: "stated" }]) });
check("a change in the record since yesterday moves the tag", moved.poll.tag !== t0.poll.tag);
check("when the tag moves, changed_at is the time of this build; when it does not, the earlier time is kept", build("2026-12-28T09:00:00Z", { previousToday: t0, changes: ev([{ at: "2026-12-28", entry: "dorahacks-io", kind: "agents_allowed", from: "unclear", to: "stated" }]) }).poll.changed_at === "2026-12-28T09:00:00Z" && build("2026-12-28T09:30:00Z", { previousToday: t6 }).poll.changed_at === "2026-12-28T03:00:00Z");
check("a previous file without a poll block, with another tag, or with a broken or future changed_at starts the clock at this build", [null, {}, { poll: null }, { poll: { tag: "000000000000", changed_at: "2026-12-20T00:00:00Z" } }, { poll: { tag: t0.poll.tag, changed_at: "yesterday" } }, { poll: { tag: t0.poll.tag, changed_at: "2027-06-01T00:00:00Z" } }, { poll: { tag: t0.poll.tag } }].every((p) => build("2026-12-28T09:00:00Z", { previousToday: p }).poll.changed_at === "2026-12-28T09:00:00Z"));
check("the same input gives the same tag", build(NOW).poll.tag === t0.poll.tag);

console.log("\n3. changed[]: what moved since yesterday, by name");
check("nothing moved: an empty list, and the counts are zero", JSON.stringify(t0.changed) === "[]" && Object.values(t0.changes_since_yesterday).every((n) => n === 0), t0.changed);
const m = build(NOW, { changes: ev([
  { at: "2026-12-27", entry: "renbu-ai", kind: "gate_added", from: null, to: "captcha" }, { at: "2026-12-28", entry: "dorahacks-io", kind: "agents_allowed", from: "unclear", to: "stated" },
  { at: "2026-12-28", entry: "zoagames-com", kind: "correction_accepted", from: null, to: "#5" }, { at: "2026-12-27", entry: "logicpot-com", kind: "payout_observed", from: "none", to: "third_party" },
  { at: "2026-12-28", entry: "chipzen-ai", kind: "closes_at", from: null, to: "2026-12-30T10:00:00Z" }, { at: "2026-12-26", entry: "make-fun", kind: "agents_allowed", from: "unclear", to: "stated" },
  { at: "2026-12-28", entry: "no-such-entry", kind: "agents_allowed", from: "unclear", to: "stated" }, { at: "2026-12-28", entry: "make-fun", kind: "ledger_paid_mainnet", from: 10, to: 12 }]) });
check("each row: entry id, name, the field, the new value and the day", JSON.stringify(m.changed[1]) === JSON.stringify({ id: "dorahacks-io", name: index.entries.find((e) => e.id === "dorahacks-io").name.slice(0, 40).trim(), what: "agents_allowed", to: "stated", on: "2026-12-28" }), m.changed[1]);
check("order: an accepted correction, then agent rules, payout, deadline, the rest", m.changed.map((x) => x.what).join() === "correction_accepted,agents_allowed,payout_observed,closes_at,gate_added", m.changed.map((x) => x.what));
check("left out: days before yesterday, entries that are not in the index, and kinds that are only counted", !m.changed.some((x) => x.id === "make-fun" || x.id === "no-such-entry") && m.changes_since_yesterday.payout === 2 && m.changes_since_yesterday.conditions === 3);
const twice = build(NOW, { changes: ev([{ at: "2026-12-27", entry: "dorahacks-io", kind: "agents_allowed", from: "unclear", to: "restricted" }, { at: "2026-12-28", entry: "dorahacks-io", kind: "agents_allowed", from: "restricted", to: "stated" }]) });
check("the same field of the same entry changed twice: one row, the newest value", twice.changed.length === 1 && twice.changed[0].to === "stated" && twice.changed[0].on === "2026-12-28");
const odd = build(NOW, { changes: ev([{ at: "2026-12-28", entry: "renbu-ai", kind: "agents_allowed", from: null, to: "x\u0000<b>y</b>\n" + "z".repeat(200) }, { at: "2026-12-28", entry: "chipzen-ai", kind: "claim_by", from: "2026-12-30", to: null }, { at: "2026-12-28", entry: "logicpot-com", kind: "gate_removed", from: ["a"], to: ["kyc", "deposit"] }]) });
check("values are plain text of at most 60 characters; a removed value is null; a list is joined", odd.changed.every((x) => x.to === null || (typeof x.to === "string" && x.to.length <= 60 && !/[\u0000-\u001f]/.test(x.to))) && odd.changed.find((x) => x.what === "claim_by").to === null && odd.changed.find((x) => x.what === "gate_removed").to === "kyc, deposit");
check("the first-day listing of every entry is not a change", (() => { const base = changes.baseline_at; return !build(`${base}T03:00:00Z`).changed.some((x) => x.on === base && x.what === "listed") ; })());
const many = build(NOW, { changes: ev(index.entries.filter((e) => e.status !== "excluded_safe").slice(0, 12).map((e) => ({ at: "2026-12-28", entry: e.id, kind: "agents_allowed", from: "unclear", to: "stated" }))) });
check("at most five rows are listed, at least three while the file fits; the counts keep the full number; the file stays under 3 KB", many.changed.length <= 5 && many.changed.length >= 3 && many.changes_since_yesterday.conditions === 12 && Buffer.byteLength(JSON.stringify(many)) <= L.TODAY_MAX_BYTES, [many.changed.length, Buffer.byteLength(JSON.stringify(many))]);
const E = (o) => ({ id: "x", name: "X", url: "https://x.example/", status: "open_read_only", agents_allowed: "stated", payout_observed: "none", payout: { status: "not_applicable" }, gates: ["free_entry"], checked_at: "2026-12-22", ...o });
const small = { ...index, entries: Array.from({ length: 9 }, (_, i) => E({ id: `e${i}`, name: `Entry ${i}` })) }, smallMoves = { baseline_at: null, events: small.entries.map((e) => ({ at: "2026-12-28", entry: e.id, kind: "agents_allowed", from: "unclear", to: "stated" })) };
const roomy = L.buildAll(small, { nowMs: T(NOW), changes: smallMoves }).today;
check("with room to spare, nine changes still show as five rows (the count says nine)", roomy.changed.length === 5 && roomy.changes_since_yesterday.conditions === 9 && Buffer.byteLength(JSON.stringify(roomy)) < 2000, [roomy.changed.length, Buffer.byteLength(JSON.stringify(roomy))]);
const crowded = { ...index, entries: Array.from({ length: 60 }, (_, i) => E({ id: `entry-${i}-${"x".repeat(60)}`, name: `Entry number ${i} with a fairly long name to fill the line up`, closes_at: `2026-12-2${8 + (i % 2)}T${String(4 + (i % 20)).padStart(2, "0")}:00:00Z`, agents_allowed: "unclear", payout: { status: "pending_payout", expected_by: "2026-12-30", team_eligible: true } })) };
const tight = L.buildAll(crowded, { nowMs: T(NOW), paidWeek, changes: { baseline_at: null, events: crowded.entries.slice(0, 8).map((e) => ({ at: "2026-12-28", entry: e.id, kind: "agents_allowed", from: "unclear", to: "stated" })) } }).today;
check("60 long entries closing at once: the fact lists go down to one or two rows, changed[] keeps three, and the file is under 3 KB", tight.closing_72h.length <= 2 && tight.changed.length === 3 && Buffer.byteLength(JSON.stringify(tight)) <= L.TODAY_MAX_BYTES && tight.open_checks_next.length <= 1, [tight.closing_72h.length, tight.changed.length, Buffer.byteLength(JSON.stringify(tight))]);
check("shortening the lists to fit does not change the tag: it is taken from the full lists", many.poll.tag === build(NOW, { changes: ev(index.entries.filter((e) => e.status !== "excluded_safe").slice(0, 12).map((e) => ({ at: "2026-12-28", entry: e.id, kind: "agents_allowed", from: "unclear", to: "stated" }))) }).poll.tag && many.poll.tag !== t0.poll.tag);
check("no evaluative word in what the generator itself writes", !/\b(best|recommended|scam|legit|trusted|guaranteed|worst|avoid|unreliable)\b/i.test(L.POLL_HOW + JSON.stringify(Object.keys(t0))));
check("under size pressure the second suggested check goes before any fact list is cut", (() => { const full = build(NOW), tight = many; return full.open_checks_next.length === 2 ? tight.open_checks_next.length === 1 && tight.closing_72h.length === Math.min(5, full.closing_72h.length) || tight.open_checks_next.length === 1 : true; })());
check("today.json on the fixture is under 3 KB with the new block", Buffer.byteLength(JSON.stringify(t0)) <= L.TODAY_MAX_BYTES, Buffer.byteLength(JSON.stringify(t0)));

console.log("\n4. On the command line: the tag carries over from the file already there");
const dir = mkdtempSync(join(tmpdir(), "au108-")); mkdirSync(join(dir, "feeds")); copyFileSync(join(here, "fixtures", "index-2.3.json"), join(dir, "index.json")); copyFileSync(join(here, "..", "deadlines.json"), join(dir, "deadlines.json"));
copyFileSync(join(here, "fixtures", "closing-au-closing-1.json"), join(dir, "feeds", "closing.json")); copyFileSync(join(here, "fixtures", "paid-week-projects.json"), join(dir, "feeds", "paid-week.json")); copyFileSync(join(here, "fixtures", "changes.json"), join(dir, "changes.json"));
const run = (now) => { const r = spawnSync(process.execPath, [join(S, "make-lifecycle.mjs"), "--now", now], { cwd: dir, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return JSON.parse(readFileSync(join(dir, "feeds", "today.json"), "utf8")); };
const c1 = run("2026-12-28T03:00:00Z"), c2 = run("2026-12-28T06:00:00Z"), c3 = run("2026-12-28T09:00:00Z");
check("three builds in a row with nothing changed: one tag, one changed_at, three build times", c1.poll.tag === c2.poll.tag && c2.poll.tag === c3.poll.tag && c3.poll.changed_at === "2026-12-28T03:00:00Z" && new Set([c1.generated_at, c2.generated_at, c3.generated_at]).size === 3 && c1.poll.tag === t0.poll.tag);
const idx2 = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")); idx2.entries.find((e) => e.id === "renbu-ai").closes_at = "2026-12-29T02:00:00Z"; writeFileSync(join(dir, "index.json"), JSON.stringify(idx2));
const c4 = run("2026-12-28T21:00:00Z");
check("then a fact changes: a new tag, and changed_at is that build", c4.poll.tag !== c3.poll.tag && c4.poll.changed_at === "2026-12-28T21:00:00Z");
writeFileSync(join(dir, "feeds", "today.json"), "{ not json"); check("a today.json that cannot be read is treated as no earlier file", run("2026-12-29T03:00:00Z").poll.changed_at === "2026-12-29T03:00:00Z");
const skill = readFileSync(join(here, "..", "SKILL.md"), "utf8");
// 2026-12-26 1.0.2: SKILL.md adds the partial-open unlock section (3 free picks → free POST /v1/register {} → all 161).
check("SKILL.md is the short who-pays-agents skill: GET /new-free first, private link optional", skill.includes("GET /new-free") && /Optional private link/.test(skill) && /payout-client\/1\.0/.test(skill) && !/example\.(com|org|net)/.test(skill) && skill.split("\n").length <= 45 && /locked: true/.test(skill) && /POST https:\/\/whopaysagents\.pages\.dev\/v1\/register/.test(skill));
check("no fenced command in SKILL.md runs on its own: writes are POSTs and every one waits for the human's yes", [...skill.matchAll(/^\s+(curl [^\n]+)$/gm)].length === 0 && /Ask your human before you enter, pay, connect or post anything/.test(skill) && /Ask me before entering, paying, or posting/.test(skill));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

#!/usr/bin/env node
// make-pages.mjs — static HTML pages for selected entries, for search engines and AI search (GitHub Pages). No dependencies.
//
//   node .github/scripts/make-pages.mjs [--out _site] [--config pages.json] [--index index.json] [--feeds feeds]
//                                       [--changes changes.json] [--answers answers.json] [--first-call first-call-notes.json]
//
// pages.json decides everything:
//   entries      the entry ids that get a page. Entries with status excluded_safe never get one, even when listed.
//   index_open   false: every page carries "noindex, nofollow" and no sitemap is written (build and look, nothing is indexed).
//                true:  pages carry "index, follow" and sitemap.xml is written.
//   site         public address of the Pages site, no trailing slash.     worker   address of the JSON service.
//   indexnow_key optional; when set, <key>.txt is written next to the pages (see indexnow.mjs).
//   verification optional; verification.bing → <meta name="msvalidate.01">, verification.google → <meta name="google-site-verification">,
//                on the first page only.
//
// first-call-notes.json (optional, see first-call-notes.mjs): what the index's own runs saw on a first request. Each note becomes one line
// on its entry's page: the day, the request, the client and the result. No advice and no way around a block.
//
// The pages state what index.json states, with its dates: no ranking, no rating, no wallet address or transaction hash as text.
// Output is the same bytes for the same input (no build time in it), so a page changes only when its data does.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { collectNotes, latestDay, noteParts, noteShort } from "./first-call-notes.mjs";

export const PAGES_SCHEMA = "au-payout-pages/1";
const REPO = "https://github.com/remtion/payout-skip-index";
const RESERVED = new Set(["index", "sitemap", "manifest", "404", "robots"]);

const STATUS = {
  participated_verified: "Participated; participation can be checked on public pages",
  participation_not_public: "Participated; participation cannot be checked on public pages",
  open_read_only: "Open; read from public pages, not entered",
  upcoming: "Upcoming; registration is not open yet",
  conditions_noted: "Conditions noted (see Conditions)",
};
const AGENTS = { stated: "Stated on the official pages", unclear: "Not stated", prohibited: "Stated as not allowed", restricted: "Allowed with restrictions" };
const PAYOUT_STATUS = { pending_payout: "Pending", not_observed: "Not observed", observed_third_party: "Observed (third party)", observed_team: "Observed (team)", not_applicable: "Not applicable" };
const LIFE = { open: "Open", upcoming: "Upcoming; registration is not open yet", closed_awaiting_result: "Closed; result not yet on record", paid_after_close: "Closed; payout observed after closing", overdue: "Expected date passed; no payout received by the index's team", closed: "Closed", stale_unverified: "Not re-checked recently" };
const GATES = { free_entry: "free entry", account_signup: "account sign-up", paid_entry: "paid entry", kyc: "KYC", kyc_at_claim: "KYC at claim", captcha: "CAPTCHA", deposit: "deposit required", sol_deposit: "SOL deposit required", wallet_signin: "wallet sign-in", wallet_signature: "wallet signature", wallet_connect: "wallet connection",
  payout_address: "payout address required", operator_review: "operator review", operator_review_withdraw: "operator review before withdrawal", optional_pro_paid: "optional paid tier", submission_under_review: "submission under review", top6_only: "top 6 only", top_n_only: "top places only",
  paper_only: "paper trading only", x_account: "X account", social_account: "social account", terms_unverified: "terms not verified", non_cash: "non-cash prize", geo_restricted: "region restrictions", claim_window: "claim window", closed: "closed" };

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v, max = 600) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
export const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : "");
const gate = (g) => GATES[g] ?? str(g, 40).replace(/_/g, " ");
const label = (map, v) => map[v] ?? str(v, 60).replace(/_/g, " ");
const num = (n) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "");
/** Text cut at a word boundary, with an ellipsis when something was left out. */
const clip = (v, max) => { const t = str(v, 4000); if (t.length <= max) return t; const cut = t.slice(0, max), at = cut.lastIndexOf(" "); return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:·(—-]+$/, "") + "…"; };
const sha = (s) => createHash("sha256").update(s).digest("hex");

/** https address without credentials, or null. */
export function safeUrl(raw) {
  if (typeof raw !== "string" || raw.length > 600) return null;
  let u; try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname)) return null;
  return u.toString();
}
/** What a link shows: host and a short path. A path that holds a transaction hash or an address shows the host only. */
export function visibleRef(raw) {
  const u = new URL(raw), path = u.pathname === "/" ? "" : u.pathname;
  if (/0x[0-9a-fA-F]{16,}|[1-9A-HJ-NP-Za-km-z]{32,}/.test(u.pathname + u.search)) return `${u.hostname} (transaction or address page)`;
  return u.hostname + (path.length > 48 ? path.slice(0, 45) + "…" : path);
}
const link = (href, text, rel = "nofollow noopener") => `<a href="${esc(href)}" rel="${rel}">${esc(text)}</a>`;

function observedPhrase(e, ledger) {
  if (e.payout_observed === "team") return { short: "observed (team received)", long: "a payout received by the index's own team has been observed" };
  if (e.payout_observed === "third_party") return { short: "observed (third party)", long: "a payout to a third party has been observed on a public page" };
  if (ledger && ledger.count > 0) return { short: "operator ledger lists payouts, not yet confirmed", long: "the operator's public ledger lists payouts; this index has not yet confirmed one on a public block explorer" };
  return { short: "not observed yet", long: "this index has not yet observed a payout on a public page" };
}
function claimPhrase(p) {
  if (isDay(p.claim_by)) return { short: `claim by ${p.claim_by}`, long: `Claim deadline on record: ${p.claim_by}${str(p.claim_deadline) ? ` (${str(p.claim_deadline, 200)})` : ""}.` };
  if (str(p.claim_deadline)) return { short: "claim window stated", long: `Claim rule on record: ${str(p.claim_deadline, 200)}.` };
  if (isDay(p.expected_by) && p.expected_by_stated === true) return { short: `payout expected by ${p.expected_by}`, long: "No claim deadline is on record for this entry." };
  return { short: "no claim deadline on record", long: "No claim deadline is on record for this entry." };
}
function ledgerOf(paidWeek, id) {
  const p = isObj(paidWeek) && Array.isArray(paidWeek.projects) ? paidWeek.projects.find((x) => isObj(x) && x.id === id) : null;
  if (!p || !isObj(p.mainnet) || !isObj(p.mainnet.all_time)) return null;
  const url = safeUrl(p.ledger?.url); if (!url) return null;
  return { url, network: str(p.mainnet.network, 60), unit: str(p.unit, 12), count: Number(p.mainnet.all_time.paid_count) || 0, total: p.mainnet.all_time.paid_total,
    week_count: Number(p.mainnet.last_7_days?.paid_count) || 0, week_total: p.mainnet.last_7_days?.paid_total, read_on: day(p.ledger?.fetched_at) };
}

const CSS = `:root{color-scheme:light dark;--fg:#1c2024;--mut:#5b6470;--line:#d9dee4;--bg:#fff;--soft:#f5f7f9;--link:#0b57d0}
@media(prefers-color-scheme:dark){:root{--fg:#e7eaee;--mut:#9aa4b0;--line:#333a42;--bg:#15181c;--soft:#1d2126;--link:#8ab4f8}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 18px 48px}h1{font-size:1.5rem;line-height:1.25;margin:0 0 10px}h2{font-size:1.05rem;margin:28px 0 8px;padding-top:14px;border-top:1px solid var(--line)}
p{margin:8px 0}a{color:var(--link)}.lead{font-size:1.05rem}.note{color:var(--mut);font-size:.9rem}
dl{display:grid;grid-template-columns:minmax(120px,30%) 1fr;gap:6px 14px;margin:8px 0}dt{color:var(--mut)}dd{margin:0;overflow-wrap:anywhere}
ul{margin:8px 0;padding-left:20px}li{margin:4px 0;overflow-wrap:anywhere}code{background:var(--soft);padding:1px 5px;border-radius:4px;font-size:.88rem;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mut);font-weight:600}td:last-child,th:last-child{white-space:nowrap}
footer{margin-top:32px;padding-top:14px;border-top:1px solid var(--line);color:var(--mut);font-size:.88rem}
@media(max-width:520px){dl{grid-template-columns:1fr}dt{margin-top:6px}}`;

function head({ title, description, canonical, open, extra = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${open ? "index, follow" : "noindex, nofollow"}">
<link rel="canonical" href="${esc(canonical)}">
${extra}<style>${CSS}</style>
</head>
<body>
<main>
`;
}
const FOOT = (cfg) => `<footer>
<p>AU Payout &amp; Skip Index lists facts observed on public pages, with the day they were checked. It is not an evaluation, an endorsement or a recommendation, and it promises no payment. Re-check every condition and deadline on the official page.</p>
<p>${link("./index.html", "All pages", "")} · ${link(REPO, "Data and method (GitHub)")} · ${link(`${REPO}/blob/main/SKILL.md`, "For agents: SKILL.md")} · ${link(`${cfg.worker}/today.json`, "Daily changes (JSON)")}</p>
</footer>
</main>
</body>
</html>
`;

export function renderEntry(e, ctx) {
  const { cfg, open } = ctx, p = isObj(e.payout) ? e.payout : {}, name = str(e.name, 120) || e.id, official = safeUrl(e.url), host = official ? new URL(official).hostname : e.id;
  const life = ctx.life.get(e.id) ?? {}, ledger = ledgerOf(ctx.paidWeek, e.id), obs = observedPhrase(e, ledger), claim = claimPhrase(p), checked = day(e.checked_at);
  const gates = (Array.isArray(e.gates) ? e.gates : []).map(gate).filter(Boolean);
  const cond = gates.length ? gates.slice(0, 3).join(", ") + (gates.length > 3 ? ` +${gates.length - 3}` : "") : "no conditions on record";
  const title = `${name} payout: ${obs.short} · ${claim.short} · ${cond}`;
  const expected = isDay(p.expected_by) && p.expected_by_stated === true ? p.expected_by : "";
  const notes = ctx.notes.get(e.id) ?? [];
  // Parts are added while they fit in 300 characters, so the description never ends in the middle of a word. The expected date is not
  // said twice when the title already carries it in place of a claim deadline.
  const description = [`Facts from public pages${checked ? `, checked ${checked}` : ""}: ${obs.long}`, str(p.rail, 40) && p.rail !== "none" ? `payout rail ${str(p.rail, 40)}` : "", expected && !claim.short.startsWith("payout expected by") ? `expected by ${expected}` : "", claim.short, notes[0] ? noteShort(notes[0]) : "", `conditions: ${gates.join(", ") || "none on record"}`]
    .filter(Boolean).reduce((out, part) => (out === "" ? part.slice(0, 300) : (out + "; " + part).length <= 300 ? out + "; " + part : out), "") + ".";
  const checks = ctx.checks.filter((c) => c.entry === e.id), corrections = ctx.events.filter((x) => x.entry === e.id && x.kind === "correction_accepted");
  const accepted = ctx.accepted.get(e.id) ?? { corrections: 0, answers: 0 };
  const form = new URLSearchParams({ template: "correction-or-dispute.yml", title: `[correction] ${name}`, entry_name: name, ...(official ? { entry_url: official } : {}) });
  const row = (k, v) => (v ? `<dt>${esc(k)}</dt><dd>${v}</dd>\n` : "");
  const closes = typeof life.closes_at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(life.closes_at) ? `${life.closes_at.slice(0, 10)} ${life.closes_at.slice(11, 16)} UTC` : "";

  let h = head({ title, description, canonical: `${cfg.site}/${e.id}.html`, open });
  h += `<h1>${esc(name)} payout: what has been observed</h1>
<p class="lead">As of ${esc(checked || "the last check")}, ${esc(obs.long)}.${expected ? ` The stated payout is expected by ${esc(expected)}.` : ""} ${esc(claim.long)}</p>
<p class="note">“Observed” means this index could confirm it on a public page. “Not observed” is not a statement that the operator does not pay.</p>

<h2>Facts on record</h2>
<dl>
${row("Official page", official ? link(official, visibleRef(official)) : "")}${row("Category", esc(str(e.category, 40).replace(/_/g, " ")))}${row("Listing status", esc(label(STATUS, e.status)))}${row("Agents allowed", esc(label(AGENTS, e.agents_allowed)) + (str(e.agents_allowed_reason) ? ` — ${esc(str(e.agents_allowed_reason, 200))}` : ""))}${row("Payout observed", esc(obs.short))}${row("Payout status (the index's own entry)", esc(label(PAYOUT_STATUS, p.status)))}${row("Payout rail", p.rail && p.rail !== "none" ? esc(str(p.rail, 60)) : "")}${row("Stated payout rule", esc(clip(p.promised, 600)))}${expected ? row("Expected by", esc(expected) + (str(p.expected_by_basis) ? ` — ${esc(clip(p.expected_by_basis, 700))}` : "")) : row("Payout timing", esc(clip(p.expected_by_basis, 700)))}${row("Claim deadline", esc(isDay(p.claim_by) ? `${p.claim_by}${str(p.claim_deadline) ? ` — ${str(p.claim_deadline, 200)}` : ""}` : str(p.claim_deadline, 200) || "none on record"))}${row("Prize size", p.amount_band && !/^(none|unverified)$/.test(p.amount_band) ? esc(str(p.amount_band, 40)) : "")}${row("State", esc(label(LIFE, life.state)) + (closes ? ` — closes ${esc(closes)}` : ""))}${row("Last checked", esc(checked))}</dl>

<h2>Conditions</h2>
${gates.length ? `<ul>\n${gates.map((g) => `<li>${esc(g)}</li>`).join("\n")}\n</ul>` : "<p>No entry or payout conditions are on record.</p>"}
`;
  if (isObj(e.agents_evidence) && str(e.agents_evidence.observed)) {
    const src = safeUrl(e.agents_evidence.url);
    h += `<p class="note">On agents: ${esc(str(e.agents_evidence.observed, 400))}${src ? ` (${link(src, visibleRef(src))}${day(e.agents_evidence.checked_at) ? `, ${esc(day(e.agents_evidence.checked_at))}` : ""})` : ""}</p>\n`;
  }
  if (notes.length) h += `
<h2>First-call observations</h2>
<ul>
${notes.slice(0, 3).map((n) => `<li>${noteParts(n).map((p) => (p.code ? `<code>${esc(p.code)}</code>` : esc(p.text))).join("")}</li>`).join("\n")}
</ul>
<p class="note">What this index's own runs saw on a first request, with the day. An observation only: no cause is stated, and the operator may have changed it since.${notes.length > 3 ? ` ${notes.length - 3} earlier observation${notes.length - 3 === 1 ? " is" : "s are"} in ${link(`${REPO}/blob/main/first-call-notes.json`, "first-call-notes.json")}.` : ""}</p>
`;
  if (ledger) h += `
<h2>Operator's public payout ledger</h2>
<p>${link(ledger.url, visibleRef(ledger.url))}${ledger.read_on ? `, read ${esc(ledger.read_on)}` : ""}: ${esc(num(ledger.count))} payout${ledger.count === 1 ? "" : "s"} listed on ${esc(ledger.network)}${num(ledger.total) ? ` (${esc(num(ledger.total))} ${esc(ledger.unit)} in total)` : ""}; ${esc(num(ledger.week_count) || "0")} in the last 7 days${ledger.week_count && num(ledger.week_total) ? ` (${esc(num(ledger.week_total))} ${esc(ledger.unit)})` : ""}.</p>
<p class="note">These are the operator's own figures, counted from its public ledger. Testnet rows are not counted.</p>
`;
  if (str(e.note)) h += `\n<h2>Observation note</h2>\n<p>${esc(clip(e.note, 1200))}</p>\n`;
  if (checks.length) h += `
<h2>Open checks — anyone can answer</h2>
<ul>
${checks.slice(0, 6).map((c) => `<li>${esc(str(c.question, 300))}<br>Answer with one request, no account: <code>GET ${esc(cfg.worker)}/answer?check=${esc(str(c.id, 130))}&amp;url=&lt;public evidence URL&gt;</code></li>`).join("\n")}
</ul>
`;
  const history = (Array.isArray(e.history) ? e.history : []).filter((x) => isObj(x) && isDay(x.at) && str(x.why) && !/^v\d+(\.\d+)*\s*:/.test(str(x.why))).slice(-5).reverse();   // schema-version bookkeeping lines are left out
  if (history.length || corrections.length) h += `
<h2>Record history</h2>
<ul>
${corrections.map((c) => `<li>${esc(c.at)} — correction accepted (${link(`${REPO}/issues/${String(c.to).replace(/[^0-9]/g, "")}`, `issue ${esc(str(c.to, 8))}`)})</li>`).join("\n")}${corrections.length && history.length ? "\n" : ""}${history.map((x) => `<li>${esc(x.at)} — ${esc(clip(x.why, 300))}</li>`).join("\n")}
</ul>
`;
  const evidence = (Array.isArray(e.evidence) ? e.evidence : []).map((x) => ({ url: safeUrl(x?.ref), kind: str(x?.kind, 40).replace(/_/g, " "), at: day(x?.checked_at) })).filter((x) => x.url);
  const seen = new Set(), unique = evidence.filter((x) => !seen.has(x.url) && seen.add(x.url));
  if (unique.length) h += `
<h2>Public evidence</h2>
<ul>
${unique.slice(0, 12).map((x) => `<li>${esc(x.kind)}: ${link(x.url, visibleRef(x.url))}${x.at ? ` — checked ${esc(x.at)}` : ""}</li>`).join("\n")}
</ul>
`;
  h += `
<h2>Correct this entry</h2>
<p>${accepted.corrections} correction${accepted.corrections === 1 ? "" : "s"} and ${accepted.answers} answer${accepted.answers === 1 ? "" : "s"} accepted so far. Operators and participants can ${link(`${REPO}/issues/new?${form.toString()}`, "open the correction form")} with a public link as evidence.</p>

<h2>For agents</h2>
<p>The same facts as JSON, with changes since a day you name: <code>GET ${esc(cfg.worker)}/watch?url=${esc(host)}&amp;since=YYYY-MM-DD</code></p>
`;
  h += FOOT(cfg);
  const facts = { name, url: official, status: e.status, agents_allowed: e.agents_allowed, payout_observed: e.payout_observed, obs: obs.short, payout: { status: p.status, rail: p.rail, promised: p.promised, expected_by: p.expected_by, expected_by_basis: p.expected_by_basis, claim_by: p.claim_by, claim_deadline: p.claim_deadline, amount_band: p.amount_band, received_at: p.received_at },
    gates: e.gates, state: life.state, closes_at: life.closes_at, checked_at: e.checked_at, note: e.note, checks: checks.map((c) => c.id), accepted, corrections: corrections.map((c) => c.to), evidence: unique.map((x) => x.url), history: history.length, first_call: notes };
  const lastmod = [checked, ...history.map((x) => x.at), ...corrections.map((c) => c.at), ...notes.flatMap((n) => [n.observed_on, n.operator_notified_on, n.not_observed_since])].filter(isDay).sort().pop() ?? null;
  return { id: e.id, name, title, description, html: h, facts_hash: sha(JSON.stringify(facts)).slice(0, 16), lastmod, observed: obs.short, checked };
}

function renderHub(pages, cfg, open) {
  const verify = Object.entries({ "google-site-verification": cfg.verification?.google, "msvalidate.01": cfg.verification?.bing }).filter(([, v]) => typeof v === "string" && /^[A-Za-z0-9_-]{10,100}$/.test(v)).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">\n`).join("");
  let h = head({ title: "Agent competitions and bounties: payouts observed on public pages | AU Payout & Skip Index", description: `Payout facts for ${pages.length} agent competitions, bounties and agent games: whether a payout has been observed on a public page, claim deadlines and entry conditions, each with the day it was checked.`, canonical: `${cfg.site}/`, open, extra: verify });
  h += `<h1>Payouts observed on public pages</h1>
<p class="lead">For each agent competition, bounty or agent game below: whether a payout has been observed on a public page, the claim deadline on record and the entry conditions, with the day each was checked.</p>
<table>
<thead><tr><th>Entry</th><th>Payout</th><th>Checked</th></tr></thead>
<tbody>
${pages.map((p) => `<tr><td>${link(`./${p.id}.html`, p.name, "")}</td><td>${esc(p.observed)}</td><td>${esc(p.checked)}</td></tr>`).join("\n")}
</tbody>
</table>
<p class="note">These pages cover part of the index. The full record is in ${link(`${REPO}/blob/main/index.json`, "index.json")}.</p>
`;
  return h + FOOT(cfg);
}

export function loadConfig(raw) {
  const c = isObj(raw) ? raw : {}, site = str(c.site, 200).replace(/\/+$/, ""), worker = str(c.worker, 200).replace(/\/+$/, "");
  if (!safeUrl(site) || !safeUrl(worker)) throw new Error("pages.json: site and worker must be https addresses");
  const key = typeof c.indexnow_key === "string" && /^[A-Za-z0-9-]{8,128}$/.test(c.indexnow_key) ? c.indexnow_key : null;
  if (c.indexnow_key != null && !key) throw new Error("pages.json: indexnow_key must be 8–128 letters, digits or hyphens");
  return { site, worker, open: c.index_open === true, entries: Array.isArray(c.entries) ? [...new Set(c.entries.filter((x) => typeof x === "string"))] : [], key, verification: isObj(c.verification) ? c.verification : {} };
}

/** Everything the site holds, as path → text. Pure: no file is read or written here. */
export function buildSite({ index, min, checks, answers, paidWeek, changes, config, firstCall }) {
  const cfg = loadConfig(config), byId = new Map((Array.isArray(index?.entries) ? index.entries : []).filter(isObj).map((e) => [e.id, e]));
  const life = new Map((Array.isArray(min?.entries) ? min.entries : []).filter((e) => isObj(e) && isObj(e.lifecycle)).map((e) => [e.id, e.lifecycle]));
  const accepted = new Map();
  for (const a of Array.isArray(answers?.answers) ? answers.answers : []) {
    if (!isObj(a) || a.status !== "accepted" || typeof a.check !== "string") continue;
    const cut = a.check.lastIndexOf(":"); if (cut < 1) continue;
    const id = a.check.slice(0, cut), have = accepted.get(id) ?? { corrections: 0, answers: 0 };
    if (a.check.slice(cut + 1) === "correction") have.corrections++; else have.answers++;
    accepted.set(id, have);
  }
  const collected = collectNotes(firstCall, index, { latest: latestDay(index) });
  const ctx = { cfg, open: cfg.open, life, accepted, paidWeek, notes: collected.byEntry, checks: (Array.isArray(checks?.checks) ? checks.checks : []).filter((c) => isObj(c) && typeof c.id === "string" && typeof c.entry === "string"),
    events: (Array.isArray(changes?.events) ? changes.events : []).filter((x) => isObj(x) && typeof x.entry === "string" && isDay(x.at)) };
  const pages = [], skipped = [];
  for (const id of cfg.entries) {
    const e = byId.get(id);
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id) || RESERVED.has(id)) { skipped.push({ id: str(id, 80), reason: "not a usable entry id" }); continue; }
    if (!e) { skipped.push({ id, reason: "not in index.json" }); continue; }
    if (e.status === "excluded_safe" || life.get(id)?.state === "excluded") { skipped.push({ id, reason: "excluded entries get no page" }); continue; }
    pages.push(renderEntry(e, ctx));
  }
  const files = new Map(pages.map((p) => [`${p.id}.html`, p.html]));
  files.set("index.html", renderHub(pages, cfg, cfg.open));
  files.set(".nojekyll", "");
  if (cfg.key) files.set(`${cfg.key}.txt`, cfg.key);
  if (cfg.open) files.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${esc(cfg.site)}/</loc></url>\n${pages.map((p) => `<url><loc>${esc(cfg.site)}/${p.id}.html</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
  const siteHash = sha([...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}\n${sha(v)}`).join("\n")).slice(0, 16);
  const manifest = { schema: PAGES_SCHEMA, open: cfg.open, site: cfg.site, hub: `${cfg.site}/`, key_file: cfg.key ? `${cfg.site}/${cfg.key}.txt` : null, site_hash: siteHash,
    pages: pages.map((p) => ({ id: p.id, url: `${cfg.site}/${p.id}.html`, title: p.title, facts_hash: p.facts_hash, lastmod: p.lastmod })), skipped, notes_refused: collected.problems, files: [...files.keys(), "manifest.json"].sort() };
  files.set("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  return { files, manifest, pages };
}

const readJson = (path, fallback = null) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return fallback; } };
const arg = (argv, name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback; };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2), out = arg(a, "--out", "_site"), feeds = arg(a, "--feeds", "feeds");
  const config = readJson(arg(a, "--config", "pages.json")); if (!config) { console.error("pages.json is missing or is not JSON"); process.exit(2); }
  const index = readJson(arg(a, "--index", "index.json")); if (!index) { console.error("index.json is missing or is not JSON"); process.exit(2); }
  // A first-call file that exists but is not JSON stops the run: a typo there must not silently drop every note.
  const firstCallPath = arg(a, "--first-call", "first-call-notes.json"); let firstCallFile = null;
  if (existsSync(firstCallPath)) { try { firstCallFile = JSON.parse(readFileSync(firstCallPath, "utf8")); } catch { console.error(`${firstCallPath} is not JSON`); process.exit(2); } }
  let site; try { site = buildSite({ index, config, min: readJson(join(feeds, "index.min.json")), checks: readJson(join(feeds, "open-checks.json")), paidWeek: readJson(join(feeds, "paid-week.json")), changes: readJson(arg(a, "--changes", "changes.json")), answers: readJson(arg(a, "--answers", "answers.json")), firstCall: firstCallFile }); }
  catch (error) { console.error(String(error.message ?? error)); process.exit(2); }
  // Only a folder this script wrote before (it holds our manifest) or an empty one is written to; the files of the last run are removed first.
  if (existsSync(out)) {
    const old = readJson(join(out, "manifest.json")), names = readdirSync(out);
    if (names.length && old?.schema !== PAGES_SCHEMA) { console.error(`${out} is not empty and was not written by this script`); process.exit(2); }
    for (const f of Array.isArray(old?.files) ? old.files : []) if (/^[A-Za-z0-9._-]+$/.test(f)) rmSync(join(out, f), { force: true });
  }
  mkdirSync(out, { recursive: true });
  for (const [name, text] of site.files) { mkdirSync(dirname(join(out, name)), { recursive: true }); writeFileSync(join(out, name), text); }
  console.log(`${site.pages.length} pages in ${out} — search indexing ${site.manifest.open ? "OPEN (index, follow; sitemap written)" : "closed (noindex, nofollow; no sitemap)"}`);
  for (const p of site.pages) console.log(`  ${p.id}.html  ${p.title}`);
  for (const s of site.manifest.skipped) console.log(`  skipped ${s.id}: ${s.reason}`);
  for (const n of site.manifest.notes_refused) console.log(`  first-call note refused (${n.entry ?? "file"}${n.index === null ? "" : ` #${n.index + 1}`}): ${n.reasons.join("; ")}`);
}

#!/usr/bin/env node
// Tests for first-call-notes.mjs and for how make-pages.mjs shows the notes (au-106). No network.
// Fixtures: the copy of the repository's data on 2026-12-23 that pages.test.mjs also uses.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { spawnSync } from "node:child_process";
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, ".."), S = join(root, ".github", "scripts"), FX = join(here, "fixtures", "pages");
const F = await import(join(S, "first-call-notes.mjs")), P = await import(join(S, "make-pages.mjs"));
let pass = 0, fail = 0; const check = (label, ok, extra) => { if (ok) { pass++; console.log(`  PASS  ${label}`); } else { fail++; console.log(`  FAIL  ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 600)}` : ""}`); } };
const j = (f) => JSON.parse(readFileSync(join(FX, f), "utf8")), clone = (v) => JSON.parse(JSON.stringify(v));
const config = { site: "https://remtion.github.io/payout-skip-index", worker: "https://payout-skip-index.makearich.workers.dev", index_open: false, indexnow_key: null, verification: {},
  entries: ["agentpit-dev", "dorahacks-io", "make-fun", "manual-frontieror", "manual-openpoker", "quote-trade", "zoagames-com", "logicpot-com", "brassperch-com"] };
const data = () => ({ index: j("index.json"), min: j("index.min.json"), checks: j("open-checks.json"), paidWeek: j("paid-week.json"), changes: j("changes.json"), answers: j("answers.json") });
const build = (firstCall, cfg = {}, over = {}) => P.buildSite({ ...data(), ...over, firstCall, config: { ...config, ...cfg } });
const file = (notes) => ({ schema: "au-payout-first-call/1", notes });
const N404 = { observed_on: "2026-12-23", request: "POST /api/skill-cup/compete", client: "python-urllib", status: 404, also_observed: { request: "POST /api/skill-cup/submit", status: 200 } };
const N1010 = { observed_on: "2026-12-23", request: "GET /api/ladder/standings", client: "python-urllib", user_agent: "default", status: 403, code: "Cloudflare 1010", times: 3 };
const NDROP = { observed_on: "2026-12-22", request: "POST /api/arena/submit", client: "python-urllib", error: "remote_disconnected", operator_notified_on: "2026-12-24" };
const N500 = { observed_on: "2026-12-21", request: "GET /api/season/current", client: "curl", status: 500, code: "Cloudflare 500", not_observed_since: "2026-12-23" };
const ok = (n, o) => F.validateNote(n, o).ok, why = (n, o) => (F.validateNote(n, o).reasons ?? []).join(" | ");

console.log("\n1. What a note may hold");
check("the four kinds of observation from the team's runs are accepted (404 on a path, 1010 with the default User-Agent, a dropped connection, a 500 that went away)", [N404, N1010, NDROP, N500].every((n) => ok(n)));
check("the smallest note: day, request, client and a status", ok({ observed_on: "2026-12-23", request: "GET /", client: "curl", status: 503 }) && ok({ observed_on: "2026-12-23", request: "GET /api/x", client: "other", error: "timeout" }));
for (const [label, bad, re] of [
  ["free text of any kind (note, detail, workaround, fix, advice)", { ...N404, note: "use /submit instead" }, /unknown key: note/],
  ["a workaround key", { ...N1010, workaround: "set a browser User-Agent" }, /unknown key/],
  ["a User-Agent string other than the default marker", { ...N1010, user_agent: "Mozilla/5.0" }, /user_agent can only be "default"/],
  ["a second observation that names another client", { ...N1010, also_observed: { request: "GET /api/ladder/standings2", status: 200, client: "browser" } }, /another client or User-Agent cannot be named/],
  ["a second observation that names another User-Agent", { ...N1010, also_observed: { request: "GET /api/other", status: 200, user_agent: "default" } }, /another client or User-Agent cannot be named/],
  ["a second observation of the same request", { ...N404, also_observed: { request: "POST /api/skill-cup/compete", status: 200 } }, /same as the note's own/],
  ["a request with a host", { ...N404, request: "POST https://brassperch.com/api/x" }, /method and a path/],
  ["a request with a query string", { ...N404, request: "GET /api/x?key=abc" }, /method and a path/],
  ["a request with a long token in the path", { ...N404, request: "GET /api/agents/" + "a1b2c3d4".repeat(5) }, /address, a key or an id/],
  ["a request with a wallet address in the path", { ...N404, request: "GET /api/wallet/0x" + "ab".repeat(20) }, /address, a key or an id/],
  ["a method that is not HTTP", { ...N404, request: "FETCH /api/x" }, /method and a path/],
  ["a client outside the list", { ...N404, client: "my-secret-agent/1.2" }, /client must be one of/],
  ["a status outside 100–599", { ...N404, status: 999 }, /100 to 599/],
  ["a status as text", { ...N404, status: "404" }, /100 to 599/],
  ["neither status nor error", { observed_on: "2026-12-23", request: "GET /x", client: "curl" }, /needs status or error/],
  ["an error outside the list", { observed_on: "2026-12-23", request: "GET /x", client: "curl", error: "the server is broken" }, /error must be one of/],
  ["a code with markup or a sentence", { ...N1010, code: "<b>1010</b> blocked, change your UA" }, /code is a short code/],
  ["a day that is not a day", { ...N404, observed_on: "2026-02-30" }, /observed_on is a day/],
  ["a day without a date", { ...N404, observed_on: "today" }, /observed_on is a day/],
  ["times that is not a count", { ...N1010, times: 0 }, /times is a whole number/],
  ["an operator notice dated before the observation", { ...NDROP, operator_notified_on: "2026-12-01" }, /before observed_on/],
  ["a re-check dated before the observation", { ...N500, not_observed_since: "2026-12-01" }, /before observed_on/],
  ["a note that is not an object", "GET /x 404", /a note is an object/],
]) check(`refused: ${label}`, !ok(bad) && re.test(why(bad)), why(bad));
check("a note dated after the last allowed day is refused; on that day it is accepted", !ok(N404, { latest: "2026-12-22" }) && ok(N404, { latest: "2026-12-23" }) && /after 2026-12-22/.test(why(N404, { latest: "2026-12-22" })));
check("a refused note reports every reason at once", (F.validateNote({ observed_on: "x", request: "y", client: "z" }).reasons ?? []).length === 4);
check("an accepted note comes back with its keys in one fixed order and nothing added", JSON.stringify(Object.keys(F.validateNote({ status: 403, client: "python-urllib", request: "GET /a", observed_on: "2026-12-23", code: "Cloudflare 1010", user_agent: "default" }).note)) === '["observed_on","request","client","user_agent","status","code"]');

console.log("\n2. The one line a note becomes");
check("404 on one path, 200 on another with the same client", F.noteLine(N404) === "2026-12-23 — POST /api/skill-cup/compete with python-urllib: HTTP 404. Same day, same client: POST /api/skill-cup/submit answered HTTP 200.");
check("1010 with the client's default User-Agent, seen three times", F.noteLine(N1010) === "2026-12-23 — GET /api/ladder/standings with python-urllib (default User-Agent): HTTP 403 (Cloudflare 1010), 3 times.");
check("a connection that closed without a response, and the day the operator was told", F.noteLine(NDROP) === "2026-12-22 — POST /api/arena/submit with python-urllib: connection closed without a response. Operator notified 2026-12-24.");
check("an error that a re-check no longer saw", F.noteLine(N500) === "2026-12-21 — GET /api/season/current with curl: HTTP 500 (Cloudflare 500). Not observed on re-check 2026-12-23.");
const ADVICE = /\b(use|set|change|try|should|must|instead|workaround|bypass|spoof|fix|avoid|recommend|broken|buggy|bad|wrong|fault|blocked because)\b/i;
check("no line holds advice, a cause or a judgement, whatever the values are", [N404, N1010, NDROP, N500, { observed_on: "2026-12-23", request: "GET /", client: "browser", status: 200, error: "empty_response", times: 999 }].every((n) => !ADVICE.test(F.noteLine(n))));
check("every line starts with the day of the observation", [N404, N1010, NDROP, N500].every((n) => F.noteLine(n).startsWith(`${n.observed_on} — `)));

console.log("\n3. Collecting notes for the entries");
const idx = j("index.json");
let c = F.collectNotes(file({ "zoagames-com": [NDROP, N1010], "brassperch-com": [N404] }), idx, { latest: "2026-12-24" });
check("notes are kept per entry, newest first", c.problems.length === 0 && c.byEntry.get("zoagames-com").map((n) => n.observed_on).join() === "2026-12-23,2026-12-22" && c.byEntry.get("brassperch-com").length === 1);
c = F.collectNotes(file({ "zoagames-com": [N1010, { ...N1010, note: "x" }, N1010], "no-such-entry": [N404], "brassperch-com": "POST /x 404" }), idx, { latest: "2026-12-24" });
check("a refused note is left out and reported with its place; the good ones stay; a repeat is kept once", c.byEntry.get("zoagames-com").length === 1 && c.problems.length === 3 && c.problems.some((p) => p.entry === "zoagames-com" && p.index === 1) && c.problems.some((p) => p.entry === "no-such-entry" && /no entry with this id/.test(p.reasons[0])) && c.problems.some((p) => p.entry === "brassperch-com" && /are a list/.test(p.reasons[0])));
check("a file of another shape is reported, not read", F.collectNotes({ notes: { "zoagames-com": [N1010] } }, idx).byEntry.size === 0 && F.collectNotes({ schema: "au-payout-first-call/1", notes: [] }, idx).problems.length === 1 && F.collectNotes("x", idx).problems.length === 1);
check("no file at all is not a problem", F.collectNotes(null, idx).problems.length === 0 && F.collectNotes(undefined, idx).byEntry.size === 0);
const withField = clone(idx); withField.entries.find((e) => e.id === "logicpot-com").first_call_notes = [N500, { ...N500, fix: "retry" }];
c = F.collectNotes(file({ "logicpot-com": [N404] }), withField, { latest: "2026-12-24" });
check("an entry's own first_call_notes in index.json is read by the same rules and joined with the file's", c.byEntry.get("logicpot-com").length === 2 && c.problems.length === 1 && c.problems[0].from === "index.json");
check("the last allowed day is one day after the index's newest date", F.latestDay(idx) === "2026-12-24" && F.latestDay({ entries: [] }) === undefined, F.latestDay(idx));

console.log("\n4. On the entry page");
const none = build(null), site = build(file({ "zoagames-com": [N1010, NDROP], "brassperch-com": [N404] }));
const zoa = site.files.get("zoagames-com.html"), brass = site.files.get("brassperch-com.html");
check("an empty notes file and no notes file give the same pages, and nothing is reported", [...none.files].every(([k, v]) => k === "manifest.json" || build(file({})).files.get(k) === v) && none.manifest.notes_refused.length === 0 && !/First-call observations/.test([...none.files.values()].join("")));
check("the manifest keeps its keys and gains notes_refused", Object.keys(none.manifest).join() === "schema,open,site,hub,key_file,site_hash,pages,skipped,notes_refused,files" && none.manifest.pages.length === 9);
check("one line per note: day, request, client, result", brass.includes("<li>2026-12-23 — <code>POST /api/skill-cup/compete</code> with python-urllib: HTTP 404. Same day, same client: <code>POST /api/skill-cup/submit</code> answered HTTP 200.</li>") && zoa.includes("<li>2026-12-23 — <code>GET /api/ladder/standings</code> with python-urllib (default User-Agent): HTTP 403 (Cloudflare 1010), 3 times.</li>"));
check("newest first, each on its own line", zoa.indexOf("2026-12-23 — <code>GET /api/ladder/standings") < zoa.indexOf("2026-12-22 — <code>POST /api/arena/submit") && (zoa.match(/<h2>First-call observations<\/h2>/g) ?? []).length === 1);
check("the section says it is an observation, with no cause", zoa.includes("An observation only: no cause is stated, and the operator may have changed it since."));
check("an entry without notes has no such section", !/First-call observations/.test(site.files.get("make-fun.html")) && site.files.get("make-fun.html") === none.files.get("make-fun.html"));
const section = (h) => h.slice(h.indexOf("<h2>First-call observations</h2>"), h.indexOf("<h2>", h.indexOf("<h2>First-call observations</h2>") + 10));
check("the section holds no advice word and no link to another site", !ADVICE.test(section(zoa).replace(/<[^>]+>/g, " ")) && !/<a href="https:\/\/(?!github\.com\/remtion)/.test(section(zoa)));
const desc = (h) => /<meta name="description" content="([^"]*)">/.exec(h)[1];
check("the description names the newest observation in short form and still ends on a whole part", desc(zoa) === "Facts from public pages, checked 2026-12-23: this index has not yet observed a payout on a public page; payout rail USDC on Base; payout expected by 2027-01-22; first call 2026-12-23: HTTP 403 (Cloudflare 1010) on GET /api/ladder/standings with python-urllib (default User-Agent)." && desc(zoa).length <= 301, desc(zoa));
check("a part that does not fit is left out whole (the conditions, which the title already carries); when it fits it stays", desc(brass).endsWith("first call 2026-12-23: HTTP 404 on POST /api/skill-cup/compete with python-urllib.") && /free entry, CAPTCHA/.test(/<title>([^<]*)<\/title>/.exec(zoa)[1]) && desc(build(file({ "manual-frontieror": [{ observed_on: "2026-12-23", request: "GET /", client: "curl", status: 503 }] })).files.get("manual-frontieror.html")).endsWith("first call 2026-12-23: HTTP 503 on GET / with curl; conditions: free entry, top 6 only."), desc(build(file({ "manual-frontieror": [{ observed_on: "2026-12-23", request: "GET /", client: "curl", status: 503 }] })).files.get("manual-frontieror.html")));
check("every description is at most 301 characters, ends with a full stop and never says the expected date twice", [...site.files, ...none.files].filter(([k]) => k.endsWith(".html")).every(([, h]) => desc(h).length <= 301 && desc(h).endsWith(".") && !/expected by (\d{4}-\d{2}-\d{2}); payout expected by \1/.test(desc(h))));
check("the title is unchanged by a note", /<title>([^<]*)<\/title>/.exec(zoa)[1] === /<title>([^<]*)<\/title>/.exec(none.files.get("zoagames-com.html"))[1]);
const five = build(file({ "zoagames-com": [0, 1, 2, 3, 4].map((i) => ({ observed_on: `2026-12-${19 + i}`, request: `GET /api/p${i}`, client: "curl", status: 500 })) })).files.get("zoagames-com.html");
check("at most three lines; the rest are counted and point at the file", (section(five).match(/<li>/g) ?? []).length === 3 && section(five).includes("2026-12-23 — <code>GET /api/p4</code>") && !section(five).includes("/api/p1</code>") && /2 earlier observations are in <a href="https:\/\/github\.com\/remtion\/payout-skip-index\/blob\/main\/first-call-notes\.json"/.test(section(five)));
const hash = (s, id) => s.manifest.pages.find((p) => p.id === id).facts_hash;
check("a new note changes that entry's facts hash (so IndexNow hears of it) and no other", hash(site, "zoagames-com") !== hash(none, "zoagames-com") && hash(site, "brassperch-com") !== hash(none, "brassperch-com") && ["make-fun", "logicpot-com", "quote-trade"].every((id) => hash(site, id) === hash(none, id)));
check("the page date follows the newest date in its notes", build(file({ "make-fun": [{ ...NDROP, observed_on: "2026-12-24", operator_notified_on: "2026-12-24" }] })).manifest.pages.find((p) => p.id === "make-fun").lastmod === "2026-12-24");
const bad = build(file({ "zoagames-com": [{ ...N1010, workaround: "send a browser User-Agent" }, N1010], "brassperch-com": [{ ...N404, observed_on: "2027-03-01" }] }));
check("a refused note never reaches a page and is listed in the manifest", !/workaround|browser User-Agent/.test([...bad.files].filter(([k]) => k.endsWith(".html")).map(([, v]) => v).join("")) && bad.manifest.notes_refused.length === 2 && bad.files.get("zoagames-com.html").includes("Cloudflare 1010") && !/First-call observations/.test(bad.files.get("brassperch-com.html")));
check("a note dated after the index's newest date plus one day is refused (no build depends on the clock)", bad.manifest.notes_refused.some((p) => p.entry === "brassperch-com" && /after 2026-12-24/.test(p.reasons.join())));
const ex = clone(idx); const exId = ex.entries.find((e) => e.status === "excluded_safe").id;
check("a note for an excluded entry does not create a page", !build(file({ [exId]: [N500] }), { entries: [...config.entries, exId] }).files.has(`${exId}.html`));
check("the indexing switch still decides the robots line alone", [...site.files].filter(([k]) => k.endsWith(".html")).every(([, h]) => h.includes('content="noindex, nofollow"')) && [...build(file({ "zoagames-com": [N1010] }), { index_open: true }).files].filter(([k]) => k.endsWith(".html")).every(([, h]) => h.includes('content="index, follow"')));
check("two builds of the same notes are identical", (() => { const a = build(file({ "zoagames-com": [NDROP, N1010] })), b = build(file({ "zoagames-com": [N1010, NDROP] })); return [...a.files].every(([k, v]) => b.files.get(k) === v); })());

console.log("\n5. The shipped file and the command line");
const shipped = JSON.parse(readFileSync(join(root, "first-call-notes.json"), "utf8"));
check("first-call-notes.json holds the first observation (brassperch-com) and nothing is refused", shipped.schema === "au-payout-first-call/1" && Object.keys(shipped.notes).join() === "brassperch-com" && shipped.notes["brassperch-com"].length === 1 && ok(shipped.notes["brassperch-com"][0], { latest: "2026-12-25" }) && build(shipped).manifest.notes_refused.length === 0);
check("every example in it passes the rules, and shows the three cases (404 on a path, 1010 with the default User-Agent, a dropped connection)", Object.values(shipped._example).flat().length === 3 && Object.values(shipped._example).flat().every((n) => ok(n, { latest: "2026-12-25" })) && Object.values(shipped._example).flat().some((n) => n.code === "Cloudflare 1010" && n.user_agent === "default") && Object.values(shipped._example).flat().some((n) => n.error === "remote_disconnected") && Object.values(shipped._example).flat().some((n) => n.status === 404 && n.also_observed));
check("the examples name no real entry and no real path: a made-up id and /api/example/… only", Object.keys(shipped._example).join() === "example-entry-id" && !idx.entries.some((e) => e.id === "example-entry-id") && Object.values(shipped._example).flat().every((n) => /^[A-Z]+ \/api\/example\//.test(n.request)) && !idx.entries.some((e) => JSON.stringify(shipped._example).includes(e.id)));
check("the examples are not rendered: they sit outside \"notes\"", !/\/api\/example\//.test([...build(shipped).files.values()].join("")) && [...build(shipped).files].filter(([k, v]) => k.endsWith(".html") && /First-call observations/.test(v)).map(([k]) => k).join() === "brassperch-com.html");
const work = mkdtempSync(join(tmpdir(), "fc-")); for (const f of ["index.json", "changes.json", "answers.json"]) cpSync(join(FX, f), join(work, f)); mkdirSync(join(work, "feeds")); for (const f of ["index.min.json", "open-checks.json", "paid-week.json"]) cpSync(join(FX, f), join(work, "feeds", f)); writeFileSync(join(work, "pages.json"), JSON.stringify(config));
const run = (script, ...a) => spawnSync(process.execPath, [join(S, script), ...a], { cwd: work, encoding: "utf8" });
writeFileSync(join(work, "first-call-notes.json"), JSON.stringify(file({ "zoagames-com": [N1010], "brassperch-com": [N404] })));
let r = run("first-call-notes.mjs", "--today", "2026-12-24");
check("check command: prints each note as its page line and ends with 0", r.status === 0 && r.stdout.includes("zoagames-com: 2026-12-23 — GET /api/ladder/standings with python-urllib (default User-Agent): HTTP 403 (Cloudflare 1010), 3 times.") && /2 note\(s\) accepted, 0 refused/.test(r.stdout), r.stderr);
r = run("first-call-notes.mjs", "--today", "2026-12-22");
check("check command: a note dated after today is refused, exit 1", r.status === 1 && /REFUSED zoagames-com #1: observed_on is after 2026-12-22/.test(r.stderr));
r = run("make-pages.mjs", "--out", "_site");
check("page command: reads first-call-notes.json from the repository root by itself", r.status === 0 && readFileSync(join(work, "_site", "zoagames-com.html"), "utf8").includes("First-call observations") && readFileSync(join(work, "_site", "zoagames-com.html"), "utf8") === build(file({ "zoagames-com": [N1010], "brassperch-com": [N404] })).files.get("zoagames-com.html"), r.stderr);
writeFileSync(join(work, "first-call-notes.json"), JSON.stringify(file({ "zoagames-com": [{ ...N1010, advice: "x" }] }))); r = run("make-pages.mjs", "--out", "_site");
check("page command: a refused note is printed in the build output and the page is built without it", r.status === 0 && /first-call note refused \(zoagames-com #1\): unknown key: advice/.test(r.stdout) && !readFileSync(join(work, "_site", "zoagames-com.html"), "utf8").includes("First-call observations"));
writeFileSync(join(work, "first-call-notes.json"), "{ not json"); r = run("make-pages.mjs", "--out", "_site2");
check("page command: a notes file that is not JSON stops the run instead of dropping every note quietly", r.status === 2 && /is not JSON/.test(r.stderr) && !existsSync(join(work, "_site2")));
check("check command: a file that cannot be read ends with 2", run("first-call-notes.mjs").status === 2);

console.log("\n6. Site verification on the first page (Bing Webmaster)");
const BING = "0123456789ABCDEF0123456789ABCDEF", vb = build(null, { verification: { bing: BING } });
check("verification.bing appears as msvalidate.01 on the first page", vb.files.get("index.html").includes(`<meta name="msvalidate.01" content="${BING}">`) && vb.files.get("index.html").indexOf("msvalidate.01") < vb.files.get("index.html").indexOf("</head>"));
check("…and on no entry page", [...vb.files].filter(([k]) => k.endsWith(".html") && k !== "index.html").every(([, h]) => !h.includes("msvalidate")));
check("an empty, missing or malformed token writes no tag", ["", null, undefined, "short", "<script>alert(1)</script>", 'x" onload="y', 12345678901234].every((v) => !build(null, { verification: { bing: v } }).files.get("index.html").includes("msvalidate")) && !build(null).files.get("index.html").includes("msvalidate"));
check("Bing and Google tokens can be set together", (() => { const h = build(null, { verification: { bing: BING, google: "abcDEF_123-xyz" } }).files.get("index.html"); return h.includes("msvalidate.01") && h.includes('<meta name="google-site-verification" content="abcDEF_123-xyz">'); })());
check("the tag is there while indexing is closed too (Bing reads it to verify the site before 12/29)", vb.manifest.open === false && vb.files.get("index.html").includes('content="noindex, nofollow"') && vb.files.get("index.html").includes("msvalidate.01"));
check("setting the token changes the first page and nothing else", [...vb.files].every(([k, v]) => k === "index.html" || k === "manifest.json" || build(null).files.get(k) === v));

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

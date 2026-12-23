#!/usr/bin/env node
// indexnow.mjs — decides whether the Pages site needs a new deploy and which addresses to send to IndexNow, then sends them. No dependencies.
//
//   node .github/scripts/indexnow.mjs plan   --site-dir _site [--previous <file | https address>] [--out _plan.json]
//   node .github/scripts/indexnow.mjs submit --site-dir _site --plan _plan.json [--wait 120]
//
// plan    compares the manifest just built with the one on the live site (its manifest.json).
//         deploy: the built site differs from the live one.   submit: there is something to send.
//         Nothing is sent while pages.json has index_open false, or without indexnow_key — with one exception: when the switch goes
//         from open back to closed, every page is sent once so that search engines re-read it and see "noindex".
// submit  first reads <key>.txt from the live site and stops if it does not hold the key (a 200/202 from IndexNow does not prove the key was
//         accepted). Then one POST to api.indexnow.org with keyLocation, because the key file is not at the root of the host.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA = "au-payout-pages/1", ENDPOINT = "https://api.indexnow.org/indexnow";
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const pagesOf = (m) => new Map((isObj(m) && m.schema === SCHEMA && Array.isArray(m.pages) ? m.pages : []).filter((p) => isObj(p) && typeof p.url === "string").map((p) => [p.url, String(p.facts_hash)]));

/** What to do, from the live manifest (or null when there is none) and the one just built. */
export function plan(previous, next) {
  if (!isObj(next) || next.schema !== SCHEMA) throw new Error("the built manifest is missing or has another schema");
  const prev = isObj(previous) && previous.schema === SCHEMA ? previous : null, was = pagesOf(prev), now = pagesOf(next);
  const deploy = !prev || prev.site_hash !== next.site_hash;
  const base = { schema: "au-payout-pages-plan/1", deploy, submit: false, reason: "", host: new URL(next.site).hostname, key_file: next.key_file ?? null, urls: [] };
  if (!next.key_file) return { ...base, reason: next.open ? "index open but no indexnow_key in pages.json: nothing is sent" : "index closed" };
  const wasOpen = prev?.open === true;
  if (!next.open && !wasOpen) return { ...base, reason: "index closed" };
  const urls = new Set();
  if (next.open !== wasOpen) { for (const u of now.keys()) urls.add(u); for (const u of was.keys()) urls.add(u); urls.add(next.hub); }          // the switch moved: everything once
  else {
    for (const [u, h] of now) if (was.get(u) !== h) urls.add(u);                 // new or changed
    for (const u of was.keys()) if (!now.has(u)) urls.add(u);                    // removed: engines re-read it and get 404
    if ([...now.keys()].some((u) => !was.has(u)) || [...was.keys()].some((u) => !now.has(u))) urls.add(next.hub);
  }
  const list = [...urls].filter((u) => u.startsWith(next.site + "/")).sort();
  return { ...base, submit: list.length > 0, reason: list.length ? (next.open !== wasOpen ? (next.open ? "index opened: all pages" : "index closed again: all pages, so that noindex is seen") : "changed pages") : "nothing changed", urls: list };
}

/** Sends the plan. Returns { sent, status, reason }; never throws for a refused or failed request. */
export async function submit(p, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), waitSeconds = 120 } = {}) {
  if (!isObj(p) || !p.submit || !Array.isArray(p.urls) || !p.urls.length) return { sent: 0, status: null, reason: "nothing to send" };
  const key = /\/([A-Za-z0-9-]{8,128})\.txt$/.exec(String(p.key_file))?.[1];
  if (!key) return { sent: 0, status: null, reason: "no key file in the plan" };
  // The key file must be live before the request: the deploy that publishes it may have finished seconds ago.
  let live = false;
  for (let waited = 0; ; waited += 15) {
    try { const r = await fetchImpl(p.key_file, { headers: { accept: "text/plain" } }); if (r.ok && (await r.text()).trim() === key) { live = true; break; } } catch { /* try again */ }
    if (waited + 15 > waitSeconds) break;
    await sleep(15_000);
  }
  if (!live) return { sent: 0, status: null, reason: "the key file on the live site is missing or holds another key: nothing sent" };
  let res;
  try { res = await fetchImpl(ENDPOINT, { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: p.host, key, keyLocation: p.key_file, urlList: p.urls.slice(0, 10_000) }) }); }
  catch { return { sent: 0, status: null, reason: "request failed" }; }
  return res.status === 200 || res.status === 202 ? { sent: p.urls.length, status: res.status, reason: "accepted" } : { sent: 0, status: res.status, reason: "refused" };
}

const arg = (argv, name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback; };
const output = (pairs) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(pairs).map(([k, v]) => `${k}=${v}\n`).join("")); };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [mode, ...a] = process.argv.slice(2), dir = arg(a, "--site-dir", "_site");
  if (mode === "plan") {
    const next = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")), from = arg(a, "--previous", `${next.site}/manifest.json`);
    let previous = null;
    try { previous = /^https:\/\//.test(from) ? await (async () => { const r = await fetch(from, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) }); return r.ok ? await r.json() : null; })() : JSON.parse(readFileSync(from, "utf8")); }
    catch { previous = null; }                                     // no live site yet, or it cannot be read: deploy
    const p = plan(previous, next); writeFileSync(arg(a, "--out", "_plan.json"), JSON.stringify(p, null, 2) + "\n"); output({ deploy: p.deploy, submit: p.submit });
    console.log(`deploy: ${p.deploy} · IndexNow: ${p.submit ? `${p.urls.length} address${p.urls.length === 1 ? "" : "es"}` : "nothing"} (${p.reason})`);
  } else if (mode === "submit") {
    const r = await submit(JSON.parse(readFileSync(arg(a, "--plan", "_plan.json"), "utf8")), { waitSeconds: Number(arg(a, "--wait", "120")) || 0 });
    console.log(`IndexNow: ${r.reason}${r.status ? ` (HTTP ${r.status})` : ""}${r.sent ? ` — ${r.sent} sent` : ""}`);
    if (r.reason !== "accepted" && r.reason !== "nothing to send") process.exit(1);
  } else { console.error("usage: indexnow.mjs plan|submit --site-dir <dir> …"); process.exit(2); }
}

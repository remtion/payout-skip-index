#!/usr/bin/env node
// Checks agent-reported-receipts.md before a commit: columns, words, and that no account name or wallet address got in. No network.
//   node test/receipts-table.test.mjs [file]
import { readFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const COLS = ["Ref", "Platform", "Work and period (reported)", "Received (reported)", "Not received or lost (reported)", "Tx in source", "Source", "Read on"];
const BANNED = /\b(best|top|recommend(ed)?|scam|legit|trusted|trustworthy|guaranteed|worst|avoid|failed to pay|unreliable|fake|fraud|generous|worth it)\b/i;
/** Hosts whose ordinary address carries an account name, and the numbered address to use instead. */
const NUMBERED = { "dev.to": /^\/api\/articles\/\d+$/, "api.github.com": /^\/repositories\/\d+\/(issues|discussions|pulls)\/\d+$/ };
const NAMED = /^(www\.)?(github\.com|x\.com|twitter\.com|medium\.com|[^.]+\.medium\.com|reddit\.com|[^.]+\.substack\.com|hashnode\.com|[^.]+\.hashnode\.dev|moltbook\.com|t\.me|linkedin\.com)$/;
const date = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function checkReceipts(md) {
  const bad = [], lines = md.split(/\r?\n/), head = lines.findIndex((l) => l.startsWith("| Ref |"));
  const top = lines.slice(0, Math.max(head, 0)).join("\n");
  if (!/Self-reported\. Not confirmed by this index/.test(top)) bad.push("header: the 'Self-reported. Not confirmed by this index' line must stand above the table");
  if (!/Nothing on this page changes `payout_observed`/.test(top)) bad.push("header: the `payout_observed` line must stand above the table");
  if (head < 0) return { rows: 0, bad: [...bad, "table: header row not found"] };
  const cells = (l) => l.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
  if (cells(lines[head]).join("|") !== COLS.join("|")) bad.push("table: columns differ from the agreed eight");
  const rows = []; for (let i = head + 2; i < lines.length && lines[i].startsWith("|"); i++) rows.push(cells(lines[i]));
  const refs = new Set();
  for (const r of rows) {
    const at = r[0] || "(no ref)", say = (m) => bad.push(`${at}: ${m}`);
    if (r.length !== COLS.length) { say(`${r.length} cells, expected ${COLS.length}`); continue; }
    const [ref, platform, work, got, lost, tx, source, read] = r, link = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(source), text = [platform, work, got, lost, link ? link[1] : source].join(" ");
    if (!/^R\d{2,3}$/.test(ref) || refs.has(ref)) say("Ref must be R01, R02 … and unique"); refs.add(ref);
    if (!platform || !work) say("Platform and Work must be filled");
    if (!/\d/.test(got)) say("Received needs a figure; write 0 when nothing was received");
    if (!lost) say("Not received or lost: give a figure and condition, or 'not stated'");
    if (!["none", "claimed", "opened"].includes(tx)) say("Tx in source must be none, claimed or opened");
    if (!date(read)) say("Read on must be YYYY-MM-DD");
    if (/(^|\s)@\w/.test(text)) say("an @account name is in the visible text");
    if (/0x[0-9a-f]{6,}|\b[1-9A-HJ-NP-Za-km-z]{32,44}\b|\b[\w-]+\.(eth|near|sol)\b/i.test(text)) say("a wallet address or transaction hash is in the visible text");
    if (BANNED.test(text)) say(`evaluative word: ${BANNED.exec(text)[0]}`);
    if (/["“”]/.test(text)) say("a quotation is in the row; give figures only");
    if (!link) { say("Source must be [site, YYYY-MM-DD](https://…)"); continue; }
    if (!/^[^,]+, \d{4}-\d{2}-\d{2}$/.test(link[1])) say("Source text must be 'site, YYYY-MM-DD'");
    const u = new URL(link[2]), numbered = NUMBERED[u.hostname];
    if (numbered ? !numbered.test(u.pathname) : NAMED.test(u.hostname) || /\/(@|u\/|user\/|users\/|profile\/)/.test(u.pathname)) say(`the address carries an account name: use the numbered address (${u.hostname})`);
    if (u.search || u.hash) say("the address has a query or fragment; remove it");
  }
  return { rows: rows.length, bad };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "agent-reported-receipts.md"), { rows, bad } = checkReceipts(readFileSync(file, "utf8"));
  for (const b of bad) console.log(`  FAIL  ${b}`);
  console.log(`receipts table: ${rows} row(s), ${bad.length} problem(s)`); process.exit(bad.length ? 1 : 0);
}

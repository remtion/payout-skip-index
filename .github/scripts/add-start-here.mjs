#!/usr/bin/env node
// add-start-here.mjs — puts a small "start_here" block as the first key of index.json, so an agent that reads only this file
// finds the small files to use on its next visit. Pointers only; the block does not change from day to day.
//   node .github/scripts/add-start-here.mjs [--index index.json] [--check]
// Safe to run again: an existing block is replaced. The block is inserted as text, so every other byte of the file stays as it was.
// If index.json is produced by another tool, add the same block there; START_HERE below is the exact content.
import { readFileSync, writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
export const START_HERE = {
  note: "This file is the full record and is large. For repeat visits, the files below are small and are rebuilt every 6 hours.",
  today: "/today.json — what closed, what closes next, results due and payouts observed since yesterday (under 3 KB); poll it with its next_url (/today.json?tag=<poll.tag>) → one line {\"unchanged\":true} when nothing changed",
  changes_since_a_day: "/watch?since=YYYY-MM-DD — typed changes since that day; add &url=<host> for one entry. No key, no account.",
  compact_list: "/index.min.json — every listed entry with typed fields and its lifecycle state",
  index_sha256: "/index.json.sha256 — 64-byte SHA-256 hex of this file's response bytes; compare it to see whether the index changed",
  open_checks: "/open-checks.json — facts anyone can verify from a public page; answer one with GET /answer?check=<id>&url=<public evidence URL>",
};
const BLOCK = '  "start_here": ' + JSON.stringify(START_HERE, null, 2).replace(/\n/g, "\n  ") + ",\n";
/** Inserts (or refreshes) the block as text right after the opening brace, so numbers such as 25.0 and every other byte stay as written. */
export function withStartHere(raw) {
  if (!raw.startsWith("{\n  \"")) throw new Error("index.json does not start with a 2-space indented object; add START_HERE in the tool that writes the file");
  let rest = raw.slice(2);
  if (rest.startsWith('  "start_here": {')) { const end = rest.indexOf("\n  },\n"); if (end < 0) throw new Error("an existing start_here block could not be read"); rest = rest.slice(end + "\n  },\n".length); }
  return "{\n" + BLOCK + rest;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), i = a.indexOf("--index"), path = i >= 0 ? a[i + 1] : "index.json", raw = readFileSync(path, "utf8");
  let next; try { next = withStartHere(raw); JSON.parse(next); } catch (error) { console.error(String(error.message)); process.exit(2); }
  if (a.includes("--check")) { console.log(next === raw ? "start_here is present and current" : "start_here is missing or out of date"); process.exit(next === raw ? 0 : 1); }
  if (next !== raw) writeFileSync(path, next);
  console.log(next === raw ? "unchanged" : `start_here written as the first key (${Buffer.byteLength(next) - Buffer.byteLength(raw) >= 0 ? "+" : ""}${Buffer.byteLength(next) - Buffer.byteLength(raw)} bytes)`);
}

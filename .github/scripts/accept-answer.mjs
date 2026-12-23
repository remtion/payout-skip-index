#!/usr/bin/env node
// accept-answer.mjs — records the review of one answer in answers.json (the list GET /answer?ticket=…, /watch and the open checks read).
//   node .github/scripts/accept-answer.mjs <ticket id> <check id> [--decline] [--on YYYY-MM-DD] [--file answers.json]
//   node .github/scripts/accept-answer.mjs issue_<number> <entry id>:correction        an accepted correction from the issue form (au-104)
// Only the ticket id, the check id, the outcome and the day are written: no address, no text, nothing about who answered.
// Commit the file afterwards; the update-feeds workflow turns an accepted answer into a check_answered event.
import { existsSync, readFileSync, writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
export const ANSWERS_SCHEMA = "au-payout-answers/1";
const kstToday = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
export function record(doc, { ticket, check, status = "accepted", on = kstToday() }) {
  const correction = /^issue_\d{1,6}$/.test(ticket ?? "");
  if (!correction && !/^ans_[0-9a-f]{6,32}$/.test(ticket ?? "")) throw new Error("the ticket id looks like ans_ followed by hex digits, or issue_<number> for a correction");
  if (!/^[a-z0-9][a-z0-9._-]{0,79}:[a-z_]{1,40}$/.test(check ?? "")) throw new Error("the check id looks like <entry id>:<kind>, as in open-checks.json");
  if (correction !== /:correction$/.test(check)) throw new Error("a correction is recorded as issue_<number> with <entry id>:correction; an answer as ans_… with the check id");
  if (status !== "accepted" && status !== "declined") throw new Error("status is accepted or declined");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(`${on}T00:00:00Z`))) throw new Error("the day is written YYYY-MM-DD");
  const base = doc && Array.isArray(doc.answers) ? doc : { schema: ANSWERS_SCHEMA, note: "Reviewed answers to open checks: ticket id, check id, outcome and day only.", answers: [] };
  const rest = base.answers.filter((a) => a.ticket !== ticket);          // a ticket has one outcome; recording it again replaces it
  return { ...base, schema: ANSWERS_SCHEMA, answers: [...rest, { ticket, check, status, on }].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : a.ticket < b.ticket ? -1 : 1)) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), opt = (name) => { const i = a.indexOf(name); return i >= 0 ? a[i + 1] : undefined; }, file = opt("--file") ?? "answers.json";
  const [ticket, check] = a.filter((v, i) => !v.startsWith("--") && !["--on", "--file"].includes(a[i - 1]));
  try {
    const next = record(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null, { ticket, check, status: a.includes("--decline") ? "declined" : "accepted", on: opt("--on") });
    writeFileSync(file, JSON.stringify(next, null, 2) + "\n"); console.log(`${file}: ${ticket} ${a.includes("--decline") ? "declined" : "accepted"} for ${check} (${next.answers.length} recorded)`);
  } catch (error) { console.error(String(error.message)); console.error("usage: node .github/scripts/accept-answer.mjs <ticket id> <check id> [--decline] [--on YYYY-MM-DD]"); process.exit(2); }
}

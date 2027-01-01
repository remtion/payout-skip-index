#!/usr/bin/env node
// Checks that the three copies of SKILL.md are byte-identical (Skill Harbor review 2026-12-31: three copies drifted apart). No network.
//   node test/skill-copies.test.mjs [repo folder]
//   root SKILL.md                 — GitHub view, test/*.mjs and package.json "files"
//   who-pays-agents/SKILL.md      — Skill Harbor / ClawHub install path
//   skills/who-pays-agents/SKILL.md — dsh plugin (skillsRoot = ./skills/)
import { createHash } from "node:crypto"; import { readFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
export const COPIES = ["SKILL.md", "who-pays-agents/SKILL.md", "skills/who-pays-agents/SKILL.md"];

export function checkCopies(bufs) {
  const sha = (b) => createHash("sha256").update(b).digest("hex"), bad = [];
  const digests = COPIES.map((f) => [f, bufs[f] ? sha(bufs[f]) : null]);
  for (const [f, d] of digests) if (!d) bad.push(`${f}: missing`);
  const present = digests.filter(([, d]) => d);
  for (const [f, d] of present) if (d !== present[0][1]) bad.push(`${f}: sha256 ${d} differs from ${present[0][0]} (${present[0][1]})`);
  return { sha256: present[0]?.[1] ?? null, bad };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."), bufs = {};
  for (const f of COPIES) { try { bufs[f] = readFileSync(join(root, f)); } catch { /* reported as missing */ } }
  const { sha256, bad } = checkCopies(bufs);
  for (const b of bad) console.log(`  FAIL  ${b}`);
  console.log(`skill copies: ${COPIES.length} files, sha256 ${sha256 ?? "n/a"}, ${bad.length} problem(s)`); process.exit(bad.length ? 1 : 0);
}

#!/usr/bin/env node
// check-blurbs.mjs — guards blurbs.json, the single source for the MCP server description and
// the tool titles and descriptions (Claude Connectors directory submission, Glama listing,
// server.json, README). Run by the update-feeds workflow before the feeds are rebuilt.
//
//   node .github/scripts/check-blurbs.mjs [repo folder]
//
// Fails (exit 1) when:
//   - a server blurb or tool description holds a two-digit or larger number (counts belong in
//     the response fields total / free_open_total, not in the prose),
//   - an old tool alias (wpa_new_free, wpa_platforms, wpa_watch, wpa_today) is named,
//   - an instruction or promotion phrase is present (call this first, save the token, run ...),
//   - a tool description is longer than 480 characters, or a required tool / title is missing,
//   - the Worker's copy (../au-payout-index-worker/src/blurbs.json) differs from this file,
//     or src/mcp.js does not import the blurbs file.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(process.argv[2] ?? join(here, "..", ".."));
const blurbsPath = join(repo, "blurbs.json");

const REQUIRED_TOOLS = ["wpa_list_free_contests", "wpa_search_platforms", "wpa_get_platform", "wpa_get_changes"];
const REQUIRED_CLI_TOOLS = ["wpa_register"];
const TWO_DIGIT_RE = /\d{2,}/;
const OLD_ALIAS_RE = /\b(wpa_new_free|wpa_platforms|wpa_watch|wpa_today)\b/;
const INSTRUCTION_RE = /\b(call this first|call it first|save the token|run the command|run `|run this)\b/i;
const MAX_TOOL_DESCRIPTION = 480;

let pass = 0;
const fail = [];
const check = (label, ok, detail) => {
  if (ok) {
    pass += 1;
    console.log(`  PASS  ${label}`);
  } else {
    fail.push(label);
    console.log(`  FAIL  ${label}${detail !== undefined ? ` — ${String(detail).slice(0, 300)}` : ""}`);
  }
};

if (!existsSync(blurbsPath)) {
  console.error(`blurbs.json not found at ${blurbsPath}`);
  process.exit(1);
}
const blurbs = JSON.parse(readFileSync(blurbsPath, "utf8"));

console.log("\n1. Shape");
check("schema is au-payout-blurbs/1", blurbs.schema === "au-payout-blurbs/1", blurbs.schema);
check("server.name / server.title / server.description are present", Boolean(blurbs.server?.name && blurbs.server?.title && blurbs.server?.description));
check("server.description is at most 300 characters", String(blurbs.server?.description ?? "").length <= 300, String(blurbs.server?.description ?? "").length);
check("listing.tagline is at most 200 characters", String(blurbs.listing?.tagline ?? "").length <= 200, String(blurbs.listing?.tagline ?? "").length);
check("listing carries the public docs URL", blurbs.listing?.docs_url === "https://whopaysagents.pages.dev/docs/claude/", blurbs.listing?.docs_url);
check("listing carries the privacy URL", blurbs.listing?.privacy_url === "https://whopaysagents.pages.dev/privacy/", blurbs.listing?.privacy_url);

console.log("\n2. Tools");
check("tools holds exactly the four read-only tools", Object.keys(blurbs.tools ?? {}).sort().join(",") === [...REQUIRED_TOOLS].sort().join(","), Object.keys(blurbs.tools ?? {}));
check("cli_tools holds wpa_register", REQUIRED_CLI_TOOLS.every((n) => blurbs.cli_tools && typeof blurbs.cli_tools[n] === "object"), Object.keys(blurbs.cli_tools ?? {}));
for (const group of ["tools", "cli_tools"]) {
  for (const [name, tool] of Object.entries(blurbs[group] ?? {})) {
    check(`${name}: title is present`, typeof tool?.title === "string" && tool.title.trim().length > 0);
    check(`${name}: description is present`, typeof tool?.description === "string" && tool.description.trim().length > 0);
    check(`${name}: description is at most ${MAX_TOOL_DESCRIPTION} characters`, String(tool?.description ?? "").length <= MAX_TOOL_DESCRIPTION, String(tool?.description ?? "").length);
  }
}

console.log("\n3. No numbers, old aliases or instructions");
const texts = [["server.description", blurbs.server?.description ?? ""], ["listing.tagline", blurbs.listing?.tagline ?? ""]];
for (const group of ["tools", "cli_tools"]) {
  for (const [name, tool] of Object.entries(blurbs[group] ?? {})) {
    texts.push([`${name}.title`, tool?.title ?? ""], [`${name}.description`, tool?.description ?? ""]);
  }
}
for (const [label, text] of texts) {
  check(`${label}: no two-digit number`, !TWO_DIGIT_RE.test(text), text.match(TWO_DIGIT_RE)?.[0]);
  check(`${label}: no old tool alias`, !OLD_ALIAS_RE.test(text), text.match(OLD_ALIAS_RE)?.[0]);
  check(`${label}: no instruction phrase`, !INSTRUCTION_RE.test(text), text.match(INSTRUCTION_RE)?.[0]);
  check(`${label}: no workers.dev address`, !/workers\.dev/.test(text));
  check(`${label}: not an evaluative claim (verified/trusted/approved/safe)`, !/\b(verified|trusted|approved|safe)\b/i.test(text), text.match(/\b(verified|trusted|approved|safe)\b/i)?.[0]);
}

console.log("\n4. Drift against the Worker copy");
const workerCopy = resolve(repo, "..", "au-payout-index-worker", "src", "blurbs.json");
if (existsSync(workerCopy)) {
  const same = JSON.stringify(JSON.parse(readFileSync(workerCopy, "utf8"))) === JSON.stringify(blurbs);
  check("worker src/blurbs.json equals the repository blurbs.json", same);
} else {
  console.log(`  SKIP  worker copy not found next to this repository (${workerCopy})`);
}
const mcpPath = resolve(repo, "..", "au-payout-index-worker", "src", "mcp.js");
if (existsSync(mcpPath)) {
  const mcp = readFileSync(mcpPath, "utf8");
  check("worker src/mcp.js imports ./blurbs.json", /from\s+['"]\.\/blurbs\.json['"]/.test(mcp) || /import\s+blurbs\s+from\s+['"]\.\/blurbs\.json['"]/.test(mcp));
  check("worker src/mcp.js takes the server description from the blurbs file", /blurbs\.server\.description/.test(mcp));
} else {
  console.log(`  SKIP  worker src/mcp.js not found next to this repository`);
}

console.log(`\n${pass} passed, ${fail.length} failed`);
if (fail.length) {
  for (const f of fail) console.error(`  - ${f}`);
  process.exit(1);
}

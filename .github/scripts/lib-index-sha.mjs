// lib-index-sha.mjs — 2026-12-27 12차: the SHA-256 of the bytes served at GET /index.json.
//
// The Worker answers /index.json with JSON.stringify(decorateIndex(INDEX)) (worker src/points.js):
// counts_split at the top level plus per-entry reward_class and region_limits. This file mirrors
// that decoration so feeds/today.json can carry `index_sha256`, the same digest as
// /index.json.sha256 and the repository's index.json.sha256 (worker tools/index_sha256.mjs).
// Keep in sync with work/au-payout-index-worker/src/points.js (decorateIndex).
import { createHash } from "node:crypto";

const TESTNET = /\btestnet\b|\(test\s/i;
const POINTS = /\bpoints?\b|\bxp\b/i;
const NON_CASH = /\bvouchers?\b|non-cash/i;
const CASH = /\b(usdc|usdt|usd|krw|sbtc|btc|sats?|sol|eth|bnb|skl|fox|xlm)\b/i;
const REGION_OVERRIDES = {
  // "some-id": { scope: "denylist", restricted: ["US", "KR"], basis: "terms", source_url: "https://...", checked_at: "2026-12-24" },
  "sentry-agent-tracing": {"scope": "list", "restricted": ["Afghanistan", "Belarus", "Brazil", "Central African Republic", "Cuba", "Equatorial Guinea", "Iran", "Iraq", "Kosovo", "Libya", "Myanmar", "North Korea", "Russia", "South Sudan", "Sudan", "Syria", "Tanzania", "Venezuela", "Yemen"], "korea_allowed": true, "basis": "Major League Hacking PBC Inc General Contest Official Rules §ELIGIBILITY (linked from the contest rules page)", "checked_at": "2026-12-27"},
  "speed-demon-2": {"scope": "none stated", "restricted": [], "korea_allowed": true, "basis": "https://speeddemon.dev/2027/online-hackathon/ 'Anyone aged 18 or over can enter ... fully online'; payment via Wise/Payoneer/bank wire USD; no country exclusion found", "checked_at": "2026-12-27"},
  "callin-voice-agent": {"scope": "none stated", "restricted": [], "korea_allowed": true, "basis": "Rules: 'Participation is free and open to anyone aged 18 or over'; registration form country list includes South Korea (KR); no exclusion found", "checked_at": "2026-12-27"},
};

const gatesOf = (e) => (Array.isArray(e?.gates) ? e.gates : []);

export function rewardClass(e) {
  const rail = String(e?.payout?.rail ?? "");
  if (TESTNET.test(rail)) return "testnet";
  if (POINTS.test(rail)) return "points";
  if (NON_CASH.test(rail)) return "voucher";
  if (CASH.test(rail)) return "cash";
  if (e?.category === "web3_points") return "points";
  if (gatesOf(e).includes("non_cash")) return "voucher";
  return "unclear";
}

export function isPointsTrack(e) {
  const c = rewardClass(e);
  return c === "points" || c === "testnet" || (c === "voucher" && e?.category === "web3_points");
}

export function regionLimits(e) {
  const fixed = REGION_OVERRIDES[e.id];
  if (fixed) return { ...fixed };
  const gates = gatesOf(e);
  const checked_at = e.checked_at ?? null;
  if (gates.includes("geo_restricted")) {
    return { scope: "restricted_unspecified", restricted: [], basis: "team_check", checked_at };
  }
  if (gates.includes("region_kr_unverified")) {
    return { scope: "unknown", restricted: [], unverified: ["KR"], basis: "team_check", checked_at };
  }
  return { scope: "unknown", restricted: [], basis: "none", checked_at: null };
}

export function countsSplit(entries) {
  const by = { cash: 0, points: 0, testnet: 0, voucher: 0, unclear: 0 };
  let points = 0;
  let observed = 0;
  for (const e of entries) {
    by[rewardClass(e)] += 1;
    if (isPointsTrack(e)) points += 1;
    if (e.payout_observed && e.payout_observed !== "none") observed += 1;
  }
  return {
    total: entries.length,
    cash_or_contest: entries.length - points,
    points_or_testnet: points,
    payout_observed: observed,
    by_reward_class: by,
  };
}

export function decorateIndex(index) {
  const { entries = [], ...head } = index;
  return {
    ...head,
    counts_split: countsSplit(entries),
    entries: entries.map((e) => ({
      ...e,
      reward_class: rewardClass(e),
      region_limits: regionLimits(e),
    })),
  };
}

/** Lower-case hex SHA-256 of the exact bytes the Worker serves at GET /index.json. */
export function indexSha256(index) {
  return createHash("sha256").update(JSON.stringify(decorateIndex(index)), "utf8").digest("hex");
}

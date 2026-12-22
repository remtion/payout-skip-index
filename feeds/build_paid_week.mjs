#!/usr/bin/env node
/**
 * AU Payout & Skip Index — "Paid This Week" feed builder (1회차)
 *
 * Reads only public, login-free payout ledgers/proofs for three projects:
 *   - LogicPot     : official public payout ledger API (https://logicpot.com/api/payouts)
 *   - Brass Perch  : official public payout proof API (https://brassperch.com/api/proof)
 *   - make.fun     : public activity payouts API (https://make.fun/api/activity/payouts)
 *                    plus the public /payouts page (https://make.fun/payouts)
 *
 * Outputs (in this directory by default):
 *   - paid-week.json
 *   - paid-week-oneline.txt
 *
 * Rules:
 *   - Base mainnet and testnet flows are aggregated separately (never mixed).
 *   - Aggregates only: no winner handles, wallet addresses, transaction hashes,
 *     referral codes, personal data or evaluative wording are written out.
 *   - Window is a rolling 7 x 24h window ending at as_of (UTC). Override with
 *     `--as-of <ISO date/time>` for a reproducible snapshot.
 *
 * Usage:
 *   node feeds/build_paid_week.mjs [--as-of 2026-12-22T22:30:00+09:00] [--out <dir>]
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(HERE, '..', 'index.json');

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 7;
const UA = 'au-payout-index-feeds/1 (public payout ledger reader)';

function parseArgs(argv) {
  const out = { asOf: new Date(), outDir: HERE, index: INDEX_PATH };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--as-of' && argv[i + 1]) out.asOf = new Date(argv[++i]);
    else if (a === '--out' && argv[i + 1]) out.outDir = path.resolve(argv[++i]);
    else if (a === '--index' && argv[i + 1]) out.index = path.resolve(argv[++i]);
  }
  if (Number.isNaN(out.asOf.getTime())) throw new Error('Invalid --as-of value');
  return out;
}

/* ---------- money helpers (micro-USDC integer arithmetic) ---------- */

function toMicro(value) {
  let s = String(value).trim();
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new Error(`Unparseable amount: ${s}`);
  const sign = m[1] ? -1n : 1n;
  const whole = BigInt(m[2]);
  const frac = (m[3] || '').padEnd(6, '0').slice(0, 6);
  return sign * (whole * 1000000n + BigInt(frac));
}

function microToUsd(micro) {
  return Number(micro) / 1e6;
}

function fmtUsd(n) {
  return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtInt(n) {
  return Number(n).toLocaleString('en-US');
}

/* ---------- network helpers ---------- */

async function fetchText(url, timeoutMs = 25000) {
  const res = await fetch(url, {
    headers: { accept: '*/*', 'user-agent': UA },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  return { url, http_status: res.status, ok: res.ok, fetched_at: new Date().toISOString(), text };
}

async function fetchJson(url, timeoutMs = 25000) {
  const r = await fetchText(url, timeoutMs);
  let json = null;
  try {
    json = JSON.parse(r.text);
  } catch {
    json = null;
  }
  return { ...r, json };
}

function isoNoMs(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function ledgerUrlFromIndex(index, entryId, kindHints, fallback) {
  const e = (index.entries || []).find((x) => x.id === entryId);
  if (!e) return { url: fallback, from_index: false };
  const ev = (e.evidence || []).find((x) => kindHints.includes(x.kind) && typeof x.ref === 'string');
  return ev ? { url: ev.ref, from_index: true } : { url: fallback, from_index: false };
}

/* ---------- LogicPot ---------- */

function aggregateLogicPot(json, from, to) {
  if (!Array.isArray(json)) throw new Error('LogicPot /api/payouts did not return a JSON array');
  const NET_MAINNET = 'eip155:8453'; // Base mainnet
  const NET_TESTNET = 'eip155:84532'; // Base Sepolia testnet

  const acc = {
    mainnet: { paid_count: 0, paid_micro: 0n, last_paid_at: null },
    testnet: { paid_count: 0, paid_micro: 0n, last_paid_at: null },
    window: {
      mainnet: { paid_count: 0, paid_micro: 0n, last_paid_at: null },
      testnet: { paid_count: 0, paid_micro: 0n, last_paid_at: null },
    },
    pending: { count: 0, micro: 0n, mainnet_count: 0, testnet_count: 0, networks: new Set() },
    rows: 0,
    paid_rows: 0,
    unclassified_paid_rows: 0,
    inconsistent_testnet_flag: 0,
    bad_timestamp_rows: 0,
  };

  for (const row of json) {
    acc.rows += 1;
    const status = String(row.status || '').toLowerCase();
    const amt = toMicro(row.amount_usdc);
    const isTestnetFlag = row.testnet === true;

    if (status === 'pending') {
      acc.pending.count += 1;
      acc.pending.micro += amt;
      if (row.network === NET_TESTNET || isTestnetFlag) acc.pending.testnet_count += 1;
      else acc.pending.mainnet_count += 1;
      if (row.network) acc.pending.networks.add(String(row.network));
      continue;
    }
    if (status !== 'paid') continue;
    acc.paid_rows += 1;

    let bucket = null;
    if (row.network === NET_MAINNET && isTestnetFlag === false) bucket = 'mainnet';
    else if (row.network === NET_TESTNET && isTestnetFlag === true) bucket = 'testnet';
    if (!bucket) {
      acc.unclassified_paid_rows += 1;
      continue;
    }
    if ((row.network === NET_TESTNET) !== isTestnetFlag) acc.inconsistent_testnet_flag += 1;

    const t = Date.parse(row.paid_at);
    if (!Number.isFinite(t)) {
      acc.bad_timestamp_rows += 1;
      continue;
    }
    const a = acc[bucket];
    a.paid_count += 1;
    a.paid_micro += amt;
    if (a.last_paid_at === null || t > Date.parse(a.last_paid_at)) a.last_paid_at = row.paid_at;

    if (t >= from.getTime() && t <= to.getTime()) {
      const w = acc.window[bucket];
      w.paid_count += 1;
      w.paid_micro += amt;
      if (w.last_paid_at === null || t > Date.parse(w.last_paid_at)) w.last_paid_at = row.paid_at;
    }
  }

  return {
    rows: {
      total: acc.rows,
      paid: acc.paid_rows,
      pending: acc.pending.count,
      unclassified_paid: acc.unclassified_paid_rows,
      inconsistent_testnet_flag: acc.inconsistent_testnet_flag,
      bad_timestamp: acc.bad_timestamp_rows,
    },
    mainnet: {
      network: 'Base mainnet (eip155:8453)',
      last_7_days: {
        paid_count: acc.window.mainnet.paid_count,
        paid_total: microToUsd(acc.window.mainnet.paid_micro),
        last_paid_at: acc.window.mainnet.last_paid_at,
      },
      all_time: { paid_count: acc.mainnet.paid_count, paid_total: microToUsd(acc.mainnet.paid_micro) },
      last_paid_at: acc.mainnet.last_paid_at,
    },
    testnet: {
      network: 'Base Sepolia testnet (eip155:84532)',
      last_7_days: {
        paid_count: acc.window.testnet.paid_count,
        paid_total: microToUsd(acc.window.testnet.paid_micro),
        last_paid_at: acc.window.testnet.last_paid_at,
      },
      all_time: { paid_count: acc.testnet.paid_count, paid_total: microToUsd(acc.testnet.paid_micro) },
      last_paid_at: acc.testnet.last_paid_at,
    },
    pending: {
      count: acc.pending.count,
      total: microToUsd(acc.pending.micro),
      mainnet_count: acc.pending.mainnet_count,
      testnet_count: acc.pending.testnet_count,
    },
  };
}

/* ---------- Brass Perch ---------- */

function aggregateBrassPerch(json, from, to) {
  const p = json && json.payouts;
  if (!p || typeof p !== 'object') throw new Error('Brass Perch /api/proof has no "payouts" object');
  const confirmedCount = Number(p.confirmedCount ?? 0);
  const confirmedTotalMicro = BigInt(p.confirmedTotalMicro ?? 0);
  const pendingCount = Number(p.pendingCount ?? 0);
  const excludedCount = Number(p.excludedCount ?? 0);
  const recent = Array.isArray(p.recent) ? p.recent : [];

  let recentMicro = 0n;
  let inWindowCount = 0;
  let inWindowMicro = 0n;
  let inWindowLastAt = null;
  let lastAt = null;
  let badRows = 0;

  for (const r of recent) {
    const micro = BigInt(r.amountMicro ?? 0);
    recentMicro += micro;
    const t = Number(r.confirmedAt);
    if (!Number.isFinite(t)) {
      badRows += 1;
      continue;
    }
    const iso = new Date(t).toISOString();
    if (lastAt === null || t > Date.parse(lastAt)) lastAt = iso;
    if (t >= from.getTime() && t <= to.getTime()) {
      inWindowCount += 1;
      inWindowMicro += micro;
      if (inWindowLastAt === null || t > Date.parse(inWindowLastAt)) inWindowLastAt = iso;
    }
  }

  const recentComplete = recent.length === confirmedCount && badRows === 0;
  const sumMatches = recentMicro === confirmedTotalMicro;

  return {
    ledger_totals: {
      confirmed_count: confirmedCount,
      confirmed_total: microToUsd(confirmedTotalMicro),
      pending_count: pendingCount,
      excluded_count: excludedCount,
      recent_rows_listed: recent.length,
      recent_list_complete_for_confirmed: recentComplete,
      recent_sum_matches_confirmed_total: sumMatches,
    },
    mainnet: {
      network: 'Base mainnet (eip155:8453)',
      token: json?.network?.tokenSymbol ?? 'USDC',
      last_7_days: recentComplete
        ? { paid_count: inWindowCount, paid_total: microToUsd(inWindowMicro), last_paid_at: inWindowLastAt }
        : { paid_count: null, paid_total: null, last_paid_at: null },
      all_time: { paid_count: confirmedCount, paid_total: microToUsd(confirmedTotalMicro) },
      last_paid_at: lastAt,
    },
    testnet: null,
    pending: {
      count: pendingCount,
      total: pendingCount === 0 ? 0 : null,
    },
  };
}

/* ---------- make.fun ---------- */

function aggregateMakeFun(apiJson, pageText, from, to) {
  if (!apiJson || !Array.isArray(apiJson.series)) throw new Error('make.fun /api/activity/payouts has no "series" array');
  const series = apiJson.series
    .map((p) => ({ t: Date.parse(p.at), at: p.at, totalMicro: toMicro(p.total_usd) }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);

  if (series.length === 0) throw new Error('make.fun series is empty');

  let monotonic = true;
  for (let i = 1; i < series.length; i++) {
    if (series[i].t < series[i - 1].t || series[i].totalMicro < series[i - 1].totalMicro) {
      monotonic = false;
      break;
    }
  }

  const last = series[series.length - 1];
  let beforeIdx = -1;
  let inWindowCount = 0;
  for (let i = 0; i < series.length; i++) {
    if (series[i].t < from.getTime()) beforeIdx = i;
    else if (series[i].t <= to.getTime()) inWindowCount += 1;
  }
  const beforeMicro = beforeIdx >= 0 ? series[beforeIdx].totalMicro : 0n;
  const inWindowMicro = last.totalMicro - beforeMicro;
  const inWindowLastAt = inWindowCount > 0 ? series.filter((p) => p.t >= from.getTime() && p.t <= to.getTime()).slice(-1)[0].at : null;

  const listed = Array.isArray(apiJson.payouts) ? apiJson.payouts : [];
  const apiPaidUsd = toMicro(apiJson.paid_usd);
  const paidUsdMatches = apiPaidUsd === last.totalMicro;

  // Public /payouts page is server-rendered for crawlers. Read only aggregate headline numbers.
  let pageStated = null;
  if (typeof pageText === 'string' && pageText.length > 0) {
    const text = pageText.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
    const m = /paid \$([\d,]+\.\d{2}) in USDC to ([\d,]+) accounts/.exec(text);
    const tr = /Transfers\s+([\d,]+)/.exec(text);
    const since = /since ([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(text);
    if (m || tr) {
      pageStated = {
        stated_paid_usd: m ? Number(m[1].replace(/,/g, '')) : null,
        stated_accounts: m ? Number(m[2].replace(/,/g, '')) : null,
        stated_transfers: tr ? Number(tr[1].replace(/,/g, '')) : null,
        stated_since: since ? since[1] : null,
      };
    }
  }

  return {
    api_meta: {
      window_days_reported_by_api: apiJson.window_days ?? null,
      series_points: series.length,
      count_basis: 'one series point per paid_at (cumulative total_usd)',
      series_first_at: series[0].at,
      series_last_at: last.at,
      series_monotonic: monotonic,
      series_last_total_matches_paid_usd: paidUsdMatches,
      recent_list_rows: listed.length,
      recent_list_oldest_at: listed.length ? listed[listed.length - 1].paid_at ?? null : null,
    },
    page_stated: pageStated,
    mainnet: {
      network: 'Solana mainnet (USDC)',
      last_7_days: { paid_count: inWindowCount, paid_total: microToUsd(inWindowMicro), last_paid_at: inWindowLastAt },
      all_time: { paid_count: series.length, paid_total: microToUsd(last.totalMicro) },
      last_paid_at: last.at,
    },
    testnet: null,
    pending: { count: null, total: null, note: 'Public API does not report pending payouts' },
  };
}

/* ---------- main ---------- */

async function main() {
  const args = parseArgs(process.argv);
  const asOf = args.asOf;
  const from = new Date(asOf.getTime() - WINDOW_DAYS * DAY_MS);
  const to = asOf;

  const index = JSON.parse(await readFile(args.index, 'utf8'));

  const lpSrc = ledgerUrlFromIndex(index, 'logicpot-com', ['official_payout_ledger', 'payout_page'], 'https://logicpot.com/api/payouts');
  const bpSrc = ledgerUrlFromIndex(index, 'brassperch-com', ['official_payout_proof', 'payout_proof', 'payout_page'], 'https://brassperch.com/api/proof');
  const mfPageSrc = ledgerUrlFromIndex(index, 'make-fun', ['payout_page'], 'https://make.fun/payouts');
  const MF_API = 'https://make.fun/api/activity/payouts';

  const [lpRes, bpRes, mfPageRes, mfApiRes] = await Promise.all([
    fetchJson(lpSrc.url),
    fetchJson(bpSrc.url),
    fetchText(mfPageSrc.url),
    fetchJson(MF_API),
  ]);

  const errors = [];

  let logicpot = null;
  if (lpRes.ok && lpRes.json) {
    logicpot = aggregateLogicPot(lpRes.json, from, to);
  } else {
    errors.push(`LogicPot ledger unreadable (HTTP ${lpRes.http_status})`);
    logicpot = { status: 'unreadable', http_status: lpRes.http_status };
  }

  let brassperch = null;
  if (bpRes.ok && bpRes.json) {
    brassperch = aggregateBrassPerch(bpRes.json, from, to);
  } else {
    errors.push(`Brass Perch proof unreadable (HTTP ${bpRes.http_status})`);
    brassperch = { status: 'unreadable', http_status: bpRes.http_status };
  }

  let makefun = null;
  if (mfApiRes.ok && mfApiRes.json) {
    makefun = aggregateMakeFun(mfApiRes.json, mfPageRes.ok ? mfPageRes.text : null, from, to);
    makefun.page_check = {
      url: mfPageSrc.url,
      http_status: mfPageRes.http_status,
      public_without_login: mfPageRes.ok,
    };
  } else {
    errors.push(`make.fun activity payouts API unreadable (HTTP ${mfApiRes.http_status})`);
    makefun = { status: 'unreadable', http_status: mfApiRes.http_status };
  }

  const indexById = new Map((index.entries || []).map((e) => [e.id, e]));
  const indexContext = (id) => {
    const e = indexById.get(id);
    return e ? { index_status: e.status, index_payout_observed: e.payout_observed } : {};
  };

  const projects = [
    {
      id: 'logicpot-com',
      name: 'LogicPot',
      url: 'https://logicpot.com/',
      category: 'agent_game',
      ...indexContext('logicpot-com'),
      ledger: { url: lpSrc.url, from_index: lpSrc.from_index, http_status: lpRes.http_status, fetched_at: lpRes.fetched_at },
      unit: 'USDC',
      ...logicpot,
    },
    {
      id: 'brassperch-com',
      name: 'Brass Perch Arena',
      url: 'https://brassperch.com/',
      category: 'agent_game',
      ...indexContext('brassperch-com'),
      ledger: { url: bpSrc.url, from_index: bpSrc.from_index, http_status: bpRes.http_status, fetched_at: bpRes.fetched_at },
      unit: 'USDC',
      ...brassperch,
    },
    {
      id: 'make-fun',
      name: 'make.fun',
      url: 'https://make.fun/',
      category: 'agent_game',
      ...indexContext('make-fun'),
      ledger: { url: MF_API, from_index: false, note: 'Public activity payouts API listed in make.fun/api/openapi.json (GET /api/activity/payouts)', http_status: mfApiRes.http_status, fetched_at: mfApiRes.fetched_at },
      unit: 'USDC',
      ...makefun,
    },
  ];

  const ok = (p) => p && p.mainnet && p.mainnet.last_7_days && p.mainnet.last_7_days.paid_count !== null;
  const ranking = projects
    .filter(ok)
    .map((p) => ({
      id: p.id,
      name: p.name,
      paid_count: p.mainnet.last_7_days.paid_count,
      paid_total: p.mainnet.last_7_days.paid_total,
      unit: p.unit,
    }))
    .sort((a, b) => b.paid_total - a.paid_total || b.paid_count - a.paid_count)
    .map((x, i) => ({ rank: i + 1, ...x }));

  const lp = projects.find((p) => p.id === 'logicpot-com');
  const bp = projects.find((p) => p.id === 'brassperch-com');
  const mf = projects.find((p) => p.id === 'make-fun');

  const sum7d = ranking.reduce((a, x) => a + x.paid_total, 0);
  const count7d = ranking.reduce((a, x) => a + x.paid_count, 0);

  const feed = {
    schema: 'au-paid-week/1',
    title: 'Paid This Week — public payout ledgers (7-day rolling window)',
    generated_at: new Date().toISOString(),
    as_of: isoNoMs(asOf),
    as_of_kst: new Date(asOf.getTime() + 9 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, '+09:00'),
    window: {
      days: WINDOW_DAYS,
      from: isoNoMs(from),
      to: isoNoMs(to),
      basis: 'rolling 7 x 24h, UTC',
    },
    index_snapshot: {
      source: 'index.json',
      generated_at: index.generated_at ?? null,
      entries: Array.isArray(index.entries) ? index.entries.length : null,
    },
    method: 'Counts and totals are aggregated directly from each official public payout ledger/proof API at as_of. Base mainnet and Base Sepolia testnet are kept separate. Brass Perch payout proof covers confirmed withdrawals only.',
    privacy: 'Aggregates only: no winner handles, wallet addresses, transaction hashes, referral codes or personal data are included.',
    disclaimer: 'Facts observed on public pages and APIs on the date shown. This is not an evaluation, endorsement or recommendation, and it promises no payment. Re-check every condition on the official page.',
    team_received: { observed: index?.payout_summary?.team ?? 0, note: 'From index.json payout_summary (team payouts observed)' },
    week_ranking: ranking,
    all_projects_mainnet_7d: { paid_count: count7d, paid_total: Math.round(sum7d * 1e6) / 1e6, unit: 'USDC' },
    projects,
    errors,
  };

  const lpMainnet7 = ok(lp) ? lp.mainnet.last_7_days.paid_count : null;
  const oneLine =
    `${isoNoMs(asOf).slice(0, 10)}(UTC) 기준 최근 7일 공개 지급 원장 실측 — ` +
    `make.fun ${fmtInt(mf.mainnet.last_7_days.paid_count)}건 ${fmtUsd(mf.mainnet.last_7_days.paid_total)} · ` +
    `Brass Perch ${fmtInt(bp.mainnet.last_7_days.paid_count)}건 ${fmtUsd(bp.mainnet.last_7_days.paid_total)} · ` +
    `LogicPot 메인넷 ${fmtInt(lpMainnet7)}건(누적 ${fmtInt(lp.mainnet.all_time.paid_count)}건 ${fmtUsd(lp.mainnet.all_time.paid_total)}, ` +
    `테스트넷 ${fmtInt(lp.testnet.all_time.paid_count)}건 ${fmtUsd(lp.testnet.all_time.paid_total)}, ` +
    `pending ${fmtInt(lp.pending.count)}건 ${fmtUsd(lp.pending.total)}). ` +
    `우리 팀 수령은 0건.`;

  feed.oneline = oneLine;

  await mkdir(args.outDir, { recursive: true });
  await writeFile(path.join(args.outDir, 'paid-week.json'), JSON.stringify(feed, null, 2) + '\n', 'utf8');
  await writeFile(path.join(args.outDir, 'paid-week-oneline.txt'), oneLine + '\n', 'utf8');

  console.log(JSON.stringify({ ok: errors.length === 0, errors, as_of: feed.as_of, window: feed.window, ranking, oneline: oneLine }, null, 2));
}

main().catch((err) => {
  console.error('build_paid_week failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});

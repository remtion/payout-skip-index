#!/usr/bin/env node
/**
 * AU Payout & Skip Index — "Closing in 72h / 7d · Just Opened" feed builder (1회차)
 *
 * Reads ../index.json (au-payout-index/2.3) and extracts ONLY dates that are
 * explicitly written in the index entries (note, skip_reason, payout.promised,
 * payout.expected_by_basis). No deadline is inferred.
 *
 *   closing_72h : explicit deadline > as_of and <= as_of + 72h
 *   closing_7d  : explicit deadline > as_of + 72h and <= as_of + 7d
 *   just_opened : explicit opening/start date within the last 7 days (<= as_of)
 *   opening_72h : explicit opening/start date > as_of and <= as_of + 72h (extra bucket)
 *   beyond_7d   : explicit deadline later than 7 days (extra bucket)
 *   claim_deadlines : payout.claim_by dates (owner-side claim windows, not closing dates)
 *
 * Where index.json gives a date without a timezone, the feed does not guess:
 * it reports the bounds (earliest if KST, latest if UTC) and marks timezone_stated:false.
 *
 * Outputs (in this directory by default):
 *   - closing.json
 *   - closing-oneline.txt
 *
 * Usage:
 *   node feeds/build_closing.mjs [--as-of 2026-12-22T22:30:00+09:00] [--index <path>] [--out <dir>]
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(HERE, '..', 'index.json');
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const KST_OFFSET_MS = 9 * HOUR_MS;

const ISO_RE = /(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})(?:[T ](?<H>\d{2}):(?<M>\d{2})(?::(?<S>\d{2}))?)?\s*(?<tz>Z|UTC|KST)?/g;
const SHORT_RE = /(?<![\d-])(?<m>\d{1,2})-(?<d>\d{1,2})(?![\d-])(?:\s+(?<H>\d{2}):(?<M>\d{2}))?(?:\s*(?<tz>Z|UTC|KST))?/g;
const CLOSE_RE = /\b(deadline|closes?|closing|ends?|closed)\b/i;
const OPEN_RE = /\b(opened|opens?|opening|starts?|started|begins?|begun|event period)\b/i;
const RANGE_RE = /(–|—|\bto\b)/i;
const RANGE_OPEN_RE = /(event period|round robin)/i;
const RANGE_CLOSE_RE = /(event period|round robin|period|\bruns?\b)/i;

// Short display names for the one-line text only (index names stay unchanged in JSON).
const SHORT_NAMES = {
  'manual-openpoker': 'Open Poker',
  'blockchainiq-co': 'Blockchain IQ x402 bounty',
  'brassperch-com': 'Brass Perch',
};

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

function isoTrim(ms) {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function kstIso(ms) {
  return new Date(ms + KST_OFFSET_MS).toISOString().replace(/\.\d{3}Z$/, '+09:00');
}

function kstHuman(ms) {
  const s = kstIso(ms); // YYYY-MM-DDTHH:MM:SS+09:00
  return `${s.slice(0, 10)} ${s.slice(11, 16)} KST`;
}

function kstMonthDayTime(ms) {
  const s = kstIso(ms);
  return `${s.slice(5, 10)} ${s.slice(11, 16)} KST`;
}

/* ---------- date extraction ---------- */

function lastMatch(re, text) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m, last = null;
  while ((m = g.exec(text))) last = m;
  return last;
}

function findDateMatches(token) {
  const out = [];
  ISO_RE.lastIndex = 0;
  let m;
  while ((m = ISO_RE.exec(token))) {
    out.push({ index: m.index, end: m.index + m[0].length, g: { ...m.groups } });
  }
  SHORT_RE.lastIndex = 0;
  while ((m = SHORT_RE.exec(token))) {
    const s = m.index;
    const e = m.index + m[0].length;
    if (out.some((x) => s >= x.index && e <= x.end)) continue;
    out.push({ index: s, end: e, g: { ...m.groups } });
  }
  out.sort((a, b) => a.index - b.index);
  return out;
}

function resolveShortYear(month, day, asOfMs) {
  const y = new Date(asOfMs).getUTCFullYear();
  const cand = Date.UTC(y, month - 1, day);
  return cand < asOfMs - 180 * DAY_MS ? y + 1 : y;
}

function resolveDate(g, token, asOfMs) {
  const month = Number(g.m);
  const day = Number(g.d);
  const yearInferred = !g.y;
  const year = g.y ? Number(g.y) : resolveShortYear(month, day, asOfMs);
  const hasTime = !!g.H;
  const H = g.H ? Number(g.H) : 0;
  const M = g.M ? Number(g.M) : 0;
  const S = g.S ? Number(g.S) : 0;

  let tz = g.tz || null;
  let tzInherited = false;
  if (!tz) {
    const tail = /(KST|UTC)\s*$/.exec(token.trim());
    if (tail) {
      tz = tail[1];
      tzInherited = true;
    }
  }

  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const precision = hasTime ? 'minute' : 'date';

  if (tz) {
    const off = tz === 'KST' ? 9 : 0;
    const at = Date.UTC(year, month - 1, day, H, M, S) - off * HOUR_MS;
    return { known: true, tz, tzInherited, yearInferred, hasTime, precision, dateKey, at, lo: at, hi: at };
  }

  if (hasTime) {
    const lo = Date.UTC(year, month - 1, day, H, M, 0) - 9 * HOUR_MS; // if KST
    const hi = Date.UTC(year, month - 1, day, H, M, 0); // if UTC
    return { known: false, tz: null, tzInherited: false, yearInferred, hasTime, precision, dateKey, at: null, lo, hi };
  }

  const lo = Date.UTC(year, month - 1, day, 0, 0, 0) - 9 * HOUR_MS; // start of day if KST
  const hi = Date.UTC(year, month - 1, day, 23, 59, 59); // end of day if UTC
  return { known: false, tz: null, tzInherited: false, yearInferred, hasTime, precision, dateKey, at: null, lo, hi };
}

function fieldList(entry) {
  const fields = [];
  if (typeof entry.note === 'string') fields.push(['note', entry.note]);
  if (typeof entry.skip_reason === 'string') fields.push(['skip_reason', entry.skip_reason]);
  const p = entry.payout || {};
  for (const f of ['promised', 'expected_by_basis']) {
    if (typeof p[f] === 'string') fields.push([`payout.${f}`, p[f]]);
  }
  return fields;
}

function extractDates(entry, asOfMs) {
  const deadlines = [];
  const openings = [];
  const fieldOrder = { note: 0, skip_reason: 1, 'payout.promised': 2, 'payout.expected_by_basis': 3 };

  for (const [field, text] of fieldList(entry)) {
    for (const tokenRaw of text.split(/[·;\n]/)) {
      const token = tokenRaw.trim();
      if (!token) continue;
      const matches = findDateMatches(token);
      let prevEnd = 0;
      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        let pre = token.slice(prevEnd, m.index);
        // If an unmatched "(" opens inside `pre`, only look at text after it
        // (e.g. "(ends 12-27 05:00 KST)" counts, "(team check 12-17)" does not).
        const lp = pre.lastIndexOf('(');
        const rp = pre.lastIndexOf(')');
        if (lp > rp) pre = pre.slice(lp + 1);
        // 2026-12-27 15차 QA: a keyword in an earlier sentence does not belong to this date
        // ("theme revealed at start. Team account joined 2026-12-26." is not an opening date).
        const sent = pre.lastIndexOf('. ');
        if (sent >= 0) pre = pre.slice(sent + 2);

        // 2026-12-27 15차 QA (closing.json regression): a date written right after an observation marker is the
        // day of the check, not a deadline — e.g. "… 2026 edition closed Nov 2, 2026 … Observed 2026-12-27 (team): …"
        // used to put a finished edition into closing_72h. Skip the date for both deadline and opening.
        const observedDay = /(?:observed|checked|team check|as of|published|updated)[\s:()]*$/i.test(pre);
        const closeKw = lastMatch(CLOSE_RE, pre);
        let openKw = lastMatch(OPEN_RE, pre);
        if (openKw) {
          const after = pre.slice(openKw.index + openKw[0].length);
          // "open to <date>", "open until <date>" is a deadline phrase, never an opening date;
          // and a close word nearer to the date (or an "expires"/"closed" right after "open") wins over "open".
          if (/^\s*(?:to|until|till|through)\b/i.test(after) || /\b(?:expires?|closes?|closing|ends?|deadline|closed)\b/i.test(after)
            || (closeKw && closeKw.index > openKw.index)) openKw = null;
        }
        const hasRange = RANGE_RE.test(token);
        const rangeDeadline = hasRange && matches.length >= 2 && i === matches.length - 1 && RANGE_CLOSE_RE.test(token);
        // Range start must follow the range keyword itself (so a preceding "published <date>" is not taken).
        const rangeOpen = hasRange && matches.length >= 2 && RANGE_OPEN_RE.test(pre);

        const res = resolveDate(m.g, token, asOfMs);
        const raw = token.slice(m.index, m.end).trim();
        const base = {
          field,
          raw,
          clause: token.length > 240 ? token.slice(0, 237) + '...' : token,
          ...res,
          _order: fieldOrder[field] ?? 9,
        };

        if (observedDay) {
          prevEnd = m.end;
          continue;
        }
        if (closeKw || rangeDeadline) {
          deadlines.push({ ...base, matched_keyword: closeKw ? closeKw[0] : 'range_end' });
        }
        if (openKw || rangeOpen) {
          openings.push({ ...base, matched_keyword: openKw ? openKw[0] : 'range_start' });
        }
        prevEnd = m.end;
      }
    }
  }

  return { deadlines, openings };
}

function dedupeCandidates(list) {
  const byKey = new Map();
  for (const c of list) {
    const key = c.known ? `k:${c.at}` : `u:${c.dateKey}:${c.hasTime ? c.raw : 'date'}`;
    const prev = byKey.get(key);
    const score = (x) => (x.known ? 4 : 0) + (x.hasTime ? 2 : 0) + (x.yearInferred ? 0 : 1) - x._order * 0.01;
    if (!prev || score(c) > score(prev)) byKey.set(key, c);
  }
  let out = [...byKey.values()];
  // If the same calendar date has a timezone-stated version, drop the timezone-less version.
  const knownDates = new Set(out.filter((c) => c.known).map((c) => c.dateKey));
  out = out.filter((c) => c.known || !knownDates.has(c.dateKey));
  // If the same calendar date has a timed version, drop the date-only version (e.g. "published 12-21" vs "12-21 19:00").
  const timedDates = new Set(out.filter((c) => c.hasTime).map((c) => c.dateKey));
  out = out.filter((c) => c.hasTime || !timedDates.has(c.dateKey));
  return out;
}

function bucketOf(c, asOfMs) {
  if (c.known) {
    const dh = (c.at - asOfMs) / HOUR_MS;
    if (dh <= 0) return { bucket: 'past', hours_left: Math.round(dh * 10) / 10 };
    if (dh <= 72) return { bucket: 'closing_72h', hours_left: Math.round(dh * 10) / 10 };
    if (dh <= 168) return { bucket: 'closing_7d', hours_left: Math.round(dh * 10) / 10 };
    return { bucket: 'beyond_7d', hours_left: Math.round(dh * 10) / 10 };
  }
  // Timezone not stated: use bounds.
  if (c.hi <= asOfMs) return { bucket: 'past' };
  const loH = (c.lo - asOfMs) / HOUR_MS;
  const hiH = (c.hi - asOfMs) / HOUR_MS;
  const range = [Math.round(loH * 10) / 10, Math.round(hiH * 10) / 10];
  if (c.hi <= asOfMs + 72 * HOUR_MS) return { bucket: 'closing_72h', hours_left_range: range, bound_note: 'both bounds within 72h' };
  if (c.lo <= asOfMs + 72 * HOUR_MS) return { bucket: 'closing_72h_or_7d', hours_left_range: range, bound_note: 'bounds straddle the 72h limit' };
  if (c.hi <= asOfMs + 168 * HOUR_MS) return { bucket: 'closing_7d', hours_left_range: range, bound_note: 'both bounds within 7 days' };
  if (c.lo <= asOfMs + 168 * HOUR_MS) return { bucket: 'closing_7d_or_beyond', hours_left_range: range, bound_note: 'bounds straddle the 7-day limit' };
  return { bucket: 'beyond_7d', hours_left_range: range, bound_note: 'both bounds beyond 7 days' };
}

function sortKey(c) {
  return c.known ? c.at : (c.lo + c.hi) / 2;
}

function itemBase(entry) {
  return {
    id: entry.id,
    name: entry.name,
    url: entry.url,
    category: entry.category,
    status: entry.status,
    gates: Array.isArray(entry.gates) ? entry.gates : [],
  };
}

function deadlinePayload(c, cls) {
  const out = {
    deadline_raw: c.raw,
    deadline_utc: c.known ? new Date(c.at).toISOString() : null,
    deadline_kst: c.known ? kstIso(c.at) : null,
    timezone_stated: c.known,
    precision: c.precision,
    year_inferred: c.yearInferred,
    stated_in: c.field,
    stated_clause: c.clause,
    matched_keyword: c.matched_keyword,
  };
  if (c.known) {
    out.hours_left = cls.hours_left;
  } else {
    out.earliest_utc_if_kst = new Date(c.lo).toISOString();
    out.latest_utc_if_utc = new Date(c.hi).toISOString();
    out.hours_left_range = cls.hours_left_range;
    out.bound_note = cls.bound_note;
    out.note = c.hasTime
      ? 'Timezone not stated in index.json; bounds assume KST (earliest) to UTC (latest).'
      : 'Date only and timezone not stated in index.json; bounds span the whole day from KST start to UTC end.';
  }
  return out;
}

function openingPayload(c, side) {
  const out = {
    opened_raw: c.raw,
    opened_utc: c.known ? new Date(c.at).toISOString() : null,
    opened_kst: c.known ? kstIso(c.at) : null,
    timezone_stated: c.known,
    precision: c.precision,
    year_inferred: c.yearInferred,
    stated_in: c.field,
    stated_clause: c.clause,
    matched_keyword: c.matched_keyword,
  };
  if (c.known) {
    out.hours_since_open = Math.round(((side.asOfMs - c.at) / HOUR_MS) * 10) / 10;
  } else {
    out.earliest_utc_if_kst = new Date(c.lo).toISOString();
    out.latest_utc_if_utc = new Date(c.hi).toISOString();
    out.hours_range = [Math.round(((c.lo - side.asOfMs) / HOUR_MS) * 10) / 10, Math.round(((c.hi - side.asOfMs) / HOUR_MS) * 10) / 10];
  }
  return out;
}

function main() {
  return (async () => {
    const args = parseArgs(process.argv);
    const asOf = args.asOf;
    const asOfMs = asOf.getTime();

    const index = JSON.parse(await readFile(args.index, 'utf8'));
    const entries = Array.isArray(index.entries) ? index.entries : [];

    const buckets = {
      closing_72h: [],
      closing_7d: [],
      just_opened: [],
      opening_72h: [],
      beyond_7d: [],
      claim_deadlines: [],
    };
    const unresolved = [];
    let withDeadline = 0;

    for (const entry of entries) {
      const { deadlines, openings } = extractDates(entry, asOfMs);

      const allDeadlines = dedupeCandidates(deadlines).sort((a, b) => sortKey(a) - sortKey(b));
      const upcoming = allDeadlines.filter((c) => c.hi > asOfMs);
      if (upcoming.length > 0) {
        withDeadline += 1;
        const primary = upcoming[0];
        const cls = bucketOf(primary, asOfMs);
        const payload = { ...itemBase(entry), ...deadlinePayload(primary, cls), bucket: cls.bucket, index_checked_at: entry.checked_at ?? null };
        const others = upcoming.slice(1).map((c) => {
          const cc = bucketOf(c, asOfMs);
          return deadlinePayload(c, cc);
        });
        if (others.length > 0) payload.other_stated_deadlines = others;
        if (!buckets[cls.bucket]) {
          unresolved.push({ id: entry.id, reason: `unexpected bucket ${cls.bucket}`, raw: primary.raw });
        } else {
          buckets[cls.bucket].push(payload);
        }
      }

      // Opening / start dates
      const allOpenings = dedupeCandidates(openings).sort((a, b) => sortKey(a) - sortKey(b));
      for (const o of allOpenings) {
        if (o.known) {
          if (o.at <= asOfMs && o.at >= asOfMs - 7 * DAY_MS) {
            buckets.just_opened.push({ ...itemBase(entry), ...openingPayload(o, { asOfMs }), bucket: 'just_opened', index_checked_at: entry.checked_at ?? null });
          } else if (o.at > asOfMs && o.at <= asOfMs + 72 * HOUR_MS) {
            buckets.opening_72h.push({ ...itemBase(entry), ...openingPayload(o, { asOfMs }), bucket: 'opening_72h', index_checked_at: entry.checked_at ?? null });
          }
        } else {
          if (o.hi <= asOfMs && o.lo >= asOfMs - 7 * DAY_MS) {
            buckets.just_opened.push({ ...itemBase(entry), ...openingPayload(o, { asOfMs }), bucket: 'just_opened', index_checked_at: entry.checked_at ?? null });
          } else if (o.lo > asOfMs && o.lo <= asOfMs + 72 * HOUR_MS) {
            buckets.opening_72h.push({ ...itemBase(entry), ...openingPayload(o, { asOfMs }), bucket: 'opening_72h', index_checked_at: entry.checked_at ?? null });
          }
        }
      }

      // Owner-side claim windows (payout.claim_by) are not closing dates.
      const claimBy = entry.payout && entry.payout.claim_by;
      if (typeof claimBy === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(claimBy)) {
        const t = Date.parse(claimBy + 'T00:00:00Z');
        if (Number.isFinite(t) && t > asOfMs) {
          buckets.claim_deadlines.push({
            ...itemBase(entry),
            claim_by: claimBy,
            days_until_date: Math.round(((t - asOfMs) / DAY_MS) * 10) / 10,
            claim_window: entry.payout.claim_deadline ?? null,
            claim_basis: entry.payout.claim_basis ?? null,
            claim_submitted_at: entry.payout.claim_submitted_at ?? null,
            note: 'Owner-side claim window from payout.claim_by — not an entry closing date.',
          });
        }
      }
    }

    // sort buckets by effective deadline / opening time
    const bySort = (a, b) => {
      const ka = a.deadline_utc ? Date.parse(a.deadline_utc) : (Date.parse(a.earliest_utc_if_kst) + Date.parse(a.latest_utc_if_utc)) / 2;
      const kb = b.deadline_utc ? Date.parse(b.deadline_utc) : (Date.parse(b.earliest_utc_if_kst) + Date.parse(b.latest_utc_if_utc)) / 2;
      return ka - kb;
    };
    for (const k of ['closing_72h', 'closing_7d', 'opening_72h', 'beyond_7d']) buckets[k].sort(bySort);
    buckets.just_opened.sort((a, b) => {
      const ka = a.opened_utc ? Date.parse(a.opened_utc) : (Date.parse(a.earliest_utc_if_kst) + Date.parse(a.latest_utc_if_utc)) / 2;
      const kb = b.opened_utc ? Date.parse(b.opened_utc) : (Date.parse(b.earliest_utc_if_kst) + Date.parse(b.latest_utc_if_utc)) / 2;
      return ka - kb;
    });
    buckets.claim_deadlines.sort((a, b) => a.claim_by.localeCompare(b.claim_by));

    /* ---------- one-line fact text ---------- */

    const label = (it) => {
      if (it.deadline_utc && it.timezone_stated) return kstMonthDayTime(Date.parse(it.deadline_utc));
      const md = (it.deadline_raw.match(/\d{1,2}-\d{1,2}/) || [it.deadline_raw])[0];
      if (it.precision === 'date' && /round robin/i.test(it.stated_clause)) return `${md} 라운드 로빈 종료`;
      if (it.precision === 'date') return `${md}, 시간대 미표기`;
      return `${md} ${it.deadline_raw.replace(/^\d{1,2}-\d{1,2}\s*/, '')}, 시간대 미표기`;
    };
    const nameOf = (it) => SHORT_NAMES[it.id] || it.name;

    const parts72 = buckets.closing_72h.map((it) => `${nameOf(it)}(${label(it)})`).join(', ');
    const parts7 = buckets.closing_7d.map((it) => `${nameOf(it)}(${label(it)})`).join(', ');
    const partsOpen = buckets.just_opened
      .map((it) => {
        const when = it.opened_utc && it.timezone_stated ? kstMonthDayTime(Date.parse(it.opened_utc)) + ' 개시' : `${it.opened_raw} 개시(시간대 미표기)`;
        return `${nameOf(it)}(${when})`;
      })
      .join(', ');

    const seg72 = buckets.closing_72h.length ? `72시간 내 마감 ${buckets.closing_72h.length}곳: ${parts72}` : '72시간 내 마감 0곳';
    const seg7 = buckets.closing_7d.length ? `7일 내 마감 ${buckets.closing_7d.length}곳: ${parts7}` : '7일 내 마감 0곳';
    const segOpen = buckets.just_opened.length ? `최근 신규 개설 ${buckets.just_opened.length}곳: ${partsOpen}` : '최근 신규 개설 0곳';
    const oneLine = `${kstHuman(asOfMs)} 기준 — ${seg72} · ${seg7} · ${segOpen}. 모두 index.json에 적힌 마감·개시일 그대로이며, 각 공식 페이지에서 재확인 필요.`;

    const feed = {
      schema: 'au-closing/1',
      title: 'Closing in 72h / 7d · Just Opened — from the AU Payout & Skip Index',
      generated_at: new Date().toISOString(),
      as_of: isoTrim(asOfMs),
      as_of_kst: kstIso(asOfMs),
      source: {
        file: 'index.json',
        schema: index.schema ?? null,
        generated_at: index.generated_at ?? null,
        entries: entries.length,
      },
      windows: {
        closing_72h: { after: isoTrim(asOfMs), until: isoTrim(asOfMs + 72 * HOUR_MS) },
        closing_7d: { after: isoTrim(asOfMs + 72 * HOUR_MS), until: isoTrim(asOfMs + 168 * HOUR_MS) },
        just_opened: { from: isoTrim(asOfMs - 7 * DAY_MS), until: isoTrim(asOfMs), basis: 'explicit opening/start date stated in index.json' },
      },
      bucket_rule: 'Disjoint buckets: closing_72h = (as_of, as_of+72h]; closing_7d = (as_of+72h, as_of+7d]. Everything closing within 7 days = closing_72h + closing_7d.',
      method:
        'Deadlines and opening dates are taken only from dates explicitly written in index.json (note, skip_reason, payout.promised, payout.expected_by_basis). No date is inferred. Short dates (MM-DD) take the year that places them nearest to as_of. Where a timezone is not stated, UTC bounds are given instead of a single instant.',
      disclaimer:
        'Facts extracted from index.json on the date shown. This is not an evaluation, endorsement or recommendation, and it promises no payment. Re-check every deadline and condition on the official page.',
      coverage: {
        entries_scanned: entries.length,
        entries_with_upcoming_deadline: withDeadline,
        entries_without_upcoming_deadline: entries.length - withDeadline,
      },
      counts: {
        closing_72h: buckets.closing_72h.length,
        closing_7d: buckets.closing_7d.length,
        closing_within_7d_all: buckets.closing_72h.length + buckets.closing_7d.length,
        just_opened: buckets.just_opened.length,
        opening_72h: buckets.opening_72h.length,
        beyond_7d: buckets.beyond_7d.length,
        claim_deadlines: buckets.claim_deadlines.length,
        unresolved: unresolved.length,
      },
      closing_72h: buckets.closing_72h,
      closing_7d: buckets.closing_7d,
      just_opened: buckets.just_opened,
      opening_72h: buckets.opening_72h,
      beyond_7d: buckets.beyond_7d,
      claim_deadlines: buckets.claim_deadlines,
      unresolved,
      oneline: oneLine,
    };

    await mkdir(args.outDir, { recursive: true });
    await writeFile(path.join(args.outDir, 'closing.json'), JSON.stringify(feed, null, 2) + '\n', 'utf8');
    await writeFile(path.join(args.outDir, 'closing-oneline.txt'), oneLine + '\n', 'utf8');

    console.log(JSON.stringify({ counts: feed.counts, as_of: feed.as_of_kst, oneline: oneLine }, null, 2));
  })();
}

main().catch((err) => {
  console.error('build_closing failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});

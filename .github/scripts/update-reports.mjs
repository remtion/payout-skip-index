#!/usr/bin/env node
// Rebuilds reports.json from the repository's issues.
//
// Output (read by the payout-skip-index Worker through GET /stats):
//   external_evidence        non-team issues submitted with the evidence form, not rejected
//   external_verifications   non-team issues carrying the "verified" / "verification" label
//                            (maintainer-confirmed third-party verification), or a [verification] title
//   corrections_open         open non-team correction / dispute issues
//   as_of                    UTC time of this run
//
// Team accounts (below) and GitHub bot accounts are excluded from every count.
// Only aggregate counts are written; no issue author, handle or body is stored.
import { writeFileSync } from 'node:fs';

const REPO = process.env.GITHUB_REPOSITORY || 'remtion/payout-skip-index';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

// Team accounts whose issues/comments are never counted as external.
const TEAM_ACCOUNTS = new Set(['remtion', 'forlig85']);

if (!TOKEN) {
  console.error('GH_TOKEN or GITHUB_TOKEN is required');
  process.exit(2);
}

const API_URL = `https://api.github.com/repos/${REPO}/issues?state=all&per_page=100`;

async function fetchIssues() {
  const out = [];
  for (let page = 1; page <= 20; page += 1) {
    const res = await fetch(`${API_URL}&page=${page}`, {
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'payout-skip-index-reports-action',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const arr = await res.json();
    for (const issue of arr) {
      if (!issue.pull_request) out.push(issue);
    }
    if (arr.length < 100) break;
  }
  return out;
}

const labelsOf = (issue) =>
  new Set((issue.labels || []).map((l) => String(typeof l === 'string' ? l : l.name || '').toLowerCase()));

const isEvidence = (issue) => {
  const ls = labelsOf(issue);
  return ls.has('evidence-submission') || /^\[evidence\]/i.test(issue.title || '');
};
const isCorrection = (issue) => {
  const ls = labelsOf(issue);
  return ls.has('correction-dispute') || /^\[correction\]/i.test(issue.title || '');
};
const isVerification = (issue) => {
  const ls = labelsOf(issue);
  return ls.has('verified') || ls.has('verification') || /^\[verification\]/i.test(issue.title || '');
};
const isRejected = (issue) => {
  const ls = labelsOf(issue);
  return ls.has('invalid') || ls.has('rejected') || ls.has('wontfix');
};

const issues = await fetchIssues();

let external_evidence = 0;
let external_verifications = 0;
let corrections_open = 0;
let team = 0;
let external = 0;

for (const issue of issues) {
  const author = String((issue.user && issue.user.login) || '').toLowerCase();
  const isTeam = !author || TEAM_ACCOUNTS.has(author) || /\[bot\]$/i.test(author);
  if (isTeam) {
    team += 1;
    continue;
  }
  external += 1;

  if (isEvidence(issue) && !isRejected(issue)) external_evidence += 1;
  if (isVerification(issue) && !isRejected(issue)) external_verifications += 1;
  if (isCorrection(issue) && String(issue.state || '').toLowerCase() === 'open') corrections_open += 1;
}

const report = {
  schema: 'au-payout-reports/1',
  as_of: new Date().toISOString(),
  external_evidence,
  external_verifications,
  corrections_open,
  totals: { issues_seen: issues.length, team, external },
};

writeFileSync('reports.json', JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('reports.json written:', JSON.stringify(report));

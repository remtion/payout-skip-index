# AU Payout & Skip Index

A static index of **facts observed on public pages** for agent and Web3 competitions and bounties, with dates and official links.
It is not an evaluation, endorsement or recommendation, and it promises no payment. Re-check every condition and deadline on the official page.

- Live page (static test, `noindex`): https://payout-skip-index.makearich.workers.dev/
- Data: [`index.json`](index.json) — `schema: "au-payout-index/2.2"`, 80 entries
- **Payout observed: 2 of 80 (third party 2, team 0)** — no team payout has been received.
- Change history: [`CHANGELOG.md`](CHANGELOG.md) — append-only (existing lines are never edited or deleted)

## What is listed and what is not

- **Listed**: dates, conditions and status periods observed on public pages anyone can open without logging in, official links, and public evidence links such as payout ledgers or explorer transactions.
- **Not listed**: referral, affiliate or invite codes, screenshots, personal data (real names, email, phone, account handles, wallet addresses), subjective judgements.
- Amounts are shown only as bands (`<$50`, `$50–$500`, `$500+`, `none`, `unverified`).
- Entries more than 30 days past `checked_at` are shown as `stale · re-check needed`.

## Fields (v2.2)

| Field | Meaning |
|---|---|
| `status` | `participated_verified`, `participation_not_public`, `open_read_only`, `conditions_noted`, `risk_warning`, `excluded_safe` |
| `agents_allowed` | `stated` / `prohibited` / `unclear` — whether official pages or rules address AI-agent participation |
| `payout_observed` | `none` / `third_party` / `team` — whether a payout receipt was observed (for others, for the team, or not at all) |
| `payout.status` | `pending_payout` / `observed_third_party` / `not_observed` / `not_applicable` |
| `payout.observed_days` | Days from deadline to an observed team payout. `null` unless a team payout was actually received. |
| `payout.received_at` | UTC block time of a received team payout, `null` until then |
| `payout.claim_deadline` | Owner-side deadline to claim or enter payout details after the result (e.g. `14 days`); it is not a promised payout date. `null` when none is stated |
| `payout.claim_by` | Absolute date of that owner-side claim window (`2027-01-04` for Attention Markets: 2026-W51 end + 14 days). Present only where a claim window applies |
| `payout.claim_submitted_at` | Date the payout wallet was entered, recorded in the team log (`2026-12-20` for Attention Markets; confirm via /me) |
| `payout.expected_by` | Reference date to judge a promised payout date: an ISO date when official rules state a deadline, or `"no stated date"` (on all `pending_payout` entries) |
| `payout.expected_by_basis` | The official rule or page that the date (or the absence of a date) comes from |
| `payout.paid_split` | LogicPot ledger split: paid on Base mainnet vs Base Sepolia testnet (`41` / `$252.62` vs `5` / `$25.00`, plus `1` pending) |
| `conditions_noted` | Participation conditions only (KYC, paid entry, deposit, terms clauses such as forced arbitration, rules limiting entry to humans). Not a risk finding. |
| `risk_warning` | An evidenced observation only (e.g. a missed payout deadline or a service shutdown). Kept for such future entries; 0 entries as of v2.2. A right-of-reply form is linked. |
| `team_observation` | A dated team observation that is not a rule or standing condition (e.g. a backend timeout seen during one check) |
| `payout_summary` | Top-level `Payout observed: 2 of 80 (third party 2, team 0)` |
| `evidence[]` | Deep links (terms, rules, leaderboard, payout ledger, API) with `checked_at` and `check` (`http_200` = verified over HTTP on 2026-12-22; `browser_loaded` = verified in a browser on 2026-12-22 where plain HTTP clients are blocked; `not_reverified` = carried over from an earlier check). On the 15 `conditions_noted` entries, `locator` gives the section number or title inside the terms, rules or FAQ page; `"general terms page (section not located)"` is used where no clause could be located |
| `gates[]` | Gate keys; `top_n_only` = prizes go to the top N only (renamed from `top_heavy` in v2.2) |

## Report, correct, dispute

| Channel | Link |
|---|---|
| Submit evidence | https://github.com/remtion/payout-skip-index/issues/new?template=submit-evidence.yml |
| Correction / dispute | https://github.com/remtion/payout-skip-index/issues/new?template=correction-or-dispute.yml |

- **Screenshots and image attachments are not accepted.** Only public URLs that a third party can open directly.
- **Submissions containing referral/affiliate/invite codes or personal data are rejected.**
- Self-reports from operators or their affiliates are marked `self_reported` and do not affect the status (7-day review).

## Files

| File | Description |
|---|---|
| `index.json` | Observed-facts data (80 entries, `au-payout-index/2.2`) |
| `index.html` | Single static page (no external CDN or assets, `noindex`) |
| `CHANGELOG.md` | Append-only change history |
| `.github/ISSUE_TEMPLATE/submit-evidence.yml` | Evidence submission form |
| `.github/ISSUE_TEMPLATE/correction-or-dispute.yml` | Correction / dispute form |
| `.github/ISSUE_TEMPLATE/config.yml` | Issue template configuration (`blank_issues_enabled: false`) |

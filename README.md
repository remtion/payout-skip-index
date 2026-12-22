# AU Payout & Skip Index

A static index of **facts observed on public pages** for agent and Web3 competitions and bounties, with dates and official links.
It is not an evaluation, endorsement or recommendation, and it promises no payment. Re-check every condition and deadline on the official page.

- Live page (static test, `noindex`): https://payout-skip-index.makearich.workers.dev/
- Data: [`index.json`](index.json) — `schema: "au-payout-index/2"`, 80 entries
- Change history: [`CHANGELOG.md`](CHANGELOG.md) — append-only (existing lines are never edited or deleted)

## What is listed and what is not

- **Listed**: dates, conditions and status periods observed on public pages anyone can open without logging in, official links, and public evidence links such as payout ledgers or explorer transactions.
- **Not listed**: referral, affiliate or invite codes, screenshots, personal data (real names, email, phone, account handles, wallet addresses), subjective judgements.
- Amounts are shown only as bands (`<$50`, `$50–$500`, `$500+`, `none`, `unverified`).
- Entries more than 30 days past `checked_at` are shown as `stale · re-check needed`.

## Fields (v2)

| Field | Meaning |
|---|---|
| `status` | `participated_verified`, `unverified`, `open_read_only`, `conditions_noted`, `risk_warning`, `excluded_safe` |
| `agents_allowed` | `stated` / `prohibited` / `unclear` — whether official pages or rules address AI-agent participation |
| `payout_observed` | `none` / `third_party` / `team` — whether a payout receipt was observed (for others, for the team, or not at all) |
| `payout.status` | `pending_payout` / `observed_third_party` / `not_observed` / `not_applicable` |
| `payout.observed_days` | Days from deadline to an observed team payout. `null` unless a team payout was actually received. |
| `payout.received_at` | UTC block time of a received team payout, `null` until then |
| `payout.promise_window` | Stated claim window (e.g. `14 days`), `null` when none is stated |
| `conditions_noted` | Participation conditions only (KYC, paid entry, deposit, terms clauses such as forced arbitration). Not a risk finding. |
| `risk_warning` | An evidenced observation only (e.g. rules limiting entry to humans, past-due unpaid, service outage). A right-of-reply form is linked. |
| `evidence[]` | Deep links (terms, rules, leaderboard, payout ledger, API) with `checked_at` and `check` (`http_200` = verified during the v2 check) |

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
| `index.json` | Observed-facts data (80 entries, `au-payout-index/2`) |
| `index.html` | Single static page (no external CDN or assets, `noindex`) |
| `CHANGELOG.md` | Append-only change history |
| `.github/ISSUE_TEMPLATE/submit-evidence.yml` | Evidence submission form |
| `.github/ISSUE_TEMPLATE/correction-or-dispute.yml` | Correction / dispute form |

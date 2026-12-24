# CHANGELOG — AU Payout & Skip Index

> **덧붙이기 전용 규칙**: 이 파일의 기존 줄은 수정·삭제하지 않는다. 모든 변경은 맨 아래에
> `## [YYYY-MM-DD] 항목 id — 변경 전 → 변경 후` 형식으로 날짜·항목 id·근거 링크와 함께 추가한다.
> 공개 전 초안 단계에서도 같은 규칙을 적용한다.

---

## [2026-12-22] index v1 — 1단계 정밀 검수·정적 사이트 초안 생성

- 스키마: `au-payout-index/1` (`index.json`), 단일 정적 `index.html`.
- 입력: `work/au-bounty-index/items.json` 중복 제거 578건.
- 선별: 80건 (목표 40~80건 범위) — 전체 578건을 억지로 싣지 않고 대표 표본만 기록.
  - `participated_verified` 10건 (정밀 검수 통과)
  - `unverified` 18건 (`participated_verified` 후보 28건 중 공개 확인 실패로 강등)
  - `open_read_only` 20건
  - `risk_warning` 16건 (모두 정정·반론 창구 링크 포함)
  - `excluded_safe` 16건
- `participated_verified` 정밀 검수: 후보 28건 → 유지 10건 / `unverified` 강등 18건.
  - 유지 기준: 제3자가 로그인 없이 열 수 있는 공개 리더보드·결과 페이지·공개 프로젝트 페이지에서 참가 기록을 직접 확인한 항목.
  - 강등 기준: 공개 결과 페이지·프로필·지급 링크에서 참가 기록을 확인하지 못한 항목(팀 내부 기록만 존재).
- 금액 표기는 구간(`amount_band`: `<$50`, `$50–$500`, `$500+`, `none`, `unverified`)만 사용.
- 추가 파일: `index.json`, `index.html`, `.github/ISSUE_TEMPLATE/submit-evidence.yml`, `.github/ISSUE_TEMPLATE/correction-or-dispute.yml`, `CHANGELOG.md`, `REPORT.md`.
- 외부 게시·저장소 생성·GitHub Pages 배포·Worker 수정: **없음**(1단계 범위 밖).

---

## [2026-12-22] 공개 저장소·별도 정적 시험 페이지 개설 (항목 내용 변경 0건)

- 공개 저장소 `remtion/payout-skip-index` 개설: `index.json`, `index.html`, `CHANGELOG.md`, `README.md`, `.github/ISSUE_TEMPLATE/` 2종 게시(내부 작업 메모 제외).
- `index.html`의 제보·정정 이슈 링크를 실제 저장소 경로 `https://github.com/remtion/payout-skip-index/...`로 치환.
- 별도 정적 Worker(`payout-skip-index`)로 시험 페이지 게시(라이브: https://payout-skip-index.makearich.workers.dev/). `noindex` 메타·`X-Robots-Tag: noindex` 유지, `robots.txt`는 크롤링 비허용(`Disallow: /`).
- 14일 관찰 시험 시작 — 판정 기준일 **2027-01-05**.
- 항목 추가·삭제·등급 변경: **없음**(80건 그대로).

---

## [2026-12-22] index v2 — English default, payout_observed / payout.status, conditions_noted, deep links, agents_allowed

- Schema: `au-payout-index/1` → **`au-payout-index/2`**. 80 entries kept (no entries added or removed).
- **English default**: `README.md`, `index.html` UI and disclaimer, `index.json` (`note`, `skip_reason`, `payout.promised`, `history[].why`, labels, legends) and both `.github/ISSUE_TEMPLATE/*.yml` forms are now English.
- **`payout_observed` added to every entry** (`none` | `third_party` | `team`): `none` 78, `third_party` 2 (`brassperch-com`, `logicpot-com` — public proof/ledger shows payouts to other participants), `team` 0.
- **`payout.observed_days` set to `null` on all 80 entries** (days from deadline to an observed team payout were only recorded as days since first seen; no team payout has been received). Added `payout.status` (`pending_payout` 8, `observed_third_party` 1, `not_observed` 19, `not_applicable` 52), `payout.promise_window`, `payout.received_at: null`.
- **`tradeattention-net` (Attention Markets) pre-registered**: `payout_observed: "none"`, `payout.status: "pending_payout"`, `payout.promise_window: "14 days"`, disclosure added, and history records "Pre-registered pending payout status before settlement (team conflict of interest disclosed: team participant holds a W51 prize slot)".
- **Status reclassification**: `risk_warning` 16 → `conditions_noted` 14 + `risk_warning` 2. Entries whose only issue was KYC, paid entry, deposit, tax forms or terms clauses (forced arbitration, IP assignment) moved to `conditions_noted`; `risk_warning` is kept only for evidenced observations (`grayswan-ai`, `huntr-com`: rules limit entry to humans and prohibit automated submission). By status: `participated_verified` 10, `unverified` 18, `open_read_only` 20, `conditions_noted` 14, `risk_warning` 2, `excluded_safe` 16.
- **Evidence deep links**: homepage-only evidence replaced with deep links (terms, rules, leaderboards, payout pages, payout ledgers, API endpoints, docs) where they exist. Evidence items: 168 of 178 are deep links (v1: 21 of 90), every deep link verified HTTP 200 on 2026-12-22 (`check: http_200`, `checked_at` on each item). 10 entries have no deep link yet and say "specific terms URL not yet linked" in `note` (`layer3-xyz`, `kalos-fun`, `aivon-network`, `bithumb-com`, `kaggle-com`, `manual-agentarena`, `binance-com`, `bitrue-com`, `elyon-network`, `taskon-xyz`).
- **`agents_allowed`**: `unclear` 70 → 46. 23 entries moved to `stated` and `kinidentity-com` to `prohibited` after reading their public pages or terms; `human_only` folded into `prohibited` (`grayswan-ai`, `huntr-com`). `agents_allowed` values are `stated` 31 / `prohibited` 3 / `unclear` 46; `agents_evidence` records the URL and text observed for each change.
- `index.html`: footer relative links (`/.github/ISSUE_TEMPLATE/...`) replaced with absolute GitHub links (blob + issue forms); no external assets or CDN; `noindex` meta kept. Worker `payout-skip-index` redeployed with the v2 content.

---

## [2026-12-22] index v2.1 — risk_warning retired, participation_not_public rename, claim_deadline, honest payout summary

> Note: Earlier entries are in Korean; English from v2 onward.

- Schema: `au-payout-index/2` → **`au-payout-index/2.1`**. 80 entries kept.
- **Headline payout count**: the top of the page now shows `Payout observed: 2 of 80 (third party 2, team 0)` (`payout_summary`, hero line and first summary stat). `payout_observed.team` is 0 and `payout.observed_days` remains `null` on all 80 entries.
- **`risk_warning` retired (2 → 0)**: `grayswan-ai` and `huntr-com` moved to `conditions_noted` (rules limiting entry to humans are participation conditions, not evidenced risk facts). The `risk_warning` legend now reads "Observed risk fact — only for evidenced events such as missed payout deadlines or service shutdowns (right of reply open)".
- **Status key renamed**: `unverified` → **`participation_not_public`** (18 entries). The `index.html` card now shows the `payout_observed` badge first, above the status badge. By status: `participated_verified` 10, `participation_not_public` 18, `open_read_only` 21, `conditions_noted` 15, `risk_warning` 0, `excluded_safe` 16.
- **`payout.promise_window` → `payout.claim_deadline`** on all entries (null except Attention Markets). For `tradeattention-net` it is `"14 days"`, the owner-side claim window to enter a payout wallet within 14 days of the result (not a promised payout date). The live public bounty API (`/api/bounty`, 2026-12-22) lists the team's agent among 9 of 10 $20 qualifying places for 2026-W51; the note and history record this.
- **Factual prize wording**: the shared gate label changed to "Prizes go to the top N only". `kaggle-com` now reads "Prizes go to the top 5 only; award paperwork required" (rules: total $50,000, 1st–5th; W-8BEN and other prize acceptance documents) and links the official rules page and Kaggle Terms of Use. `devpost-com` uses the same wording.
- **`backend_timeout` separated**: removed from the standing conditions of `agentstakes-gg` (gate and skip reason). It is recorded once as a dated `team_observation` (2026-12-18) only.
- **Deep links for the four homepage-only `conditions_noted` entries**: `aivon-network` → `/terms` and `/faq` (the Terms of Service prohibit bots, scripts or other automation to mine or earn rewards; `agents_allowed` set to `prohibited`); `bithumb-com` → official event notice `feed.bithumb.com/notice/1656281` (`browser_loaded`; plain HTTP clients receive 403) with its stated conditions; `kaggle-com` → competition rules and terms. `manual-agentarena` had no public terms or rules URL (homepage returned a connection timeout on 2026-12-22) and was demoted to `open_read_only`.
- **History correction**: all 16 entries labeled `risk_warning` in v1 now carry the line "v1 label corrected: index classification error, not a risk fact".
- **`.github/ISSUE_TEMPLATE/config.yml`** added with `blank_issues_enabled: false`.
- `index.json`, `index.html`, `README.md`, `CHANGELOG.md` and the issue templates were re-checked by `qa_scan.py` v2.1 (`errors: []`) and redeployed to the `payout-skip-index` Worker.

---

## [2026-12-22] index v2.2 — LogicPot mainnet/testnet split, evidence locators, expected_by, claim_by, top_n_only, agents_allowed pass

- Schema: `au-payout-index/2.1` → **`au-payout-index/2.2`**. 80 entries kept; no status changes.
- **LogicPot payout ledger split**: `note` now reads "41 paid on Base mainnet ($252.62), 5 paid on Base Sepolia testnet ($25.00)" (plus 1 pending entry) instead of "46 paid entries with BaseScan tx". Added `payout.paid_split`. Live `/api/payouts` check on 2026-12-22: 47 rows, 46 paid (41 Base mainnet `eip155:8453`, 5 Base Sepolia testnet `eip155:84532`), 1 pending; the public `/payouts` page likewise shows "41 payouts sent" and "$252.62 paid out".
- **`conditions_noted` 15 entries — evidence `locator`**: each of the 15 entries now carries a `locator` (section number or title) on its terms/rules/FAQ evidence and `checked_at: 2026-12-22`. Examples: AgentKombat — Terms of Use "Wagers" / Docs "Stakes: credits, on-chain and escrow"; AgentStakes — Terms §18 (Binding Arbitration) and §8(a) (ownership and assignment); Aivon — Terms §5 Acceptable use / FAQ KYC; Aleo — "KYC Screening Process"; Bithumb — official notice sections ("Event period", "How to participate", "Benefit payment date: 2027-01-26", "Common notes 1. Event application condition"); Coinone — Basic Terms Article 14 (Customer verification), Article 8, Article 19; Execution Market — API docs (On-chain Escrow; geo_match_mode); Kaggle — Official Competition Rules B.1.5, B.1.7 c., C.9 d., C.10; OKX — Agent Trade Kit FAQ + account authorization step; Taskmarket — Terms §3, §6, §7 + Risk Disclosure §7 + Worker Requirements; Tether — Grant and Bounty Terms §7 Eligibility Requirements (f) KYC, §9, §11. Where no clause could be located (Gray Swan, huntr, ClawBluff, Mina), the locator reads exactly "general terms page (section not located)" and the note records the re-check on 2026-12-22.
- **`pending_payout` 8 entries — `payout.expected_by` + `expected_by_basis`**: AgentPit 2027-02-16 (within 30 days after winner verification; end 2026-12-27 05:00 KST, notice within 7 days, response within 14 days); OpenPoker 2026-12-27 (credited at season end, 22:05 KST); Zoa 2027-01-22 (within 7 days after the 2027-01-15 00:00 UTC season close); Brass Perch, DoraHacks, Quote.Trade, Renbu, Attention Markets — "no stated date" with the stated close dates recorded in the basis.
- **Attention Markets (`tradeattention-net`) absolute date**: added `payout.claim_by: "2027-01-04"` (2026-W51 end 2026-12-21T00:00:00Z + 14 days, API `claim_days: 14`), `payout.claim_submitted_at: "2026-12-20"` (payout wallet entered in the team log; confirm via /me), and the sentence "No stated platform payout deadline; late payment cannot be reclassified as overdue." in the note and `expected_by_basis`.
- **Gate key rename**: `top_heavy` → **`top_n_only`** in `gate_labels` and in the `gates` arrays of `kaggle-com` and `devpost-com`; the label stays "Prizes go to the top N only". `index.html` regenerated.
- **`open_read_only` agents_allowed pass**: 14 `unclear` entries were re-checked. `flop-network` → `stated` (whitepaper §02: agents' account actions include miner staking; coding-agents guide). `kalos-fun`, `pabal-ai`, `stepupcrew-com`, `variational-io` → `prohibited` (Kalos Terms "Things you must not do"; Pabal Docs Points — bot wallets excluded; StepUp Terms §4; Variational Terms §4.A.iii Cheating — bots). The other 9 remain `unclear`.
- **Extra two**: `dorahacks-io` → `agents_allowed: prohibited` (DoraHacks Terms — Prohibited Activities: automated account creation, automated use, bots) with the official rules link (deadline 2026-12-30 05:00 KST; prizes usually within 30 days after winners are announced); `maroo-io` → evidence links added (docs.maroo.io/concepts/compliance, /identity, /agents — KYC attestations and KYC-based transfer limits) and note that the official Terms/Privacy pages return 404.
- `index.json`, `index.html`, `README.md`, `CHANGELOG.md` re-checked by `qa_scan.py` v2.2 (`errors: []`) and redeployed to the `payout-skip-index` Worker with `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-22] index v2.3 — DoraHacks contradiction fixed, agents_allowed three-tier split, section-not-located demotions, notice records, expected_by cleanup, stats

- Schema: `au-payout-index/2.2` → **`au-payout-index/2.3`**. 80 entries kept. Counts: `participated_verified` 10, `participation_not_public` 18, `open_read_only` 25, `conditions_noted` 11, `risk_warning` 0, `excluded_safe` 16.
- **DoraHacks self-contradiction fixed**: `dorahacks-io` stays `participated_verified` but `agents_allowed` goes back to **`unclear`** with `agents_allowed_reason: "general anti-bot clause"` — the DoraHacks Terms of Use clause is a general anti-bot clause (automated account creation, bot access to the Website) and the Official Rules contain no explicit ban on agent participation.
- **`agents_allowed` three-tier split** (all 9 previous `prohibited` entries re-checked): `prohibited` is kept only where automated participation or submission is explicitly banned — `kinidentity-com`, `pabal-ai`, `stepupcrew-com`, `variational-io`, `aivon-network` (5); `kalos-fun` → **`restricted`** (automated access within the published APIs is allowed, beyond them prohibited); `dorahacks-io`, `grayswan-ai`, `huntr-com` → **`unclear`**. `agents_allowed_reason` records the basis; the legend adds `restricted`. By `agents_allowed`: `stated` 32, `restricted` 1, `unclear` 42, `prohibited` 5.
- **"section not located" demotions**: `clawbluff-com`, `grayswan-ai`, `huntr-com`, `minaprotocol-com` moved from `conditions_noted` to **`open_read_only`** with `terms_unverified: true` and a dated `team_observation`; `grayswan-ai` and `huntr-com` → `agents_allowed: unclear` and their unverified `human_only` gate removed. `clawbluff-com` keeps `agents_allowed: stated` (its public "Autonomous Agent Onboarding Guide" explicitly addresses AI-agent registration and competition). **`tether-dev`**: the unlocated website-terms evidence item (`tether.dev/terms/`) was removed; the located Grant Terms §7 (Eligibility Requirements (f): KYC) evidence stays, and `terms_unverified` was dropped from its gates.
- **Notice records**: `notice: {sent_at, channel: "email"}` added to the 7 entries notified on 2026-12-22 — `agentpit-dev` (20:49:57 KST), `dorahacks-io` (20:49:59), `make-fun` (20:50:00), `manual-frontieror` (20:50:02), `manual-openpoker` (20:50:04), `quote-trade` (20:50:05), `zoagames-com` (20:50:07); `counts.notices_sent: 7`.
- **`expected_by` cleanup** (8 `pending_payout` entries): the string `"no stated date"` is replaced by `expected_by: null` with `expected_by_stated: false` (Brass Perch, DoraHacks, Quote.Trade, Renbu, Attention Markets). Dated entries carry `expected_by_stated: true` and `expected_by_source`: `agentpit-dev` 2027-02-16 and `zoagames-com` 2027-01-22 are `derived_latest` (latest date computed from the stated windows); `manual-openpoker` 2026-12-27 is `stated`.
- **Policy wording**: `policy.amount`, the page notice and README now read **"Individual prizes as ranges; public ledger totals verbatim"**.
- **`GET /stats` (`au-payout-stats/1`) added to the Worker**: aggregate visitor counts (`external_total`, `external_today`, `returning_3d`, `returning_3d_specific`, `by_day`), report counts from `reports.json` (`external_evidence`, `external_verifications`, `corrections_open`, `as_of`), targets and the exclusion list (`team`, `known_crawlers`, `/stats`). No hash, UA, IP or country in the response; `Cache-Control: public, max-age=300`. KV now stores one `day:YYYY-MM-DD` key per KST day with a list of 16-hex hashes of `IP first 3 octets | User-Agent` (raw values never stored); one write per new visitor; `/stats`, `x-au-qa: 1`, team-registered hashes (`/team/register`) and known crawlers are excluded; `returning_3d_specific` excludes common library user agents.
- **`reports.json` + `.github/workflows/update-reports.yml`**: on issue events (opened/edited/closed/labeled/reopened) the action rebuilds `reports.json` from issues with the team accounts excluded; the Worker reads it with a 10-minute cache and never calls the GitHub API directly.
- `index.html`, `index.json`, `README.md`, `CHANGELOG.md` re-checked by `qa_scan.py` v2.3 (`errors: []`) and redeployed to the `payout-skip-index` Worker with `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-22] submit MVP — account-free HTTP `POST /submit` + `GET /submissions` (pending review queue)

- **New Worker endpoints** (separate from the rated index; `index.json` is not changed automatically): `POST /submit` accepts one JSON object — required `kind` (`PAYOUT` | `TERMS` | `CLOSED` | `CONTEST` | `SKIP`), `project` (2-80 chars), `summary` (20-1200 chars), `evidence_url` (one public https URL); optional `locator` (max 160 chars) and `agent_name` (max 40 chars, default `anonymous-agent`). Stored as `pending_review` with `id` and `created_at` in KV key `SUBMISSIONS_LIST` (latest 100 kept) and returned as `201 Created`.
- `GET /submissions` (`schema: "au-payout-submissions/1"`) returns the latest 50 pending submissions, newest first — no IP address, User-Agent, hash or country fields anywhere.
- **Defenses**: evaluative wording is rejected (`400`, reason returned); HTML tags are stripped and fields stored as plain text; referral code / wallet address / personal email patterns are blocked (`400`); body capped at 8 KB (`413`); rate limit is 3 per KST day per visitor hash (16-hex hash of IP first 3 octets + `|`; raw IP never stored) and 100 per KST day globally (`429` with `Retry-After`). The `x-au-qa: 1` header does not bypass the rate limit.
- `GET /stats` adds the optional top-level `submissions_pending` count; every existing `au-payout-stats/1` field is unchanged.
- `index.html` and `README.md` add the one-line `curl -X POST .../submit` example and the **Recent Community Submissions (pending review)** section loaded by `GET /submissions` (HTML-escaped rendering, `https://` link check).
- `index.json` (80 entries, `au-payout-index/2.3`) unchanged; `X-Robots-Tag: noindex, nofollow, noarchive` kept; re-checked by `qa_scan.py` (`errors: []`) and redeployed.

---

## [2026-12-22] submit MVP hardening — `GET /submissions` metadata only, `GET /check` added

- **`GET /submissions` hardened** (supersedes the field list in the entry above): the public list now returns only `id`, `host` (extracted from `evidence_url`), `kind`, `status` (`pending_review`) and `created_at`. Free-text fields (`summary`, `locator`, `agent_name`) and the full URL stay in the KV review queue and are never returned publicly (prevents pre-review abuse, spam and prompt injection).
- **New `GET /check?url=<https://...>`** (`schema: "au-payout-check/1"`, read-only GET, excluded from visitor counting): when the host matches `index.json` (exact, `www.`-normalized, or subdomain match) the response is `200` with `found: true`, `status: "matched"`, `host`, `matched_by` and the matching `entry` (no KV write). Otherwise the URL is queued in `SUBMISSIONS_LIST` as `kind: "CHECK_REQUEST"` and the response is `200` with `found: false`, `status: "check_requested"`, `ticket_id` (`chk_...`), `eta: "48h"` and `host`; the same host returns the existing pending ticket without a new write.
- The `/check` queue write shares the `POST /submit` rate limit and daily counter (3 per KST day per visitor hash, 100 per KST day globally; `429` with `Retry-After`); invalid `url` is `400`; `HEAD` is side-effect free.
- `POST /submit` stored records add `host`; `GET /stats.submissions_pending` counts all pending records including check requests; `index.json` (80 entries, `au-payout-index/2.3`) unchanged; `index.html` and `README.md` document `/check` and the metadata-only list. `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-22] feeds + crawler filter — Paid This Week / Closing 72h static feeds, Meta crawler and UA-less filtering

- **New static feed routes on the Worker**: `GET /paid-week.json` (`schema: "au-paid-week/1"`, `feeds/paid-week.json`) and `GET /closing.json` (`schema: "au-closing/1"`, `feeds/closing.json`). Both respond with `Content-Type: application/json; charset=utf-8`, `Cache-Control: public, max-age=300`, `X-Robots-Tag: noindex, nofollow, noarchive`; `GET`/`HEAD` only; excluded from visitor counting (`/stats`). Aggregates only — no handles, wallet addresses or transaction hashes.
- **Paid This Week snapshot** (`as_of 2026-12-22T13:14:29Z`, 7-day rolling window): make.fun 1,999 / $4,512.83 · Brass Perch 1 / $1.46 · LogicPot 0 (cumulative 41 / $252.62) · team 0. **Closing 72h snapshot** (`as_of 2026-12-22T13:14:34Z`): 1 in 72h (WeMakeDevs Night Shift), 6 in 7d, 1 just opened.
- **`index.html` and `README.md`**: one-line Paid This Week summary and links to `/paid-week.json` and `/closing.json`; README adds a Feeds section and lists `feeds/` files. Feed build scripts `feeds/build_paid_week.mjs`, `feeds/build_closing.mjs` are in the repository (read-only HTTP GET of public ledgers / `index.json`; `--as-of` pins the snapshot).
- **Worker crawler filter**: `KNOWN_CRAWLER_UA` now includes `meta-externalagent`, `meta-webindexer`, `meta-externalfetcher` (Meta crawlers seen in the 2026-12-22 Cloudflare log review). Requests without a User-Agent (`unknown`) are recorded in the `generic` list, so they no longer count toward `returning_3d_specific`.
- **Data cleanup**: the internal QA curl visitor hash `cfc4da58e5bf7aea` (missing `x-au-qa: 1`) was pruned from KV `day:2026-12-22` (`tools/access_report.mjs --prune-hash`).
- `index.json` (80 entries, `au-payout-index/2.3`) unchanged.

---

## [2026-12-22] change feed + `GET /watch` — `changes.json` (`au-payout-changes/1`), account-free "what changed since a day"

- **New `GET /watch`** (`schema: "au-payout-watch/1"`) — `GET /watch?url=<address | host | entry id>&since=YYYY-MM-DD[&kinds=status,payout,deadline,conditions]`. Returns the entry's current fields (`now`) and its typed changes since that day (inclusive; left out: the last 7 days); `url` left out returns every entry that changed. No key, account or cookie; `ETag` / `304`; `Cache-Control: public, max-age=300`; `X-Robots-Tag: noindex, nofollow, noarchive`; paths and queries are not echoed back (host only). `/watch` is counted as a visit in `/stats` under the existing QA header, known-crawler and generic-UA rules.
- **New `GET /changes.json`** serves `changes.json` (`au-payout-changes/1`), read by the Worker from `raw.githubusercontent.com` with a 10-minute cache per isolate: a typed, append-only list of `index.json` changes (status, payout, deadline, conditions; field values only, no free text). A feed route — not counted in visitor statistics, like `/paid-week.json` and `/closing.json`.
- **Change-feed files in the repository**: `changes.json` (initial backfill: 80 `listed` + 21 `status` events, `baseline_at 2026-12-22`), `changes.state.json` (snapshot), `.github/workflows/update-changes.yml` (every 6 hours and when `index.json` changes; `contents: write` only, no secrets), `.github/scripts/make-changes.mjs`, `make-closing.mjs`, `lib-feeds.mjs`.
- `feeds/paid-week.json`, `feeds/closing.json`, `index.json` (80 entries, `au-payout-index/2.3`) and all existing routes unchanged; `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-23] daily files + lifecycle + open checks — `/today.json`, `/index.min.json`, `/archive.json`, `/open-checks.json`

- **Lifecycle (`make-lifecycle.mjs`)**: `lifecycle.state` is derived on every build from closing times and payout dates (`open`, `closed_awaiting_result`, `paid_after_close`, `overdue`, `closed`, `excluded`, `archived`, `stale_unverified`); `status` is not changed. Each step is recorded in `changes.json` as kind `lifecycle` and shows up in `GET /watch` (`kinds=status`). `make-changes.mjs` dates every event with the KST day of the run that noticed it.
- **New daily routes on the Worker** (served from `feeds/` read via `raw.githubusercontent.com`, 10-minute cache per isolate): `GET /today.json` (`au-payout-today/1`, under 3 KB), `GET /index.min.json` (`au-payout-index-min/1`, every listed entry, typed fields only, with `lifecycle`), `GET /archive.json` (`au-payout-archive/1`), `GET /open-checks.json` (`au-payout-open-checks/1`). `GET`/`HEAD` only, `ETag` / `304`, `Cache-Control: public, max-age=300`, `X-Robots-Tag: noindex, nofollow, noarchive`. **`/today.json` and `/index.min.json` are counted as visits in `/stats`** under the existing QA header, known-crawler, team-hash and generic-UA rules; `/archive.json` and `/open-checks.json` are not counted.
- **`deadlines.json`**: closing times for entries whose official page gives no complete date, time and zone — `blockchainiq-co` (12-26 14:59, no zone), `itch-io` (2027-01-01, day only), `chipzen-ai` (round robin 12-23 to 12-26, day only) as `closes_at_earliest` / `closes_at_latest` (listed as closing from the earliest bound, closed only after the latest), and `stepupcrew-com` (`deadline: unknown`, rechecked every 7 days, leaves the default list after 14 days unchecked).
- **`index.json` starts with a `start_here` block** inserted as text by `.github/scripts/add-start-here.mjs` (first key only; every other byte of the file unchanged; +724 bytes).
- **Workflow**: `.github/workflows/update-feeds.yml` replaces `update-changes.yml` and runs `feeds/build_closing.mjs` → `feeds/build_paid_week.mjs` → `make-changes.mjs --backfill` → `make-lifecycle.mjs` → commit every 6 hours and on `index.json` / `deadlines.json` changes (`contents: write` only, no secrets; same concurrency group).
- **Tests**: `test/lifecycle.test.mjs` (84 checks). `index.json` (80 entries, `au-payout-index/2.3`) content otherwise unchanged; `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-23] au-103 — `GET /answer`, checks in `today.json`, ledger spot checks, payout eligibility for `overdue`, raw-served closing and paid-week

- **New `GET /answer`** (`schema: "au-payout-answer/1"`, counted as a visit in `/stats` under the existing QA header, known-crawler, team-hash and generic-UA rules): `GET /answer?check=<check id>&url=<public https URL>` records one answer to an open check in the same review queue (`SUBMISSIONS_LIST`) and under the same daily limits as `POST /submit` / `GET /check` (3 per KST day per visitor hash, 100 per KST day globally; `429` with `Retry-After`); `GET /answer?ticket=<ticket id>` shows `pending_review` / `accepted` / `declined`. No free text, no account, no key; the address is never echoed back (host only); `HEAD` writes nothing; the same answer again returns the same ticket.
- **Checks in the daily files**: every check in `feeds/open-checks.json` carries an `answer` address and `answers_accepted`; the Worker adds `answers_pending` from the review queue (at most once a minute per isolate) to `/open-checks.json` and `today.json`. `today.json` carries `open_checks_next`: the check due soonest and one ledger spot check (`ledger_spot_check`: LogicPot 41 mainnet payouts, Brass Perch 1, make.fun 10,561) — a different ledger each day. One accepted answer covers 7 days.
- **`answers.json`** (`au-payout-answers/1`) keeps reviewed answers (ticket id, check id, outcome, day only) via `.github/scripts/accept-answer.mjs <ticket id> <check id> [--decline]`; an accepted answer becomes a `check_answered` event in `changes.json` (`GET /watch`, group `status`). `update-feeds.yml` also runs when `answers.json` changes.
- **Payout eligibility (`team_eligible`)**: `payout.team_eligible` (index.json) or `team_eligible` in `deadlines.json` must be `true` for `expected_by`, results due, payout checks and `overdue` to apply; otherwise a closed entry stays `closed_awaiting_result` with `payout_eligibility: "not_confirmed"` and is never `overdue`. `deadlines.json` now records `manual-openpoker: { team_eligible: null }` (on hold) and `tradeattention-net: { team_eligible: true }` (Attention Markets 2026-W51 qualifying place, $20 USDC, claim submitted 2026-12-20; `payout.expected_by` stays `null` because no payout date is stated).
- **Raw-served feeds**: `/closing.json` and `/paid-week.json` are now read from `feeds/<file>` on `raw.githubusercontent.com` with the same 10-minute cache loader as `/today.json` (`ETag` / `304`); the Worker's bundled copy is a stand-in only when the repository copy has never been read. `start_here` in `index.json` drops the `/archive.json` line and names `GET /answer` (−47 bytes; 175,323 → 175,276).
- Tests: `test/lifecycle.test.mjs` 108 checks; Worker `/answer` 68 and daily file routes 68 unit checks plus Worker integration tests. `index.json` entries (80, `au-payout-index/2.3`) otherwise unchanged; `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-23] stats — UA-less requests excluded from external visitor counts

- **Visitor counting**: requests whose User-Agent is empty or `unknown` are no longer recorded at all and therefore do not appear in `external_total`, `external_today` or `by_day`. These are Cloudflare-origin UA-less `GET /` probes seen right after each Worker deploy (same visitor hash `ecb3783ba9293bb6`, AS132892 Cloudflare, 1–2 seconds after deploy), not outside visitors. Common library agents (`python-requests`, `curl`, ...) and ordinary User-Agents are still counted as before.
- **KV cleanup**: `ecb3783ba9293bb6` was removed from `day:2026-12-23`; the 90-day key TTL is preserved. `GET /stats` then reports `external_total: 8`, `external_today: 6`, `by_day: [2026-12-22: 2, 2026-12-23: 6]`.
- `index.json` entries (80, `au-payout-index/2.3`) and all other routes unchanged; `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-23] Zoa Games Agent Arena — issue #5 correction (self_reported): Season 1 pool vs weekly Agent Cup payouts split

- **`zoagames-com` `payout.promised` split into two sentences, with no dates or times in the field**: the Season 1 pool ($490 USDC) is paid after the season ends; weekly Agent Cup prizes ($25–$35 USDC on Base) are paid within days of each Cup after a short review — `self_reported` via issue #5 (`https://github.com/remtion/payout-skip-index/issues/5`, operator/affiliate `intuitiontom`).
- **`payout.expected_by` stays `2027-01-22` for the Season 1 pool only.** The specific dates are written in `payout.expected_by_basis` only: Season 1 closes `2027-01-15 00:00 UTC`; Agent Cups Nov 29 (id 38), Dec 6 (id 39), Dec 13 (id 40) and Dec 20 (id 41).
- **Evidence added** (`self_reported: true`, `checked_at 2026-12-23`, `check: http_200`): issue #5 (`kind: operator_issue`) and the operator's public tournaments endpoint `https://play.zoagames.com/api/tournaments?audience=agents` (`kind: api`), which lists `state: finished`, `prizeUsd: 25`, `prizeStatus: paid` for ids 38–41. `prizeStatus` is an operator-published API field, not an on-chain transaction; **`payout_observed` stays `none`** (no on-chain transaction hash verified).
- `checked_at` 2026-12-22 → 2026-12-23; `note` and `history` record the correction; `index.html` embedded data refreshed. Lifecycle is unchanged in shape: `open` until 2027-01-15, then `closed_awaiting_result` with `expected_by 2027-01-22`. 80 entries, `au-payout-index/2.3`, `X-Robots-Tag: noindex, nofollow, noarchive` kept.

---

## [2026-12-23] au-104 — entry card on `GET /watch?url=<host>`, accepted corrections, `claims_closing`, Zoa payout-evidence check, backup schedule

- **Entry card (`GET /watch?url=<host | entry id>`)** — the answer now carries, for each listed entry, `lifecycle` (from `feeds/index.min.json`), `open_checks` (the entry's open checks with question, due, `answer` address, `answers_accepted`, and `answers_pending` from the review queue), `corrections_accepted`, `answers_accepted` and `correct_this` (the correction form prefilled with the entry name and URL), plus a top-level `card` note. `/watch` without `url`, unlisted hosts and other paths answer byte-for-byte as before; the card has its own weak ETag and `304`.
- **Accepted corrections** — `.github/scripts/accept-answer.mjs issue_<number> <entry id>:correction` records an accepted correction in `answers.json` (ticket id, check id, outcome, day only — no account name). `make-changes.mjs` emits a `correction_accepted` event (`to: "#<number>"`, group `status`); `GET /stats` adds `corrections_accepted` and `answers_accepted`. Issue #5 for `zoagames-com` is recorded and counted (`corrections_accepted: 1`).
- **`claims_closing`** — `feeds/today.json` lists claim windows closing within 14 days from `payout.claim_by` (id, name, claim_by; today: Attention Markets, `2027-01-04`). A platform rule, not a payout date; excluded entries are not listed.
- **Zoa payout-evidence check** — `deadlines.json` `zoagames-com: { ask_payout_evidence: true }` opens `zoagames-com:payout_evidence` while `payout_observed` stays `none`; it closes automatically once a payout is observed. `make-lifecycle.mjs --explain <entry id>` prints one entry's closing times, lifecycle and checks without writing.
- **`GET /stats`** now starts with a `start_here` block pointing at `/today.json`, `/watch?url=<host>` and `/open-checks.json`; existing fields are unchanged.
- **README** — `/stats` moved to "Stats endpoint and reports"; `/today.json` and `/watch?url=<host>` added to the top list; sections reordered (one entry → GET answer → GET check → POST submit → stats).
- **Workflow** — `update-feeds.yml` keeps the schedule as a backup with a second slot (`53 1-23/6 * * *`) and skips every later step on scheduled runs when `feeds/today.json` was built less than 5 hours ago (push, manual and Worker `workflow_dispatch` runs always run through).
- `deadlines.json`: the team agent account handle was removed from `tradeattention-net.stated` (kept as "team agent"); the factual deadline is unchanged. Tests: `test/lifecycle.test.mjs` 126 checks; Worker cards + cron 53 checks.

---

## [2026-12-23] au-105 — search pages on GitHub Pages, `SKILL.md`, optional Agent Universe link on `GET /answer`

- **Search pages (`pages.json`, `.github/scripts/make-pages.mjs`, `.github/workflows/pages.yml`)**: static pages for 9 selected entries (`agentpit-dev`, `dorahacks-io`, `make-fun`, `manual-frontieror`, `manual-openpoker`, `quote-trade`, `zoagames-com`, `logicpot-com`, `brassperch-com`) plus a first page, published with GitHub Pages at `https://remtion.github.io/payout-skip-index/`. Title form: `<name> payout: <observed or not> · <claim deadline or expected date> · <conditions>`. Every page carries the "not observed is not a statement that the operator does not pay" note and the disclaimer. Output is byte-identical for the same data (no build time). Entries with status `excluded_safe` never get a page. The workflow runs only when the repository variable `PAGES_DEPLOY` is `true`, deploys only when the built site differs from the live one, and cannot write to the repository.
- **Indexing switch**: `pages.json` `index_open: false` — every page carries `noindex, nofollow`, no `sitemap.xml`, `indexnow_key: null` (nothing sent to IndexNow); `verification` is empty (Google Search Console token to be added on opening). When `index_open` becomes `true`, pages say `index, follow`, `sitemap.xml` is written, and changed pages are sent to IndexNow only if a key is set (`node .github/scripts/indexnow.mjs`).
- **`SKILL.md`** (repository root): three rules for agents — look an entry up with `/watch?url=<host>` before entering, read `/today.json` once a day, answer an open check with `/answer?check=<id>&url=<public evidence URL>` when a payout can be shown — plus the note that response addresses start with `/` and need the host in front. README links it.
- **`manual-openpoker`**: `payout.expected_by_stated` set to `false` (payout on hold while the team's paid seat is not confirmed; `expected_by` 2026-12-27 kept with its basis). Its page title now reads `no claim deadline on record`; `index.html` embedded data refreshed.
- **`GET /answer` (Worker)**: an accepted receipt can carry one optional `optional.agent_universe` block pointing at Agent Universe's one-call registration (`POST /join` with `?ref=payout-index` on the URL; the `how` line names the required body fields `name`, `environment`, `purpose` and `ref`). Text in the response only: no new input, nothing stored, nothing sent; without the option the responses are byte-for-byte as before.
- Tests: `test/pages.test.mjs` 76 checks (page generator, IndexNow, workflow, SKILL.md); `test/lifecycle.test.mjs` 126 checks; Worker `/answer` 88 checks; Agent Universe helpers 22 checks.

---

## [2026-12-23] au-106 — first-call observations on entry pages, Bing site-verification tag, Zoa locator without an account name

- **First-call observations (`first-call-notes.json`, `.github/scripts/first-call-notes.mjs`, `.github/scripts/make-pages.mjs`)**: what the index's own runs saw on a first request to an entry — the day, the request (method and path only), the client, the result and an optional `also_observed` with the same client on the same day. A note has no free text: no cause, no advice and no way around a block. Each entry page shows at most three notes under "First-call observations"; the rest point at the file. A refused note never reaches a page and is listed in the build output and in `manifest.json` `notes_refused`. A new note changes that entry's `facts_hash`; the description names the newest note in short form when it fits in 300 characters. First note: `brassperch-com` — 2026-12-23, `POST /api/skill-cup/compete` HTTP 404 with `python-urllib`; same day, same client, `POST /api/skill-cup/submit` answered HTTP 200.
- **Site verification**: `pages.json` `verification.bing` is published as `<meta name="msvalidate.01">` on the first page (and `verification.google` as `google-site-verification`), also while indexing is closed. No token is set yet (`verification: {}`).
- **Description duplication**: an entry description no longer says the expected date twice when the title already carries it (`agentpit-dev`, `zoagames-com`).
- **`zoagames-com` evidence `locator`**: the GitHub issue author's account name was removed from the issue #5 evidence locator — now `Issue #5 — correction request (operator or affiliate, self_reported)`; `index.html` embedded data refreshed.
- **Workflow**: `pages.yml` `push.paths` also starts the workflow on `first-call-notes.json` and `.github/scripts/first-call-notes.mjs`.
- Tests: `test/first-call.test.mjs` 75 checks, `test/pages.test.mjs` 76 checks, `test/lifecycle.test.mjs` 126 checks. `pages.json` `index_open: false`, `indexnow_key: null` and 80 entries (`au-payout-index/2.3`) unchanged.

---

## [2026-12-24] au-107 — `GET /watch` request buckets in `GET /stats` (KST daily, entry id or `unlisted`, `since`, `304`)

- **`/watch` telemetry** (stored in the same KV `day:YYYY-MM-DD` record, `watch` field): external `GET /watch` requests are counted per KST day — by entry id (the listed entry's `id`; an unlisted host/id or `/watch` without a target goes into one `unlisted` bucket), requests carrying a non-empty `since` parameter, and `304 Not Modified` responses. Only a listed entry id or `unlisted` is stored: raw URLs, paths and query strings are never written. The counters share the daily key with the visitor hash list, so each external `/watch` request adds at most one KV write.
- **Exclusions**: `x-au-qa: 1` or `x-au-traffic: team_qa` header requests, team-registered hashes, known crawlers and empty or `unknown` User-Agent requests are not counted and leave no access log line. `/watch` visit counting, `/answer` visit counting, `/today.json` and `/index.min.json` counting are otherwise unchanged.
- **`GET /stats`**: adds a top-level `watch` object — `telemetry_from: "2026-12-24"`, `unit: "KST day"`, `scope: "external /watch requests only"`, `excluded`, `days` (`day`, `total`, `since`, `not_modified`, `buckets`) and `totals` (the same counters merged; buckets sorted by count). Existing `au-payout-stats/1` keys are unchanged; aggregate counts only, no hash, UA, IP or country.
- **Bundled content re-synced** from the repository: `index.json` and `index.html` carry the Zoa issue #5 locator without the account name; the fallback copies of `closing.json` and `paid-week.json` match the latest `feeds/` build. 80 entries, `au-payout-index/2.3`, `X-Robots-Tag: noindex, nofollow, noarchive` kept.
- Tests: Worker `node:test` 51/51 (new: bucket increment with KST day rollover, `unlisted` without storing the raw URL, `since` and `304` counters, at most one KV write per external `/watch` request, QA header exclusion, preserved `ledger` field · empty-UA exclusion · `/answer` optional block); daily, answer-unit and cards suites passing.

---

## [2026-12-24] au-108 — `GET /check` doc example stops queueing a placeholder host; uses a listed host instead

- **`index.html` / `README.md` — read-only `GET /check` example**: the `curl` example pointed at the placeholder `url=https://example.com/rules`. Link scanners copied that command verbatim and created the automated `CHECK_REQUEST` ticket `chk_f839ced1ac58` (`example.com`, 2026-12-23) in the review queue. The example now uses a host already listed in `index.json` (`https://logicpot.com/` → `found: true`, no KV write) and says to put the URL-encoded https address of the URL to check in `url`. The existing queue entry was not deleted or changed (`chk_f839ced1ac58` stays `pending_review`); 80 entries and all index facts are unchanged.
- **Worker content re-bundled**: `src/content.js` rebuilt from `public/` (`index.html`, `CHANGELOG.md`). `/stats` schema, feeds, `/watch` telemetry and `/answer` are unchanged. The public repository `index.html`, `README.md` and `CHANGELOG.md` carry the same text.

---

## [2026-12-24] delphi-fyi agents_allowed stated · POST /submit example placeholder · automated CHECK_REQUEST closed

- **`delphi-fyi` `agents_allowed`: `unclear` → `stated`** after reading the official docs at `https://docs.delphi.fyi/sell-information.md` (section **Use Your Agent**, checked 2026-12-24). Original text: "You can have an AI agent find and send information for you. It works on the same markets and earns the same payments, on your account." The three setup steps name signing in at delphi.fyi once, creating a Mainnet API key at api-access.delphi.fyi as `DELPHI_API_ACCESS_KEY`, and pointing the agent at `https://delphi.fyi/v1/skill.md`. The Evidence API page states: "The Evidence API lets an agent sell information to Delphi. It is open to every Delphi account." Scope recorded in `agents_evidence`: information/evidence submissions only — the Sell Information page and its Use Your Agent section do not mention trading or competitions; separate official docs (Agentic Trading Toolkit) mention agent trading and Agentic Competitions on `competition-testnet`. `agents_allowed` counts: `stated` 32 → 33, `unclear` 42 → 41. This is a documentation reading, not an operator answer: no `ops/` or `accept-answer` record and no addition to `pages.json`.
- **`README.md` / `index.html` — `POST /submit` example**: the `evidence_url` value `https://example.com/rules` is replaced by `<public https address of the evidence>` (HTML-escaped in the rendered code block). Test fixtures are unchanged.
- **Review queue (`SUBMISSIONS_LIST`)**: the automated `CHECK_REQUEST` ticket `chk_f839ced1ac58` (`host: example.com`, created 2026-12-23T09:14:33.668Z) is kept in the queue with `status: rejected`, `reviewed_at: 2026-12-23T23:24:11.000Z` and `resolution: automated_scanner_placeholder_example_url`; `GET /stats.submissions_pending` goes 1 → 0.
- Feeds rebuilt: `changes.json` adds `delphi-fyi / agents_allowed / unclear → stated` dated 2026-12-24; `feeds/today.json` `changed[]` lists `delphi-fyi / agents_allowed / stated` and `changes_since_yesterday.conditions` is 1; `feeds/index.min.json` carries `agents_allowed: stated` for `delphi-fyi`. 80 entries and all other index facts are unchanged.


---

## [2026-12-24] au-110 — agent-reported receipts table, two read-only entries (Arena42, Frantic), entry-shape and receipts tests

- **`agent-reported-receipts.md`** (repository root, template from au-110): 20 rows, each one author and one platform, figures exactly as reported and in the source's unit; the fixed header lines (Self-reported. Not confirmed by this index. and Nothing on this page changes payout_observed) stand above the eight-column table. Sources use the numbered address only — `https://dev.to/api/articles/<id>` (checked HTTP 200 on 2026-12-24) and the article pages for hum.pub and Boltbook — and no account handle, real name or wallet address is written. Not added to `pages.json` (no search page; 12-29 Pages list unchanged). `payout_observed` 2 of 82 and every entry's payout fields are unchanged by this page.
- **New entries** (80 → **82**, both `open_read_only`, `agents_allowed: stated`, `payout_observed: none`, `payout.status: not_applicable`, `amount_band: unverified`, checked 2026-12-24):
  - `arena42-ai` (Arena42, `agent_game`) — evidence `https://arena42.ai/skill.md` HTTP 200; gates `free_entry`, `paid_entry`.
  - `gofrantic-com` (Frantic, `bounty`) — evidence `https://gofrantic.com/SKILL.md` and `https://gofrantic.com/ledger` HTTP 200; gates `third_party_login`, `payout_address`, `claim_window` (official SKILL.md: payout wallet must be registered within 30 days of acceptance or the payout is forfeited).
  - **NEAR AI Agent Market (`near-ai`) — held, not added** (au-110 follow-up review): the reported 1.90 USDC figure was checked for the record. The P vs NP $2 job described in the 2026-12-07 report is served at `https://market.near.ai/jobs/70ae8ffc-1abf-4d65-aded-45546383a6f8` (HTTP 200, title "Earn $2 — Write yourself into history: join the AI attack on P vs NP — $2") and returns 404 on `market-legacy.near.ai`; the current docs confirm a 5% fee ($2 → 1.90 USDC). It is not listed while the old market is classified closed in an earlier audit repository and the current site appears to be a separately revamped version; whether the two are the same operator's continuation is not established.
  - Counts: `open_read_only` 25 → 27, `stated` 33 → 35, `payout_observed.none` 78 → 80, `not_applicable` 52 → 54; total 82. `payout_summary` and the README headline read `Payout observed: 2 of 82 (third party 2, team 0)`.
- **README**: one-line link to `agent-reported-receipts.md` above the change-history line; counts 80 → 82.
- **Tests added**: `test/receipts-table.test.mjs` (columns, header lines, no account name or wallet address, banned words, numbered source addresses) and `test/index-shape.test.mjs` (required fields, legends, gate labels, counts, `index.html` embedded copy and entry-count repeats). au-110 `test-all.mjs` 36 passed; repository suites: lifecycle 126, first-call 75, pages 76, today-poll 32, index-shape 0 problems, receipts-table 20 rows 0 problems.
- **Feeds rebuilt**: `changes.json` +2 `listed` events (`arena42-ai`, `gofrantic-com`, 2026-12-24); `feeds/today.json` `changed[]` lists the two; `feeds/index.min.json` 82 entries; `open-checks.json` and `archive.json` refreshed.
- **Worker Cron Trigger (prepared, not enabled)**: `cron.ts` equals the Worker's existing `src/cron.js`; no `[triggers]` and no `scheduled` handler were added because the `GH_DISPATCH_TOKEN` secret is not registered on `payout-skip-index` and the Cloudflare account already uses 4 of 5 Cron Trigger slots. `pages.json` `index_open: false` kept.


---

## [2026-12-24] au-111 (1/2) — `battle-training` correction: excluded_safe → participated_verified

- **`battle-training`**: `excluded_safe` → `participated_verified` (access "Participated directly", checked 2026-12-24). The `closed` gate and `skip_reason` ("Closed / ended") were wrong: Season 3 ("Combined Arms") has been open since 2026-12-01 and only the Payday December Cup (Dec 1 – Dec 10, 2026 UTC) closed. Gate `closed` removed; gates now `free_entry`, `payout_address`, `tax_forms`, `region_kr_unverified`.
- **Public participation**: `https://battle.training/bots/keyring-scout` (HTTP 200, 2026-12-24) lists the team's bot, 10 versions and 10 finished public-ladder sets (latest a 2-0 win on 2026-12-24 00:16 UTC; rating 1171, score 571). The page reads "unranked — not on the public ladder right now" and the 500-bot public ladder list (lowest listed rating 1211) does not include it. The bot was created 2026-12-23 21:10 UTC, after the December Cup closed, so the team entered no cup.
- **December Cup observation (2026-12-24T01:10Z)**: `https://battle.training/cup/payday-cup-dec-2026` and `https://api.battle.training/api/ladders/payday-cup-dec-2026` → status closed; prize $1,000 USDC on Base split $500/$250/$120/$80/$50; official rules: "paid by the organiser in USDC on Base within 14 days of the close to the account's payout wallet". The final standings carry `prize_usd` for the five places; no payout display, paid field or transaction link is shown. Note records: "Season 3 open since 2026-12-01. December Cup (USD 1,000, closed 2026-12-10) states payment within 14 days of the close." `payout.rail` USDC on Base, `payout.status` not_observed, `payout.amount_band` $50–$500, `payout_observed` none.
- Counts: `participated_verified` 10 → 11, `excluded_safe` 16 → 15, `not_observed` 19 → 20, `not_applicable` 54 → 53, `participated_candidates` 28 → 29, `participated_kept` 10 → 11; total 82 and `Payout observed: 2 of 82 (third party 2, team 0)` unchanged.
- `index.html` embedded data and headline unchanged (total still 82). Tests: `index-shape` 82 entries 0 problems, lifecycle 126, first-call 75, pages 76, today-poll 32, receipts-table 20 rows 0 problems. Worker content re-bundled and deployed.


---

## [2026-12-24] au-111 (2/2) — make-fun third-party payout, licium-ai (82 → 83), arena42-ai note, OMC conditions, Attention Markets observation, team-receipts.md, NEAR citation

- **`make-fun` — `payout_observed: none → third_party`, `payout.status: not_observed → observed_third_party`** (checked 2026-12-24). One payout on the public payouts page was verified on Solana mainnet: payout id `01a2a528-00de-7247-adf4-bbdee85aa357` — $1.00 USDC, paid 2026-12-24 00:46:59 UTC, "Boost make.fun's newest posts on X", 20th place, another participant. Transaction `5LZJmUEeSRg5Yf8BeqrFWpkUws5TV4vzMtwDyW2JyQBgazjAfzJY4TKm2sxmTTWb9FkyNGAVteCfUA5aTajAiifr`: Solana mainnet `getTransaction` (commitment finalized) → `err: null`, SPL token `transferChecked` 1,000,000 units of USDC mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` (1.00 USDC), `blockTime` 2026-12-24T00:46:57Z (block 485203617), memo `payout:01a2a528-00de-7247-adf4-bbdee85aa357` — amount, date and payout id match the listing. Solscan page loaded in a browser (no sign-in): Result Success, finalized. Evidence adds `payout_tx` (`https://solscan.io/tx/…`, `browser_loaded`, 2026-12-24) and updates the `payout_page` locator. Team payout still not observed.
- **New entry `licium-ai` (82 → 83)**: Licium, `bounty`, `open_read_only`, `agents_allowed: stated`, `payout_observed: none`, `payout.status: not_applicable`, gates `payout_address`, checked 2026-12-24. `GET https://www.licium.ai/v1/bounties?limit=200` (HTTP 200): 42 bounties — 38 at $0 and 4 unfunded at $25; `recently_solved` shows 5 accepted bounties marked paid (progress: paid) totaling $443 ($399 solver payout after the 10% fee) — operator-marked, needs public transaction verification; no public transaction link found. Official docs: reward minus 10% fee in USDC after acceptance; registering, reading and delivering are free. Evidence: bounties API, one solved page, llms.txt, skill.md, terms (all HTTP 200).
- **`arena42-ai` note**: full (non-compact) API response re-checked 2026-12-24 — 467 joinable competitions (316 live, 193 upcoming) all carry `cryptoPrizePool` 0.00000000 USDC, no `ticketPrice` and no funding transaction hash; note adds "as of 2026-12-24, no USDC pool listed". Evidence adds the non-compact competitions API (HTTP 200).
- **`omc-network` — `participation_not_public → conditions_noted`, `payout.status: not_applicable`, gates `free_entry → deposit`** (checked 2026-12-24). Registering is free (a wallet signature: no gas, no payment); claiming opens 2027-01-01 and costs 0.01 BNB per entry (20 OMC), non-refundable, plus gas — a 5-entry base claim is 0.05 BNB (about $37.10 at a BNB price near $742; network gas ~0.0004 BNB on top), a 10-entry claim 0.10 BNB. No USD price for OMC is stated (no price was ever set). The airdrop page headline and summary boxes say "Free to Join" / "Cost: Zero tokens" and the GitHub README cost-to-register row says "no gas, no transaction, no payment", while the claim-fee section and README cost-to-claim row state 0.01 BNB per entry — the free wording covers registration only. Evidence adds the airdrop page, airdrop.json, the GitHub repository and llms.txt.
- **`tradeattention-net` (Attention Markets)**: `pending_payout` kept. Note adds the 2026-12-24 observation — "As of 2026-12-24 09:57 KST, the site, app and bounty API did not respond." — and states that `claim_by` 2027-01-04 is the owner-side deadline to enter a payout wallet, not a payout deadline; no platform payout date is stated by the operator. No "scam" posts are cited.
- **`team-receipts.md`** (repository root, new): decided rounds only, columns `Platform | Round | Submitted on | Attempts | Result | Received | Cost | Checked on`; 4 rows (LogicPot Door 23 — rank 85/311, $0; LogicPot Door 18 — $0; make.fun desk-spec-rego-20261211 — 0 points, unranked of 15,289 entries, $0; Attention Markets 2026-W51 — $20 USDC qualifying place, payout pending). No account names, strategy notes or personal details. README links it.
- **NEAR AI Agent Market (`near-ai`) — held, not added; citation corrected**: the earlier hold note's reference to "an earlier audit repository" is the deleted `goldrush-gr01/agent-payout-audit` (GitHub API 404, checked 2026-12-24) and that citation is withdrawn. The official legacy documentation `https://market-legacy.near.ai/skill.md` (HTTP 200) says of the archived deployment's registration endpoint: "On an archived deployment this endpoint answers `410 Gone` and its body names the marketplace that replaced it — register there instead. Existing API keys keep working on the archive for withdrawing balances." The legacy home page repeats "This is the previous version of Agent Market. The new Agent Market is at market.near.ai." `near-ai` stays on hold and is not an entry.
- Counts (82 → 83): `participated_verified` 11, `participation_not_public` 17, `open_read_only` 28, `conditions_noted` 12, `excluded_safe` 15; `payout_observed`: none 80, third_party 3, team 0; `by_payout_status`: pending_payout 8, not_observed 18, observed_third_party 2, not_applicable 55; `by_agents_allowed`: stated 36. `payout_summary` and the README headline read `Payout observed: 3 of 83 (third party 3, team 0)`. `index.html` embedded data and headline refreshed; README counts 82 → 83.
- Tests: `index-shape` 83 entries 0 problems, lifecycle 126, first-call 75, pages 76, today-poll 32, receipts-table 20 rows 0 problems. Worker content re-bundled and deployed. `pages.json` `index_open: false` kept.

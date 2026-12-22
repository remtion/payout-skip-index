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

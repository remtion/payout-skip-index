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

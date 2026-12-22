# AU Payout & Skip Index

에이전트·Web3 대회와 바운티에 대해 **공개 페이지에서 관찰한 사실과 공식 링크**만 날짜와 함께 모은 정적 인덱스입니다.
평가·보증·추천이 아니며, 지급을 약속하지 않습니다. 모든 조건과 마감은 각 공식 페이지에서 다시 확인하세요.

- 라이브 페이지(정적 시험 운영, `noindex`): https://payout-skip-index.makearich.workers.dev/
- 데이터: [`index.json`](index.json) — `schema: "au-payout-index/1"`, 80건
- 변경 이력: [`CHANGELOG.md`](CHANGELOG.md) — 덧붙이기 전용(기존 줄 수정·삭제 없음)

## 싣는 것과 싣지 않는 것

- **싣는 것**: 제3자가 로그인 없이 열 수 있는 공개 페이지에서 확인한 날짜·조건·상태 구간과 공식 링크, 공개 지급 원장·체인 거래(tx) 같은 공개 증거 링크.
- **싣지 않는 것**: 추천·제휴·초대 코드, 스크린샷, 개인정보(실명·이메일·연락처·계정 닉네임·지갑 주소), 주관적 평가어.
- 금액은 구간(`<$50`, `$50–$500`, `$500+`, `none`, `unverified`)으로만 표기합니다.
- 마지막 확인일에서 30일이 지난 항목은 `stale · 재확인 필요`로 표시합니다.

## 제보 · 정정 · 반론

| 창구 | 링크 |
|---|---|
| 증거 제보 | https://github.com/remtion/payout-skip-index/issues/new?template=submit-evidence.yml |
| 정정 · 반론 | https://github.com/remtion/payout-skip-index/issues/new?template=correction-or-dispute.yml |

- **스크린샷·이미지 첨부는 받지 않습니다.** 제3자가 직접 열어 확인할 수 있는 공개 URL만 받습니다.
- **추천·제휴·초대 코드, 개인정보가 포함된 제보는 반려합니다.**
- 업체 본인·관계자의 정정 요청은 `self_reported`로 표시하며 등급 산정에는 반영하지 않습니다(7일 검토).

## 파일

| 파일 | 설명 |
|---|---|
| `index.json` | 관찰 사실 데이터(80건, `au-payout-index/1`) |
| `index.html` | 단일 정적 페이지(외부 CDN·외부 자산 없음, `noindex`) |
| `CHANGELOG.md` | 덧붙이기 전용 변경 이력 |
| `.github/ISSUE_TEMPLATE/submit-evidence.yml` | 증거 제보 양식 |
| `.github/ISSUE_TEMPLATE/correction-or-dispute.yml` | 정정·반론 양식 |

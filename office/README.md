# 김지완 AI 오피스 · 공개판 (`/office/`)

`https://kimgemji.github.io/office/` — 정적 페이지 하나로 동작하는 개인 업무 공간입니다.
외부 라이브러리·CDN·분석 도구는 쓰지 않고, 빌드 과정도 없습니다.

## 공개판에 담긴 것 / 담지 않은 것

- 이 폴더는 **금액과 개인 일정을 가린 공개판**입니다. 수익 금액, 포인트 잔액, 개별 프로젝트·일정의 기관명과 상세는 들어 있지 않습니다.
- **방 채팅 기록(`office/rooms/*.json`)은 이 저장소에 없습니다.** 비공개 저장소 `kimgemji/Hub` 에만 있고,
  지완 님이 **⚙️ 연결** 탭에서 GitHub 토큰(Fine-grained PAT, `kimgemji/Hub` · Contents: Read and write)을 넣었을 때만
  이 브라우저가 GitHub API 로 직접 읽고 씁니다.
- 실제 내역도 같은 방식입니다. 연결하면 비공개 Hub의 `office/assets/data.js` · `office/rooms/` · `notes/` · `orders/` · `results/` 를 읽어 화면을 채웁니다.
- 토큰은 그 브라우저의 `localStorage`(`jiwan-office-gh-token`)에만 저장되고 `api.github.com` 외에는 전송되지 않습니다. `연결 해제`를 누르면 즉시 지워집니다.

## 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 뼈대 (탭 8개: 맵·회의실·대시보드·대표·캘린더·수익원장·FreeRun·연결) · CSP 로 전송 대상을 api.github.com 으로 제한 |
| `assets/app.css` | 크림/아이보리 디자인, 반응형 |
| `assets/data.js` | 공개용 가림 스냅샷 (금액 `null` → `***` 표시, 대화는 안내 문구만) |
| `assets/app.js` | 화면 렌더링, Hub 데이터 읽기, 방 채팅(멘션 포함) 읽기/커밋 |
| `assets/orders-board.js` | 🧑‍💼 대표 탭 — 토큰이 있을 때만 비공개 Hub 의 `orders/`·`orders/status/`·`results/` 를 읽어 그림 (이 파일에는 데이터 없음) |

## 🚀 FreeRun 30단 (공개판에 담긴 것)

- 이 폴더의 FreeRun 탭은 **모델 이름·순위·일일 한도·티어**만 들어 있는 정적 상태판입니다(`assets/data.js` 의 `freerun`).
  실행 기록·지시문·오더 내용은 공개 저장소에 넣지 않습니다.
- 러너를 아직 돌리지 않은 상태라 30칸은 모두 `미확인`으로 표시됩니다.
- ⚙️ 연결 탭에서 토큰을 넣으면 브라우저가 비공개 Hub 의 `office/data/freerun-status.json` 을 직접 읽어
  실제 오늘 사용량·소진(✕) 상태로 다시 그립니다. (토큰은 그 브라우저에만 저장)
- 지시를 오더로 보내는 버튼도 토큰이 있을 때만 동작하며, 커밋 대상은 항상 비공개 Hub 의 `orders/` 입니다.

## 🧑‍💼 대표 탭 (공개판에 담긴 것)

- 공개판에는 **오더·상태·결과 내용이 하나도 없습니다.** 토큰이 없으면 "Hub 연결 후에 보입니다" 안내만 나옵니다.
- 토큰을 넣으면 브라우저가 비공개 Hub 를 직접 읽어 오더 상태 수·직원별 진행·결과 링크·실패 원인·재시도를 그립니다.
- 코드 원본은 비공개 Hub 의 `office/`, 복사는 `automation/office-deploy/publish_public.py` (검사 통과 시에만).

## 회의실 채팅 (v2)

- 방마다 `office/rooms/{방}.json` (비공개 Hub) 을 읽어 대화를 채우고, `전송 (Hub)`/Enter 로 그 파일에 append 커밋합니다.
- 토큰이 없으면 **가림 스냅샷 + 연결 안내**만 보입니다. 보낸 글은 이 브라우저에만 남고 Hub에는 쓰지 않습니다.
- 입력창 위 `@김지` `@금지` `@GPT` `@브이` `@수리사` 칩으로 멘션을 넣으면 `kind:"order"` 로 저장되고
  `orders/` 에 `Assignee:` 지정 오더가 함께 커밋됩니다.
- 형식과 운영 규칙은 비공개 저장소의 `office/rooms/README.md` 를 봅니다.

## 주의

- 이 저장소는 공개되어 있습니다. 여기에 실제 금액·계좌·휴대폰·상세주소·사내 정보, 그리고 대화 기록을 올리지 마세요.
- 오피스 코드의 원본은 비공개 저장소 `kimgemji/Hub` 의 `office/` 에 있습니다.

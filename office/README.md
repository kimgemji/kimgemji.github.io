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
| `index.html` | 화면 뼈대 (탭 6개: 맵·회의실·대시보드·캘린더·수익원장·연결) |
| `assets/app.css` | 크림/아이보리 디자인, 반응형 |
| `assets/data.js` | 공개용 가림 스냅샷 (금액 `null` → `***` 표시, 대화는 안내 문구만) |
| `assets/app.js` | 화면 렌더링, Hub 데이터 읽기, 방 채팅(멘션 포함) 읽기/커밋 |

## 회의실 채팅 (v2)

- 방마다 `office/rooms/{방}.json` (비공개 Hub) 을 읽어 대화를 채우고, `전송 (Hub)`/Enter 로 그 파일에 append 커밋합니다.
- 토큰이 없으면 **가림 스냅샷 + 연결 안내**만 보입니다. 보낸 글은 이 브라우저에만 남고 Hub에는 쓰지 않습니다.
- 입력창 위 `@김지` `@금지` `@GPT` `@수리사` 칩으로 멘션을 넣으면 `kind:"order"` 로 저장되고
  `orders/` 에 `Assignee:` 지정 오더가 함께 커밋됩니다.
- 형식과 운영 규칙은 비공개 저장소의 `office/rooms/README.md` 를 봅니다.

## 주의

- 이 저장소는 공개되어 있습니다. 여기에 실제 금액·계좌·휴대폰·상세주소·사내 정보, 그리고 대화 기록을 올리지 마세요.
- 오피스 코드의 원본은 비공개 저장소 `kimgemji/Hub` 의 `office/` 에 있습니다.

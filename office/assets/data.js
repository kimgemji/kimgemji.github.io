/* 김지완 AI 오피스 — 공개용 스냅샷 (금액·개인 일정 마스킹)
 * 이 파일은 공개 페이지에 실리는 기본값입니다. 실제 수익 금액·포인트 잔액·
 * 개별 프로젝트/일정 상세는 들어 있지 않습니다.
 *
 * 실제 값은 지완 님이 ⚙️ 연결 탭에서 GitHub 토큰을 넣었을 때,
 * 브라우저가 비공개 저장소 kimgemji/Hub 의 office/assets/data.js 를
 * 직접 읽어 이 객체를 교체하면서 나타납니다.
 */
window.OFFICE_DATA = {
  meta: {
    builtAt: "2026-11-30 16:48 KST",
    repo: "kimgemji/Hub",
    branch: "main",
    owner: "김지완",
    appName: "김지완 AI 오피스",
    masked: true
  },

  summary: {
    total: null,           // 누적 확정 수익 — 연결 후 표시
    today: null,
    todayPoints: null,
    todayFee: null,
    pending: null,
    paid: null,
    ledgerRows: null,
    submittedToday: null,
    snapshot: "11/30 16:48"
  },

  platforms: [
    {
      id: "panel-a",
      name: "설문 패널 A",
      emoji: "📊",
      balance: "🔒 비공개",
      confirmed: null,
      note: "잔액·확정 수익은 연결 후 표시됩니다",
      state: "비공개",
      stateTone: "muted"
    },
    {
      id: "panel-b",
      name: "설문 패널 B",
      emoji: "🍯",
      balance: "🔒 비공개",
      confirmed: null,
      note: "포인트 적립·전환 단위는 연결 후 표시됩니다",
      state: "비공개",
      stateTone: "muted"
    },
    {
      id: "panel-c",
      name: "설문 패널 C",
      emoji: "🔗",
      balance: "🔒 비공개",
      confirmed: null,
      note: "로그인·세션 상태는 연결 후 표시됩니다",
      state: "비공개",
      stateTone: "muted"
    },
    {
      id: "public-research",
      name: "공공·기관 조사",
      emoji: "🏦",
      balance: "🔒 비공개",
      confirmed: null,
      note: "지급 예정 여부는 연결 후 표시됩니다",
      state: "비공개",
      stateTone: "muted"
    }
  ],

  share: [
    { label: "설문 패널 A", value: null },
    { label: "설문 패널 B", value: null },
    { label: "설문 패널 C", value: null },
    { label: "공공·기관 조사", value: null },
    { label: "기타", value: null }
  ],

  ledger: [
    { date: "11-30", platform: "설문 패널 A", activity: "설문 완주 보상", delta: null, total: null, tone: "ok" },
    { date: "11-30", platform: "설문 패널 B", activity: "스크린아웃 보상", delta: null, total: null, tone: "ok" },
    { date: "11-30", platform: "설문 패널 C", activity: "참여 인원 초과 보상", delta: null, total: null, tone: "ok" },
    { date: "11-29", platform: "공공·기관 조사", activity: "사례금 지급 예정 확인", delta: null, total: null, tone: "wait" },
    { date: "11-29", platform: "설문 패널 A", activity: "일상 조사 완주", delta: null, total: null, tone: "ok" }
  ],

  projects: [
    {
      no: "01",
      name: "앱테크 · 설문 루틴",
      emoji: "🧾",
      status: "진행중",
      tone: "ok",
      desc: "설문 패널과 공공 이벤트를 하루 정해진 시간에 도는 루틴으로 운영합니다. 금액은 연결 후 표시됩니다.",
      next: "🔒 비공개 (Hub 연결 시 표시)",
      amount: "🔒"
    },
    {
      no: "02",
      name: "디자인 요소 판매",
      emoji: "🎨",
      status: "심사 대기",
      tone: "wait",
      desc: "온라인 마켓에 올린 디자인 요소의 심사·정산 상태를 관리합니다.",
      next: "🔒 비공개 (Hub 연결 시 표시)",
      amount: "🔒"
    },
    {
      no: "03",
      name: "글로벌 조사 수익화",
      emoji: "🌎",
      status: "대기",
      tone: "warn",
      desc: "해외 조사 플랫폼에서 달러로 정산받는 루트를 준비합니다. 본인인증 등 일부 단계는 지완 님이 직접 합니다.",
      next: "🔒 비공개 (Hub 연결 시 표시)",
      amount: "🔒"
    },
    {
      no: "04",
      name: "콘텐츠 큐레이션",
      emoji: "🏪",
      status: "준비",
      tone: "todo",
      desc: "생활 정보·신상품을 모아 보여 주는 콘텐츠. 사내 정보·미공개 자료는 게시하지 않는 조건입니다.",
      next: "🔒 비공개 (Hub 연결 시 표시)",
      amount: "🔒"
    },
    {
      no: "05",
      name: "공모전 · 제안",
      emoji: "🏆",
      status: "준비",
      tone: "todo",
      desc: "참가 가능한 공모전을 조사하고 제안서 초안까지 만들어 둡니다. 접수·서명은 지완 님이 직접 합니다.",
      next: "🔒 비공개 (Hub 연결 시 표시)",
      amount: "🔒"
    }
  ],

  extraPipelines: [
    { name: "전자책 출판", state: "🔒 비공개" },
    { name: "디지털 스토어", state: "🔒 비공개" },
    { name: "지역 지원 사업", state: "🔒 비공개" }
  ],

  calendar: [
    { date: "2026-12-01", tag: "발표", tone: "wait", title: "당첨 발표 확인", short: "발표 확인", detail: "발표일은 주최 측 사정으로 미뤄질 수 있어 다음 날 10:00에 한 번 더 확인합니다." },
    { date: "2026-12-04", tag: "발표", tone: "wait", title: "심사 결과 확인", short: "심사 결과", detail: "심사가 끝나면 슬롯이 비어 다음 업로드가 가능해집니다." },
    { date: "2026-12-06", tag: "자동", tone: "ok", title: "예약 작업 실행", short: "자동 실행", detail: "예약된 작업이 정해진 시각에 돌아가고 결과는 채팅으로 옵니다." },
    { date: "2026-12-06", tag: "마감", tone: "alert", title: "신청 마감", short: "신청 마감", detail: "접수에 서명·팀 구성이 필요한 건은 지완 님 손이 필요합니다." },
    { date: "2026-12-20", tag: "입금", tone: "ok", title: "사례금 입금 예정", short: "입금 예정", detail: "통장에 실제로 들어온 것을 확인한 뒤 원장에 적습니다." },
    { date: "2026-12-31", tag: "마감", tone: "alert", title: "지원 사업 접수 마감", short: "접수 마감", detail: "방문·이메일 접수만 가능한 건이라 일정을 미리 잡아 둡니다." }
  ],

  rooms: [
    {
      id: "kimji",
      name: "김지방",
      emoji: "🐣",
      people: 1,
      role: "지완 님 전용 피클 · 실행과 기록",
      desc: "설문·앱테크 실행, 원장 기록, 공공 설문 응모까지 실제로 손을 움직이는 방입니다.",
      on: "ON · 실행중",
      tag: "PICKLE",
      seed: [
        {
          who: "김지",
          tag: "PICKLE",
          time: "",
          tone: "hub",
          text: "여기는 공개용 화면입니다. 오늘의 적립·잔액·일정은 ⚙️ 연결 탭에서 토큰을 넣으면 이 브라우저가 비공개 Hub에서 직접 읽어 와 채웁니다."
        },
        {
          who: "김지",
          tag: "PICKLE",
          time: "",
          tone: "note",
          text: "금액과 개인 일정은 공개 페이지에 남기지 않습니다. 연결하지 않은 상태에서는 ***처럼 가려진 값만 보입니다."
        },
        {
          who: "김지",
          tag: "PICKLE",
          time: "",
          tone: "note",
          text: "연결하면 이 방에서 바로 말을 걸 수 있습니다. 보낸 말은 비공개 Hub의 office/rooms/kimji.json 에 쌓이고, @김지 처럼 태그하면 담당자 오더가 orders/ 에 함께 남습니다."
        }
      ]
    },
    {
      id: "geumji",
      name: "금지방",
      emoji: "🖥️",
      people: 1,
      role: "데스크톱 PC · 주문서와 문서",
      desc: "주문서를 내리고 결과 파일을 받는 방입니다. orders/ → results/ 흐름을 그대로 보여 줍니다.",
      on: "ON · 대기",
      tag: "DESKTOP",
      seed: [
        {
          who: "금지",
          tag: "DESKTOP",
          time: "",
          tone: "hub",
          text: "주문서를 내리면 결과 파일이 results/ 로 돌아옵니다. 연결 전에는 파일 목록도 가려 둡니다."
        },
        {
          who: "금지",
          tag: "DESKTOP",
          time: "",
          tone: "note",
          text: "연결되지 않은 값을 연결된 것처럼 보여 주지 않습니다. 상단 배지가 '공개용'이면 가려진 스냅샷이라는 뜻입니다."
        }
      ]
    },
    {
      id: "gpt",
      name: "GPT방",
      emoji: "🤖",
      people: 1,
      role: "ChatGPT 총괄 · 설계와 검토",
      desc: "수익 구조 설계, 승인 정책, 문서 검토를 맡는 방입니다.",
      on: "ON · 검토",
      tag: "GPT",
      seed: [
        {
          who: "GPT",
          tag: "GPT",
          time: "",
          tone: "hub",
          text: "여러 파이프라인을 한 장으로 정리해 두었습니다. 금액·기관명은 이 공개 화면에서는 뺐습니다."
        },
        {
          who: "GPT",
          tag: "GPT",
          time: "",
          tone: "note",
          text: "승인 정책 — 외부 게시, 결제, 구매, 계정 변경, 개인정보 제출은 지완 님 승인 전에는 실행하지 않습니다."
        }
      ]
    },
    {
      id: "v",
      name: "브이방",
      emoji: "🅥",
      people: 1,
      role: "브이 AI 앱 · 오더 받는 자리",
      desc: "브이 AI 앱이 들어오는 방입니다. @브이 로 지시하면 담당자 오더가 남고, 결과는 이 방에 남깁니다.",
      on: "ON · 연결 대기",
      tag: "V",
      seed: [
        {
          who: "수리사",
          tag: "FIX",
          time: "",
          tone: "hub",
          text: "브이방입니다. 브이 AI 앱이 들어올 자리이고, 연결하기 전에는 연결 방법 안내만 보입니다."
        },
        {
          who: "수리사",
          tag: "FIX",
          time: "",
          tone: "note",
          text: "연결하면 이 방에서 @브이 로 지시할 수 있고, 보낸 글은 비공개 Hub의 office/rooms/v.json 에 쌓입니다. 연결 방법은 비공개 Hub의 outbox/2026-11-30-v-ai-connection-guide.md 에 정리해 두었습니다."
        }
      ]
    },
    {
      id: "repair",
      name: "수리방",
      emoji: "🔧",
      people: 1,
      role: "오피스 버그 · 불편 · 개선 요청",
      desc: "이 오피스에서 안 되는 것, 불편한 것, 바꾸고 싶은 것을 적는 방입니다.",
      on: "ON · 대기",
      tag: "FIX",
      seed: [
        {
          who: "수리사",
          tag: "FIX",
          time: "",
          tone: "hub",
          text: "🔧 수리방입니다. 버그·불편한 점·개선 아이디어를 적어 주세요. 확인해서 코드 고치고 테스트 돌려 반영합니다."
        },
        {
          who: "수리사",
          tag: "FIX",
          time: "",
          tone: "note",
          text: "이 버전은 두 가지로 돌아갑니다. ① 토큰 없이 보이는 가림 스냅샷 ② GitHub 토큰을 넣으면 비공개 Hub의 실제 내역을 읽고 커밋. 토큰은 이 브라우저에만 저장됩니다."
        },
        {
          who: "수리사",
          tag: "FIX",
          time: "",
          tone: "ok",
          text: "회의실을 양방향 채팅으로 바꿨습니다. 방마다 office/rooms/{방}.json 으로 나눠 저장하고, 보낼 때 SHA가 어긋나면 최신 파일을 다시 받아 합친 뒤 재시도합니다. @김지·@금지·@GPT·@수리사 칩으로 멘션을 넣으면 오더로 분류되어 orders/ 에 담당자 지정 오더까지 남습니다."
        }
      ]
    },
    {
      id: "assembly",
      name: "대회의실",
      emoji: "🏛️",
      people: 2,
      role: "전체 회의 · 이번 주 결정",
      desc: "김지·금지·GPT가 한자리에 모여 이번 주 결정과 보류 사항을 정리하는 방입니다.",
      on: "ON · 2명",
      tag: "ALL",
      seed: [
        {
          who: "금지",
          tag: "DESKTOP",
          time: "",
          tone: "hub",
          text: "이번 주 결정은 연결 후 이 방에 실제 기록으로 채워집니다."
        },
        {
          who: "GPT",
          tag: "GPT",
          time: "",
          tone: "note",
          text: "공개 페이지에는 결정의 내용이 아니라 방의 구조만 보이도록 했습니다."
        }
      ]
    },
    {
      id: "lounge",
      name: "라운지",
      emoji: "☕",
      people: 1,
      role: "잡담 · 아이디어 · 접어 둔 메모",
      desc: "정식 오더가 아니어도 되는 생각을 놓아 두는 방입니다. 나중에 대회의실 안건으로 올릴 수 있습니다.",
      on: "ON · 1명",
      tag: "IDEA",
      seed: [
        {
          who: "김지",
          tag: "PICKLE",
          time: "",
          tone: "hub",
          text: "아이디어는 여기에 놓아 두고, 실제 실행은 김지방에서 오더로 넘깁니다."
        }
      ]
    },
    {
      id: "news",
      name: "소식통",
      emoji: "📣",
      people: 1,
      role: "공공 설문 · 발표 · 마감 소식",
      desc: "오늘 마감과 발표일이 몰린 공공 이벤트를 모아 두는 방입니다. 확인 결과는 김지방으로 넘깁니다.",
      on: "ON · 1명",
      tag: "NEWS",
      seed: [
        {
          who: "김지",
          tag: "PICKLE",
          time: "",
          tone: "note",
          text: "오늘 마감·발표 소식은 연결 후 이 방에 실제 목록으로 채워집니다. 공개 화면에는 남기지 않습니다."
        }
      ]
    }
  ],

  hubFilesLocked: true,
  hubFiles: {
    "office/rooms": [],
    notes: [],
    orders: [],
    results: []
  },

  /* FREERUN:BEGIN — automation/office-freerun/sync_ui.py 가 만든 구역. 손으로 고치지 마세요. */
  freerun: {"source": "seed", "day": "2026-11-30", "generatedAt": "2026-11-30 18:07", "modes": [{"id": "auto", "label": "전체 1→30", "short": "전체", "emoji": "🧠", "cli": "freerun \"지시\"", "use": "어려운 코딩·설계", "startRank": 1, "fallback": true}, {"id": "free", "label": "무료 풀 5→30", "short": "무료 풀", "emoji": "🟢", "cli": "freerun --tier free \"지시\"", "use": "테스트·단순 요약", "startRank": 5, "fallback": true}, {"id": "fixed", "label": "모델 고정", "short": "고정", "emoji": "📌", "cli": "freerun -m <모델ID> \"지시\"", "use": "특정 모델만 단독 실행", "startRank": null, "fallback": false}], "tiers": [{"id": "brain", "label": "최상위 고지능", "emoji": "🧠", "from": 1, "to": 4, "note": "계정 쿼터 · --tier free 로 실행하면 이 4단은 건너뜁니다"}, {"id": "free", "label": "무료 에이전트 풀", "emoji": "🟢", "from": 5, "to": 18, "note": "핵심 무제한(∞) + 대용량 모델 · 평상시 주력"}, {"id": "backup", "label": "경량·백업 풀", "emoji": "🧰", "from": 19, "to": 30, "note": "한도가 작은 모델 · 위쪽이 다 막혔을 때만"}], "policy": {"rlThreshold": 2, "resetAt": "00:00", "resetTz": "Asia/Seoul", "timeoutSec": 900, "notes": ["429·resource_exhausted·cap 도달 → 즉시 다음 순위 폴백", "연속 오류 임계치(rl_threshold)를 넘긴 슬롯은 그날 소진(✕)으로 기록 → 다음 호출부턴 대기 없이 건너뜀", "KST 00:00이 지나면 일일 카운터와 소진 상태를 전부 0으로 되돌림"]}, "routing": {"rule": "피클 비서는 KDP·Gumroad·DesignHub·설문을 맡고, 코딩·자동화·편의점·스크립트는 데스크톱 김지 + FreeRun 30단이 맡는다.", "flow": "오피스에서 지시 → orders/YYYY-MM-DD-freerun-*.md (Route: freerun) → 데스크톱 러너가 집어 감 → 순위대로 시도 → results/ + office/data/freerun-status.json", "lanes": [{"id": "pickle", "label": "피클 비서", "tag": "PICKLE", "where": "Pickle 앱 (이 오피스의 회의실·notes·results)", "owns": ["Amazon KDP", "Gumroad", "디자인허브 SVG", "설문·공공 이벤트", "원장·보고 동기화"], "not": ["코딩", "자동화 스크립트", "편의점 업무 자료", "배포"], "engine": "없음 (대화·문서·조사·기록)"}, {"id": "desktop", "label": "데스크톱 김지", "tag": "DESKTOP", "where": "지완 님 PC (dual-code-ui 창 + bin/freerun)", "owns": ["코딩", "자동화", "편의점 업무 스크립트", "빌드·테스트·배포"], "not": ["KDP·Gumroad 업로드", "설문 응답", "계정·결제"], "engine": "FreeRun 30단 순차 폴백 (bin/freerun)"}]}, "slots": [{"rank": 1, "id": "agy/gemini-4-hydrogen-high", "tier": "brain", "limit": "계정 쿼터", "dailyLimit": null, "unlimited": false, "note": "실패/429 시 당일 자동 스킵"}, {"rank": 2, "id": "agy/claude-sonnet-4-6", "tier": "brain", "limit": "계정 쿼터", "dailyLimit": null, "unlimited": false, "note": "실패/429 시 당일 자동 스킵"}, {"rank": 3, "id": "codex/gpt-6-luna", "tier": "brain", "limit": "계정 쿼터", "dailyLimit": null, "unlimited": false, "note": "ChatGPT 무료 CLI"}, {"rank": 4, "id": "google/gemini-4-hydrogen", "tier": "brain", "limit": "20회/일", "dailyLimit": 20, "unlimited": false, "note": "키 로테이션 지원"}, {"rank": 5, "id": "numes/moonshotai/kimi-k3.1-pro:free", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 6, "id": "nvidia/moonshotai/kimi-k3.1-pro", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 7, "id": "opencode/deepseek-v4.1-flash-free", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 8, "id": "numes/deepseek/deepseek-v4.1-flash:free", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 9, "id": "nvidia/mistralai/mistral-large-4-1t-a52b", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 10, "id": "requesty/nvidia/nemotron-3-ultra-550b-a55b", "tier": "free", "limit": "70회/일", "dailyLimit": 70, "unlimited": false, "note": ""}, {"rank": 11, "id": "kilo/nvidia/nemotron-3-ultra-550b-a55b:free", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 12, "id": "nvidia/nvidia/nemotron-3-ultra-550b-a55b", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 13, "id": "openrouter/nvidia/nemotron-3-ultra-550b-a55b:free", "tier": "free", "limit": "50회/일", "dailyLimit": 50, "unlimited": false, "note": ""}, {"rank": 14, "id": "cohere/command-a-plus-05-2026", "tier": "free", "limit": "12회/일", "dailyLimit": 12, "unlimited": false, "note": ""}, {"rank": 15, "id": "aihubmix/coding-glm-5.4-free", "tier": "free", "limit": "10회/일", "dailyLimit": 10, "unlimited": false, "note": ""}, {"rank": 16, "id": "aihubmix/coding-glm-5.3-free", "tier": "free", "limit": "10회/일", "dailyLimit": 10, "unlimited": false, "note": ""}, {"rank": 17, "id": "nvidia/z-ai/glm-5.3-flash", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 18, "id": "numes/z-ai/glm-5.3-flash:free", "tier": "free", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 19, "id": "google/gemini-3.8-flash", "tier": "backup", "limit": "20회/일", "dailyLimit": 20, "unlimited": false, "note": ""}, {"rank": 20, "id": "requesty/gemma-4-31b-it", "tier": "backup", "limit": "40회/일", "dailyLimit": 40, "unlimited": false, "note": ""}, {"rank": 21, "id": "requesty/nemotron-3-nano-30b", "tier": "backup", "limit": "40회/일", "dailyLimit": 40, "unlimited": false, "note": ""}, {"rank": 22, "id": "cloudflare/gpt-oss-120b", "tier": "backup", "limit": "4회/일", "dailyLimit": 4, "unlimited": false, "note": ""}, {"rank": 23, "id": "nvidia/minimax-m3.1-flash", "tier": "backup", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 24, "id": "kilo/nemotron-3.5-lightning", "tier": "backup", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": ""}, {"rank": 25, "id": "openrouter/nemotron-3.5-lightning", "tier": "backup", "limit": "50회/일", "dailyLimit": 50, "unlimited": false, "note": ""}, {"rank": 26, "id": "cohere/command-a", "tier": "backup", "limit": "8회/일", "dailyLimit": 8, "unlimited": false, "note": ""}, {"rank": 27, "id": "cohere/command-a-reasoning", "tier": "backup", "limit": "8회/일", "dailyLimit": 8, "unlimited": false, "note": ""}, {"rank": 28, "id": "zai/glm-4.5-flash", "tier": "backup", "limit": "30회/일", "dailyLimit": 30, "unlimited": false, "note": ""}, {"rank": 29, "id": "zai/glm-4.7-flash", "tier": "backup", "limit": "20회/일", "dailyLimit": 20, "unlimited": false, "note": ""}, {"rank": 30, "id": "exaone/k-exaone_v2.5", "tier": "backup", "limit": "∞", "dailyLimit": null, "unlimited": true, "note": "최후 백업"}], "status": {"1": "unknown", "2": "unknown", "3": "unknown", "4": "unknown", "5": "unknown", "6": "unknown", "7": "unknown", "8": "unknown", "9": "unknown", "10": "unknown", "11": "unknown", "12": "unknown", "13": "unknown", "14": "unknown", "15": "unknown", "16": "unknown", "17": "unknown", "18": "unknown", "19": "unknown", "20": "unknown", "21": "unknown", "22": "unknown", "23": "unknown", "24": "unknown", "25": "unknown", "26": "unknown", "27": "unknown", "28": "unknown", "29": "unknown", "30": "unknown"}, "used": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0, "7": 0, "8": 0, "9": 0, "10": 0, "11": 0, "12": 0, "13": 0, "14": 0, "15": 0, "16": 0, "17": 0, "18": 0, "19": 0, "20": 0, "21": 0, "22": 0, "23": 0, "24": 0, "25": 0, "26": 0, "27": 0, "28": 0, "29": 0, "30": 0}, "lastRun": null, "totals": {"total": 30, "exhausted": 0, "ready": 0, "idle": 0, "used": 0, "unknown": 30}, "note": "데스크톱 러너를 아직 돌리지 않았습니다. `python automation/office-freerun/run_order.py --status-only` 한 번이면 여기에 실제 상태가 찍힙니다."},
  /* FREERUN:END */
};

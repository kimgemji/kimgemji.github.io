/* ── AI 오피스 · app.js (공개 배포판) ──────────────────
   · 토큰 없음 : 금액을 가린 스냅샷(data.js)으로 모든 화면 동작
   · 토큰 있음 : 비공개 Hub 의 office/assets/data.js 를 읽어 실제 값으로 다시 그리고,
                 office/rooms/{roomId}.json 으로 방 채팅을 주고받는다.
   · @김지 처럼 멘션을 넣으면 kind:"order" 로 저장하고 orders/ 에 담당자 오더를 함께 커밋
   · 토큰은 기본 sessionStorage(이 탭만), "이 브라우저에 기억"을 켤 때만 localStorage. api.github.com 외에는 보내지 않는다 (CSP connect-src 로 강제).
   · 원본은 비공개 kimgemji/Hub 의 office/ — automation/office-deploy/publish_public.py 로 복사.
   ------------------------------------------------------------ */
(function () {
  "use strict";

  var BASE = window.OFFICE_DATA;   /* 공개판이면 금액을 가린 스냅샷 */
  var D = BASE;                    /* 지금 화면이 쓰는 데이터 */
  var isLive = false;              /* 토큰으로 Hub 실데이터를 읽었는지 */

  var LS_TOKEN = "jiwan-office-gh-token";
  var LS_ROOMS = "jiwan-office-rooms-v1";
  var LS_CHAT  = "jiwan-office-chat-v2";   /* 아직 Hub에 못 올린 메시지 */
  var LS_VIEW  = "jiwan-office-view";
  var LS_POLL  = "jiwan-office-autopoll";

  var POLL_MS = 20000;
  var MENTION_NAMES = ["김지", "금지", "GPT", "수리사", "브이"];
  var ROOM_FILE_ALIAS = { assembly: "main" };  /* 대회의실 → office/rooms/main.json */
  var ROOM_AGENTS = {
    kimji: ["김지"], geumji: ["금지"], gpt: ["GPT"], v: ["브이"], repair: ["수리사"],
    assembly: [], lounge: [], news: []
  };

  var state = {
    view: "rooms",
    roomId: null,
    token: null,
    repo: null,
    files: null,
    rooms: [],
    messages: {},   /* roomId → 화면에 그릴 메시지 */
    notes: {},      /* roomId → 예전에 브라우저에만 남긴 메모 */
    pending: {},    /* roomId → 아직 Hub에 못 올린 메시지 */
    chat: {},       /* roomId → { sha, data, at } */
    poll: false,
    pollTimer: null,
    loading: {},
    sending: {}
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function won(n) {
    if (n == null || isNaN(Number(n))) return "***원";
    return Number(n).toLocaleString("ko-KR") + "원";
  }

  function num(n) {
    if (n == null || isNaN(Number(n))) return "***";
    return Number(n).toLocaleString("ko-KR");
  }

  function wait(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  function uid() {
    return "u-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  /* ── 한국 시간 ─────────────────────────────────────── */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function kstNow() {
    var d = new Date();
    var f = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    });
    var p = {};
    f.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var hour24 = parseInt(p.hour, 10) % 24;
    var ampm = hour24 < 12 ? "오전" : "오후";
    var h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    var date = p.year + "-" + p.month + "-" + p.day;
    return {
      date: date,
      hhmm: pad2(hour24) + p.minute,
      hhmmss: pad2(hour24) + p.minute + p.second,
      dt: date + " " + pad2(hour24) + ":" + p.minute,
      iso: date + "T" + pad2(hour24) + ":" + p.minute + ":" + p.second + "+09:00",
      human: ampm + " " + h12 + ":" + p.minute
    };
  }

  /* "2026-11-30 17:32" → "오후 5:32" */
  function humanFrom(at) {
    if (!at) return "";
    var m = String(at).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return String(at);
    var hh = parseInt(m[4], 10);
    var ampm = hh < 12 ? "오전" : "오후";
    var h12 = hh % 12 === 0 ? 12 : hh % 12;
    return ampm + " " + h12 + ":" + m[5];
  }

  /* ── 토스트 ───────────────────────────────────────── */
  var toastTimer = null;
  function toast(msg, bad) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 3600);
  }

  /* ── localStorage ─────────────────────────────────── */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 저장 불가 시 무시 */ }
  }

  /* 토큰 보관: 기본은 sessionStorage(이 탭만, 탭을 닫으면 사라짐).
     '이 브라우저에 기억'을 켠 경우에만 localStorage. kimgemji.github.io 는 다른 페이지(광고 스크립트가 있는
     루트 사이트 등)와 같은 출처라 localStorage 는 그 페이지들도 읽을 수 있기 때문이다. */
  function tokenRemembered() {
    try { return !!localStorage.getItem(LS_TOKEN); } catch (e) { return false; }
  }
  function loadToken() {
    try { return sessionStorage.getItem(LS_TOKEN) || localStorage.getItem(LS_TOKEN) || null; } catch (e) { return null; }
  }
  function saveToken(t, remember) {
    try {
      localStorage.removeItem(LS_TOKEN);
      sessionStorage.removeItem(LS_TOKEN);
      if (t && remember) localStorage.setItem(LS_TOKEN, t);
      else if (t) sessionStorage.setItem(LS_TOKEN, t);
    } catch (e) { /* noop */ }
  }

  /* ── GitHub API ───────────────────────────────────── */
  var API = "https://api.github.com";
  var REPO = D.meta.repo;

  function gh(path, opts) {
    opts = opts || {};
    var headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (state.token) headers.Authorization = "Bearer " + state.token;
    if (opts.body) headers["Content-Type"] = "application/json";
    return fetch(API + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store"
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var msg = (data && data.message) || ("HTTP " + res.status);
          var err = new Error(msg);
          err.status = res.status;
          err.body = data;
          throw err;
        }
        return data;
      });
    });
  }

  function ensureRepo() {
    if (!state.token) return Promise.reject(new Error("토큰이 없습니다."));
    return gh("/repos/" + REPO).then(function (repo) {
      state.repo = repo;
      setBadge("live", "Hub 연결됨");
      if ($("#railHub")) $("#railHub").textContent = "실시간";
      if ($("#connectState")) $("#connectState").textContent = "연결됨 · " + (repo.private ? "비공개 저장소" : "공개 저장소");
      return repo;
    });
  }

  /* 🧑‍💼 대표 탭(orders-board.js)이 쓰는 좁은 다리. 토큰 값 자체는 내보내지 않는다. */
  window.OfficeApp = {
    gh: function (path, opts) { return gh(path, opts); },
    hasToken: function () { return !!state.token; },
    repo: function () { return REPO; },
    branch: function () { return D.meta.branch; },
    masked: function () { return !!(BASE.meta.masked && !isLive); },
    toast: function (msg, bad) { toast(msg, bad); },
    h: h,
    b64: function (s) { return b64decodeUtf8(s); },
    toBase64: function (s) { return toBase64(s); },
    kstNow: function () { return kstNow(); },
    copy: function (text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { toast("복사했습니다."); },
          function () { fallbackCopy(text); });
      }
      fallbackCopy(text);
    }
  };
  function notifyAuth() {
    try { document.dispatchEvent(new CustomEvent("office:auth", { detail: { connected: !!state.token } })); } catch (e) { /* noop */ }
  }

  function setBadge(stateName, text) {
    var b = $("#hubBadge");
    if (!b) return;
    b.dataset.state = stateName;
    if ($("#hubBadgeText")) $("#hubBadgeText").textContent = text;
    var hq = $("#hqConn");
    if (hq) {
      hq.textContent = stateName === "live" ? "Hub 실시간 연결"
        : (stateName === "error" ? "연결 실패 · 스냅샷" : (BASE.meta.masked && !isLive ? "공개용 스냅샷" : "오프라인 스냅샷"));
    }
  }

  /* ── 멘션 ─────────────────────────────────────────── */
  var MENTION_RE = /@(김지|금지|gpt|수리사|브이)/gi;

  function canonMention(raw) {
    var s = String(raw);
    return s.toLowerCase() === "gpt" ? "GPT" : s;
  }

  function parseMentions(text) {
    var out = [];
    var m;
    MENTION_RE.lastIndex = 0;
    while ((m = MENTION_RE.exec(String(text || ""))) !== null) {
      var name = canonMention(m[1]);
      if (out.indexOf(name) < 0) out.push(name);
    }
    return out;
  }

  /* 본문을 [일반 글, 멘션] 조각으로 나눈다 */
  function mentionParts(text) {
    var parts = [];
    var src = String(text || "");
    var re = /@(김지|금지|gpt|수리사|브이)/gi;
    var last = 0;
    var m;
    while ((m = re.exec(src)) !== null) {
      if (m.index > last) parts.push({ t: src.slice(last, m.index) });
      parts.push({ mention: canonMention(m[1]) });
      last = m.index + m[0].length;
    }
    if (last < src.length) parts.push({ t: src.slice(last) });
    return parts;
  }

  function fillMentions(node, text) {
    mentionParts(text).forEach(function (p) {
      if (p.mention) node.appendChild(h("span", "mention", "@" + p.mention));
      else node.appendChild(document.createTextNode(p.t));
    });
  }

  function kindOf(text) {
    return parseMentions(text).length ? "order" : "chat";
  }

  /* ── 방 파일 ─────────────────────────────────────── */
  function roomFileKey(roomId) {
    return ROOM_FILE_ALIAS[roomId] || roomId;
  }
  function roomFilePath(roomId) {
    return "office/rooms/" + roomFileKey(roomId) + ".json";
  }
  function roomBlobUrl(roomId) {
    return "https://github.com/" + REPO + "/blob/" + D.meta.branch + "/" + roomFilePath(roomId);
  }

  function roomById(id) {
    for (var i = 0; i < state.rooms.length; i++) {
      if (state.rooms[i].id === id) return state.rooms[i];
    }
    return state.rooms[0];
  }

  function emptyRoom(roomId) {
    var r = roomById(roomId) || { name: roomId };
    return {
      room: roomFileKey(roomId),
      title: r.name,
      updated_at: kstNow().dt,
      messages: []
    };
  }

  function toBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64decodeUtf8(b64) {
    var bin = atob(String(b64).replace(/\s+/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function parseRoomFile(file, roomId) {
    var src = file && file.content ? b64decodeUtf8(file.content) : "";
    var doc;
    try {
      doc = src ? JSON.parse(src) : emptyRoom(roomId);
    } catch (e) {
      var err = new Error("office/rooms/" + roomFileKey(roomId) + ".json 형식을 읽지 못했습니다. (덮어쓰지 않았습니다)");
      err.parseError = true;
      throw err;
    }
    if (!doc || typeof doc !== "object") doc = emptyRoom(roomId);
    if (!Array.isArray(doc.messages)) doc.messages = [];
    if (!doc.room) doc.room = roomFileKey(roomId);
    doc.__loaded = true;
    return doc;
  }

  /* JSON에 남길 필드만 추린다 */
  function cleanMessage(msg) {
    var out = {
      id: msg.id,
      sender: msg.sender || "지완",
      role: msg.role || "user",
      text: String(msg.text || ""),
      at: msg.at || kstNow().dt,
      kind: msg.kind || "chat",
      mentions: Array.isArray(msg.mentions) ? msg.mentions : parseMentions(msg.text)
    };
    if (msg.tag) out.tag = msg.tag;
    if (msg.tone) out.tone = msg.tone;
    if (msg.source) out.source = msg.source;
    return out;
  }

  /* ── 화면 메시지 모양 ─────────────────────────────── */
  function tagForSender(sender) {
    if (sender === "지완") return "USER";
    if (sender === "금지") return "DESKTOP";
    if (sender === "GPT") return "GPT";
    if (sender === "브이") return "V";
    if (sender === "수리사") return "FIX";
    return "PICKLE";
  }

  function toView(m) {
    var sender = m.sender || "지완";
    return {
      id: m.id,
      who: sender,
      tag: m.tag || tagForSender(sender),
      role: m.role || (sender === "지완" ? "user" : "ai"),
      time: humanFrom(m.at),
      at: m.at,
      tone: m.tone || (sender === "지완" ? "user" : "hub"),
      text: m.text || "",
      mentions: Array.isArray(m.mentions) ? m.mentions : parseMentions(m.text),
      kind: m.kind || "chat",
      source: m.source || null,
      commitUrl: m.commit_url || null
    };
  }

  function seedToView(m, roomId) {
    var at = m.at || null;
    if (!at && m.time) at = "2026-11-30 " + m.time;
    return {
      id: m.id || ("seed-" + roomId + "-" + Math.random().toString(36).slice(2, 7)),
      who: m.who || "김지",
      tag: m.tag || tagForSender(m.who),
      role: (m.who === "지완") ? "user" : "ai",
      time: m.time || humanFrom(at),
      at: m.at || null,
      tone: m.tone || "hub",
      text: m.text || "",
      mentions: Array.isArray(m.mentions) ? m.mentions : parseMentions(m.text),
      kind: m.kind || (parseMentions(m.text).length ? "order" : "chat"),
      source: m.source || null,
      commitUrl: m.commitUrl || null
    };
  }

  /* ── 방 상태 ──────────────────────────────────────── */
  function loadRooms() {
    var saved = readJSON(LS_ROOMS, null) || {};
    state.rooms = D.rooms.map(function (r) {
      return { id: r.id, name: r.name, emoji: r.emoji, people: r.people, role: r.role, desc: r.desc, on: r.on, tag: r.tag };
    });
    (saved.custom || []).forEach(function (r) { state.rooms.push(r); });

    state.messages = {};
    state.notes = {};
    state.seedMsgs = {};
    D.rooms.forEach(function (r) {
      state.seedMsgs[r.id] = (r.seed || []).map(function (m) { return seedToView(m, r.id); });
    });
    state.rooms.forEach(function (r) {
      state.messages[r.id] = (state.seedMsgs[r.id] || []).slice();
    });

    /* 예전 버전에서 브라우저에만 남긴 메모는 버리지 않고 '로컬 메모'로 보여 준다 */
    var legacy = saved.messages || {};
    Object.keys(legacy).forEach(function (rid) {
      var keep = (legacy[rid] || []).filter(function (m) { return m && (m.local || m.tag === "USER"); });
      if (keep.length) state.notes[rid] = keep.map(function (m) {
        return {
          who: "지완", tag: "USER", role: "user", time: m.time || "", tone: "local",
          text: m.text || "", mentions: parseMentions(m.text), localNote: true
        };
      });
    });

    state.roomId = state.rooms[0] ? state.rooms[0].id : "kimji";
  }

  function loadChatLocal() {
    var saved = readJSON(LS_CHAT, null) || {};
    state.pending = saved.pending || {};
  }

  function saveChatLocal() {
    writeJSON(LS_CHAT, { pending: state.pending });
  }

  function saveRooms() {
    var custom = state.rooms.filter(function (r) {
      return !D.rooms.some(function (d) { return d.id === r.id; });
    });
    writeJSON(LS_ROOMS, { custom: custom });
  }

  function pendingOf(roomId) { return state.pending[roomId] || []; }

  function addPending(roomId, msg) {
    state.pending[roomId] = pendingOf(roomId).concat([msg]);
    saveChatLocal();
  }

  function updatePending(roomId, id, patch) {
    state.pending[roomId] = pendingOf(roomId).map(function (m) {
      return m.id === id ? Object.assign({}, m, patch) : m;
    });
    saveChatLocal();
  }

  function removePending(roomId, id) {
    state.pending[roomId] = pendingOf(roomId).filter(function (m) { return m.id !== id; });
    saveChatLocal();
  }

  /* 서버 기록 + 아직 못 올린 메시지 + 예전 로컬 메모를 합쳐 화면 목록을 만든다 */
  function applyRoomData(roomId, doc) {
    /* 아직 Hub에서 읽지 않았으면 내장 스냅샷(seed)을 보여 준다 */
    var remote = doc && doc.__loaded
      ? (doc.messages || []).map(toView)
      : (state.seedMsgs[roomId] || []).slice();
    var ids = {};
    remote.forEach(function (m) { if (m.id) ids[m.id] = true; });

    var pend = pendingOf(roomId).filter(function (m) { return !ids[m.id]; }).map(function (m) {
      var v = toView(m);
      v.unsent = !!m.queued;          /* 아직 Hub로 보내지 못한 글 */
      v.sendNote = m.sendNote || "Hub 연결 후 전송";
      v.pending = !m.failed && !m.queued;
      v.failed = !!m.failed;
      v.local = true;
      v.error = m.error || null;
      return v;
    });

    var notes = (state.notes[roomId] || []).filter(function (m) { return !m.id || !ids[m.id]; });

    var list = remote.concat(pend, notes);
    state.messages[roomId] = list;
    return list;
  }

  /* ── Hub에서 방 읽기 ──────────────────────────────── */
  function setSync(kind, text) {
    var chip = $("#roomSync");
    if (chip) chip.dataset.state = kind;
    var label = $("#roomSyncText");
    if (label) label.textContent = text;
  }

  function syncLabel() {
    var roomId = state.roomId;
    var pend = pendingOf(roomId);
    var waiting = pend.filter(function (m) { return !m.failed && !m.queued; }).length;
    var queued = pend.filter(function (m) { return m.queued; }).length;
    var failed = pend.filter(function (m) { return m.failed; }).length;
    if (!state.token) {
      var local = BASE.meta.masked && !isLive ? "공개용 · 금액 비공개" : "로컬 스냅샷";
      return { kind: "local", text: pend.length ? local + " · 전송 대기 " + pend.length + "건" : local };
    }
    if (waiting) return { kind: "pending", text: "Hub 전송 중 " + waiting + "건" };
    if (queued) return { kind: "pending", text: "전송 대기 " + queued + "건" };
    if (failed) return { kind: "error", text: "전송 실패 " + failed + "건" };
    var c = state.chat[roomId];
    if (state.loading[roomId]) return { kind: "loading", text: "Hub에서 읽는 중…" };
    if (c && c.error) return { kind: "error", text: "동기화 실패" };
    if (c && c.at) return { kind: "live", text: "Hub 최신 · " + c.at };
    return { kind: "idle", text: "Hub 연결됨 · 새로고침 대기" };
  }

  function paintSync() {
    var s = syncLabel();
    setSync(s.kind, s.text);
    var stamp = $("#roomStamp");
    if (stamp) {
      if (!state.token) stamp.textContent = "로컬 스냅샷 · " + kstNow().human;
      else if (state.chat[state.roomId] && state.chat[state.roomId].at) stamp.textContent = "Hub 최신 · " + state.chat[state.roomId].at + " 확인";
      else stamp.textContent = "아직 Hub에서 읽지 않음";
    }
  }

  function loadRoom(roomId, opts) {
    opts = opts || {};
    if (!state.token) {
      applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
      paintSync();
      return Promise.resolve(null);
    }
    if (state.loading[roomId]) return state.loading[roomId];

    var path = roomFilePath(roomId);
    setSync("loading", "Hub에서 읽는 중…");
    var p = gh("/repos/" + REPO + "/contents/" + encodeURI(path) + "?ref=" + D.meta.branch + "&t=" + Date.now())
      .then(function (file) {
        var doc = parseRoomFile(file, roomId);
        doc.__loaded = true;
        state.chat[roomId] = { sha: file.sha, data: doc, at: humanFrom(doc.updated_at) || kstNow().human, error: null };
        applyRoomData(roomId, doc);
        if (state.roomId === roomId) renderMessages({ keepScroll: opts.silent });
        renderMap();
        renderRailFiles();
        state.loading[roomId] = null;
        paintSync();
        return doc;
      })
      .catch(function (err) {
        state.loading[roomId] = null;
        if (err && err.status === 404) {
          var doc = emptyRoom(roomId);
          state.chat[roomId] = { sha: null, data: doc, at: null, error: null, missing: true };
          applyRoomData(roomId, doc);
          if (state.roomId === roomId) renderMessages({ keepScroll: opts.silent });
          paintSync();
          return doc;
        }
        state.chat[roomId] = Object.assign({}, state.chat[roomId] || {}, { error: err.message || "오류" });
        paintSync();
        if (!opts.silent) toast("Hub에서 이 방 기록을 읽지 못했습니다: " + (err.message || "알 수 없는 오류"), true);
        return null;
      });
    state.loading[roomId] = p;
    return p;
  }

  /* ── 방에 append (SHA 충돌 재시도) ───────────────── */
  function appendToRoom(roomId, msg, attempt) {
    attempt = attempt || 0;
    var path = roomFilePath(roomId);
    var branch = D.meta.branch;

    return gh("/repos/" + REPO + "/contents/" + encodeURI(path) + "?ref=" + branch + "&t=" + Date.now())
      .then(function (file) {
        return { sha: file.sha, doc: parseRoomFile(file, roomId) };
      }, function (err) {
        if (err && err.status === 404) return { sha: null, doc: emptyRoom(roomId) };
        throw err;
      })
      .then(function (cur) {
        var doc = cur.doc;
        doc.messages = doc.messages || [];
        var already = doc.messages.some(function (m) { return m && m.id === msg.id; });
        if (already) {
          return { doc: doc, sha: cur.sha, commit: null, duplicate: true };
        }
        var clean = cleanMessage(msg);
        doc.messages.push(clean);
        doc.__loaded = true;
        doc.updated_at = kstNow().dt;
        if (!doc.title) doc.title = (roomById(roomId) || {}).name || roomId;

        var label = clean.mentions.length
          ? "mention(" + roomFileKey(roomId) + "): 지완 → " + clean.mentions.map(function (m) { return "@" + m; }).join(" ")
          : "chat(" + roomFileKey(roomId) + "): 지완";
        var body = {
          message: label,
          content: toBase64(JSON.stringify(doc, null, 2) + "\n"),
          branch: branch
        };
        if (cur.sha) body.sha = cur.sha;

        return gh("/repos/" + REPO + "/contents/" + encodeURI(path), { method: "PUT", body: body })
          .then(function (res) {
            return {
              doc: doc,
              sha: res && res.content ? res.content.sha : null,
              commit: res && res.commit ? res.commit : null,
              duplicate: false
            };
          });
      })
      .catch(function (err) {
        var retryable = err && (err.status === 409 || err.status === 422 || err.status === 500 || err.status === 502 || err.status === 503 || err.status === 504);
        if (retryable && attempt < 3) {
          return wait(350 * (attempt + 1)).then(function () { return appendToRoom(roomId, msg, attempt + 1); });
        }
        throw err;
      });
  }

  /* ── 멘션 오더 md ─────────────────────────────────── */
  /* 2차 표준 머리말 — automation/orders/orderbook.py 가 읽는다.
     status 는 처음 상태(대기)일 뿐이고, 살아 있는 상태는 orders/status/{id}/{담당}.json 에만 쓴다. */
  function orderResultPath(id, date, multi) {
    return "results/" + date + "-" + String(id).toLowerCase() + (multi ? "-{assignee}" : "") + "-result.md";
  }

  function buildOrderDoc(room, msg, meta) {
    var key = roomFileKey(room.id);
    var list = (msg.mentions || []).slice();
    var assignees = list.join(", ");
    var t = meta || {};
    var lines = [
      "---",
      "id: " + t.id,
      'title: "오더 · ' + room.name + " · " + String(msg.at).slice(0, 10) + '"',
      "kind: order",
      "status: 대기",
      "created: " + t.created,
      "assignees: [" + assignees + "]",
      "attempts: 0",
      "retryable: true",
      "result_path: " + orderResultPath(t.id, t.date, list.length > 1),
      'parent: ""',
      "collab: " + (list.length > 1 ? "all" : "single"),
      "room: " + room.name,
      "room_file: office/rooms/" + key + ".json",
      "message_id: " + msg.id,
      "Assignee: " + assignees,
      "source: AI 오피스 · 회의실 채팅",
      "---",
      "",
      "# 오더 — " + room.name,
      "",
      "- 지시: 지완 (" + msg.at + " KST)",
      "- 담당: " + list.map(function (m) { return "@" + m; }).join(" "),
      "- 채팅 기록: `office/rooms/" + key + ".json` · message `" + msg.id + "`",
      "",
      "## 지시 내용",
      "",
      String(msg.text || "").trim(),
      "",
      "## 처리 규칙",
      "",
      "- 결과는 같은 방(`office/rooms/" + key + ".json`)에 답장 메시지로 남기고, 보고서는 `results/` 에 남깁니다.",
      "- 상태(대기 → 실행 중 → 완료 | 실패)는 `orders/status/" + t.id + "/` 에만 씁니다. 이 파일은 고치지 않습니다.",
      "- 김지·금지 담당 몫은 자동 러너가 없습니다 — Hark 채팅에서 직접 지시합니다.",
      "- 결제·계정 변경·개인정보 제출·외부 게시는 지완 님 승인 전에는 하지 않습니다.",
      ""
    ];
    return lines.join("\n");
  }

  function commitOrderDoc(room, msg, attempt) {
    attempt = attempt || 0;
    var t = kstNow();
    var key = roomFileKey(room.id);
    var suffix = attempt ? "-" + (attempt + 1) : "";
    var path = "orders/" + t.date + "-" + key + "-" + t.hhmmss + suffix + ".md";
    var id = "ORD-" + t.date.replace(/-/g, "") + "-" + t.hhmmss + "-" + key + suffix;
    var label = "orders: " + room.name + " → " + (msg.mentions || []).join("·") + " (" + id + ")";
    var meta = { id: id, date: t.date, created: t.iso };
    return gh("/repos/" + REPO + "/contents/" + encodeURI(path), {
      method: "PUT",
      body: { message: label, content: toBase64(buildOrderDoc(room, msg, meta)), branch: D.meta.branch }
    }).then(function (res) {
      return { path: path, id: id, commit: res && res.commit ? res.commit : null };
    }).catch(function (err) {
      if (err && (err.status === 422 || err.status === 409) && attempt < 2) {
        return wait(300).then(function () { return commitOrderDoc(room, msg, attempt + 1); });
      }
      throw err;
    });
  }

  /* ── 보내기 ───────────────────────────────────────── */
  function sendMessage(opts) {
    opts = opts || {};
    var ta = $("#composerText");
    var text = ta.value.trim();
    if (!text) { toast("보낼 내용을 먼저 적어 주세요.", true); ta.focus(); return; }
    if (state.sending[state.roomId]) return;

    var roomId = state.roomId;
    var room = roomById(roomId);
    var t = kstNow();
    var mentions = parseMentions(text);
    var kind = mentions.length ? "order" : "chat";
    var msg = {
      id: uid(),
      sender: "지완",
      role: "user",
      text: text,
      at: t.dt,
      kind: kind,
      mentions: mentions
    };

    ta.value = "";
    autoGrow(ta);
    updateKindChip();

    addPending(roomId, msg);
    applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
    renderMessages();

    if (!state.token) {
      updatePending(roomId, msg.id, { queued: true, sendNote: "Hub 연결 후 전송" });
      applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
      renderMessages();
      paintSync();
      toast(BASE.meta.masked && !isLive
        ? "공개용 화면입니다. ⚙️ 연결 탭에서 토큰을 넣으면 이 방의 Hub 파일로 전송됩니다. (지금은 이 브라우저에만 남겼습니다)"
        : "GitHub 토큰이 없어 이 브라우저에만 남겼습니다. 연결 탭에서 토큰을 넣으면 전송됩니다.", true);
      return;
    }

    state.sending[roomId] = true;
    paintSync();
    appendToRoom(roomId, msg).then(function (res) {
      var cache = state.chat[roomId] || {};
      var doc = res.doc || cache.data || emptyRoom(roomId);
      cache.data = doc;
      if (res.sha) cache.sha = res.sha;
      cache.at = humanFrom(doc.updated_at) || kstNow().human;
      cache.error = null;
      state.chat[roomId] = cache;

      removePending(roomId, msg.id);
      applyRoomData(roomId, doc);
      if (state.roomId === roomId) renderMessages();
      renderMap();
      renderRailFiles();
      paintSync();

      var where = roomFilePath(roomId);
      toast(res.duplicate ? "이미 같은 메시지가 있습니다 — " + where
        : "Hub에 남겼습니다 — " + where + (mentions.length ? " (오더로 분류)" : ""));

      if (mentions.length) {
        return commitOrderDoc(room, msg).then(function (o) {
          toast("오더도 함께 남겼습니다 — " + o.path);
          renderRailFiles();
        }, function (err) {
          toast("채팅은 남겼지만 오더 파일은 실패했습니다: " + (err.message || "오류"), true);
        });
      }
    }).catch(function (err) {
      var cache = state.chat[roomId] || {};
      cache.error = err.message || "오류";
      state.chat[roomId] = cache;
      updatePending(roomId, msg.id, { failed: true, error: err.message || "오류" });
      applyRoomData(roomId, (cache.data) || emptyRoom(roomId));
      if (state.roomId === roomId) renderMessages();
      paintSync();
      if (err && (err.status === 401 || err.status === 403)) {
        toast("토큰 권한이 부족합니다(401/403). Contents: Read and write 권한을 확인해 주세요.", true);
      } else {
        toast("전송하지 못했습니다: " + (err.message || "알 수 없는 오류") + " — 말풍선의 '다시 전송'을 눌러 보세요.", true);
      }
    }).then(function () {
      state.sending[roomId] = false;
      paintSync();
    });
  }

  function retryMessage(roomId, id) {
    var m = pendingOf(roomId).filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    if (!state.token) { toast("먼저 토큰을 연결해 주세요.", true); return; }
    if (state.sending[roomId]) return;
    updatePending(roomId, id, { failed: false, queued: false, error: null });
    applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
    renderMessages();
    state.sending[roomId] = true;
    paintSync();

    appendToRoom(roomId, m).then(function (res) {
      var cache = state.chat[roomId] || {};
      cache.data = res.doc; if (res.sha) cache.sha = res.sha;
      cache.at = humanFrom(res.doc.updated_at) || kstNow().human; cache.error = null;
      state.chat[roomId] = cache;
      removePending(roomId, id);
      applyRoomData(roomId, res.doc);
      renderMessages(); renderMap(); paintSync();
      toast("다시 보냈습니다 — " + roomFilePath(roomId));
      var mentions = m.mentions || [];
      if (mentions.length) {
        commitOrderDoc(roomById(roomId), m).then(function (o) { toast("오더도 함께 남겼습니다 — " + o.path); },
          function (err) { toast("오더 파일은 실패했습니다: " + (err.message || "오류"), true); });
      }
    }).catch(function (err) {
      updatePending(roomId, id, { failed: true, error: err.message || "오류" });
      applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
      renderMessages(); paintSync();
      toast("다시 보내지 못했습니다: " + (err.message || "알 수 없는 오류"), true);
    }).then(function () { state.sending[roomId] = false; paintSync(); });
  }

  /* 로컬에만 남기기 */
  function keepLocal() {
    var ta = $("#composerText");
    var text = ta.value.trim();
    if (!text) { toast("남길 내용을 먼저 적어 주세요.", true); ta.focus(); return; }
    var roomId = state.roomId;
    var msg = {
      id: uid(), sender: "지완", role: "user", text: text, at: kstNow().dt,
      kind: kindOf(text), mentions: parseMentions(text)
    };
    ta.value = "";
    autoGrow(ta);
    updateKindChip();
    addPending(roomId, msg);
    updatePending(roomId, msg.id, { queued: true, sendNote: "로컬에만 남김" });
    applyRoomData(roomId, (state.chat[roomId] && state.chat[roomId].data) || emptyRoom(roomId));
    renderMessages(); renderMap(); paintSync();
    toast("이 브라우저에만 남겼습니다. Hub로 보내려면 말풍선의 '다시 전송'을 누르세요.");
  }

  /* ── 문서 생성 (복사·.md 저장용) ─────────────────── */
  function slug(s) {
    return String(s).replace(/[\\/:*?"<>|\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  }

  function buildDoc(room, kind, text) {
    var t = kstNow();
    var isOrder = kind === "order";
    var mentions = parseMentions(text);
    var head = [
      "---",
      'title: "' + (isOrder ? "오더" : "메모") + " · " + room.name + " · " + t.date + '"',
      "kind: " + (isOrder ? "order" : "note"),
      "room: " + room.name,
      "room_file: " + roomFilePath(room.id),
      isOrder ? "assignees: [" + mentions.join(", ") + "]" : "mentions: [" + mentions.join(", ") + "]",
      "created: " + t.iso,
      "source: AI 오피스",
      "---",
      "",
      "# " + (isOrder ? "오더" : "메모") + " — " + room.name,
      "",
      "- 작성: 지완 (" + t.date + " " + t.hhmm + " KST)",
      "- 방 역할: " + room.role,
      ""
    ].join("\n");
    var tail = isOrder
      ? "\n\n## 결과 파일\n\n- `results/" + t.date + "-" + slug(room.name) + "-result.md`\n"
      : "\n";
    return head + text.trim() + tail;
  }

  function docPath(room, kind) {
    var t = kstNow();
    var dir = kind === "order" ? "orders" : "notes";
    var label = kind === "order" ? "오더" : "메모";
    return dir + "/" + t.date + "-" + slug(room.name) + "-" + label + "-" + t.hhmm + ".md";
  }

  /* ── 화면: 맵(본부) ───────────────────────────────── */
  var MAP_ORDER = ["assembly", "kimji", "geumji", "gpt", "v", "lounge", "news", "repair"];

  function previewOf(roomId) {
    var list = state.messages[roomId] || [];
    if (!list.length) return "아직 남긴 말이 없습니다. 첫 메시지를 보내 보세요.";
    var last = list[list.length - 1];
    var text = (last.text || "").replace(/\s+/g, " ").trim();
    return (last.who || "김지") + " · " + text;
  }

  function mapRooms() {
    var ordered = [];
    MAP_ORDER.forEach(function (id) {
      var r = state.rooms.filter(function (x) { return x.id === id; })[0];
      if (r) ordered.push(r);
    });
    state.rooms.forEach(function (r) {
      if (!ordered.some(function (x) { return x.id === r.id; })) ordered.push(r);
    });
    return ordered;
  }

  function renderMap() {
    var grid = $("#hqGrid");
    if (!grid) return;
    grid.innerHTML = "";
    var rooms = mapRooms();
    if ($("#hqRoomCount")) $("#hqRoomCount").textContent = String(rooms.length);

    rooms.forEach(function (r) {
      var card = h("button", "hq-card");
      card.type = "button";
      card.dataset.room = r.id;
      card.setAttribute("aria-label", r.name + " 방 입장");

      var top = h("div", "hq-top");
      var nm = h("span", "hq-name");
      nm.appendChild(h("span", "hq-emoji", r.emoji));
      nm.appendChild(document.createTextNode(r.name));
      top.appendChild(nm);
      top.appendChild(h("span", "hq-on", "ON " + (r.people || 1) + "명"));
      card.appendChild(top);

      var agents = ROOM_AGENTS[r.id] || [];
      if (agents.length) {
        var row = h("div", "hq-agents");
        agents.forEach(function (a) { row.appendChild(h("span", "mention", "@" + a)); });
        card.appendChild(row);
      }

      card.appendChild(h("p", "hq-preview", previewOf(r.id)));

      var foot = h("span", "hq-enter");
      foot.appendChild(document.createTextNode("입장 "));
      foot.appendChild(h("i", null, "→"));
      card.appendChild(foot);

      card.addEventListener("click", function () { enterRoom(r.id); });
      grid.appendChild(card);
    });

    var add = h("button", "hq-card hq-add");
    add.type = "button";
    add.appendChild(h("div", "hq-top", "＋ 방 추가"));
    add.appendChild(h("p", "hq-preview", "새 회의 공간을 만들면 본부와 회의실에 함께 생깁니다."));
    add.appendChild(h("span", "hq-enter", "만들기 →"));
    add.addEventListener("click", addRoom);
    grid.appendChild(add);
  }

  function enterRoom(id) {
    state.roomId = id;
    renderRooms();
    setView("rooms");
    if (state.token) loadRoom(id, { silent: true });
  }

  /* ── 화면: 탭 ─────────────────────────────────────── */
  function setView(name, opts) {
    var allowed = ["map", "rooms", "dash", "boss", "cal", "ledger", "freerun", "connect"];
    if (allowed.indexOf(name) < 0) name = "rooms";
    state.view = name;
    $$(".tab").forEach(function (b) {
      var on = b.dataset.view === name;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".view").forEach(function (v) {
      v.hidden = v.id !== "view-" + name;
    });
    try { history.replaceState(null, "", "#" + name); } catch (e) { /* noop */ }
    try { localStorage.setItem(LS_VIEW, name); } catch (e) { /* noop */ }
    if (name === "ledger") animateBars();
    if (name === "connect") renderFiles();
    if (name === "freerun") { renderFreerun(); if (state.token) loadFreerunStatus(); }
    if (name === "boss" && window.OfficeOrders) window.OfficeOrders.show();
    if (name === "rooms" && state.token) loadRoom(state.roomId, { silent: true });
    if (!opts || !opts.keepScroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ── 화면: 회의실 ─────────────────────────────────── */
  function renderRoomTabs() {
    var strip = $("#roomTabs");
    strip.innerHTML = "";
    state.rooms.forEach(function (r) {
      var b = h("button", "room" + (r.id === state.roomId ? " is-active" : ""));
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", r.id === state.roomId ? "true" : "false");
      b.appendChild(h("span", "em", r.emoji));
      b.appendChild(document.createTextNode(r.name));
      b.addEventListener("click", function () {
        state.roomId = r.id;
        renderRooms();
        if (state.token) loadRoom(r.id, { silent: true });
      });
      strip.appendChild(b);
    });
    var add = h("button", "room add", "＋ 방");
    add.type = "button";
    add.addEventListener("click", addRoom);
    strip.appendChild(add);

    requestAnimationFrame(function () {
      var active = $(".room.is-active", strip);
      if (active) {
        var target = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
        strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
      }
      updateStripFades();
    });
  }

  function updateStripFades() {
    var strip = $("#roomTabs");
    if (!strip) return;
    var wrap = strip.closest ? strip.closest(".strip-wrap") : null;
    if (!wrap) return;
    var max = strip.scrollWidth - strip.clientWidth;
    wrap.classList.toggle("can-left", strip.scrollLeft > 4);
    wrap.classList.toggle("can-right", max > 4 && strip.scrollLeft < max - 4);
  }

  function addRoom() {
    var name = window.prompt("새 방 이름을 적어 주세요. (예: 디자인방)");
    if (!name) return;
    name = name.trim().slice(0, 16);
    if (!name) return;
    var id = "custom-" + Date.now();
    state.rooms.push({
      id: id, name: name, emoji: "📎", people: 1,
      role: "지완 님이 만든 방",
      desc: "새로 만든 방입니다. 보낸 메시지는 Hub의 office/rooms/" + id + ".json 에 쌓입니다.",
      on: "로컬", tag: "LOCAL"
    });
    state.messages[id] = [];
    state.roomId = id;
    saveRooms();
    renderRooms();
    renderMap();
    setView("rooms");
    toast("방을 추가했습니다: " + name + " — 본부와 회의실에 함께 생겼습니다.");
  }

  function renderRoomHead() {
    var r = roomById(state.roomId);
    if (!r) return;
    $("#roomName").textContent = r.name;
    $("#roomRole").textContent = r.role;
    if ($("#roomOn")) $("#roomOn").textContent = r.on || "ON";
    if ($("#railDesc")) $("#railDesc").textContent = r.desc || "";
    var agentsBox = $("#roomAgents");
    if (agentsBox) {
      agentsBox.innerHTML = "";
      var agents = ROOM_AGENTS[r.id] || [];
      var fileKey = roomFileKey(r.id);
      var line = h("span", "agents-label", agents.length ? "담당 " : "채팅 파일 ");
      agentsBox.appendChild(line);
      if (agents.length) {
        agents.forEach(function (a) {
          var chip = h("button", "mention mention-btn", "@" + a);
          chip.type = "button";
          chip.title = "이 방에서 @" + a + " 태그를 붙입니다";
          chip.addEventListener("click", function () { insertAtCursor($("#composerText"), "@" + a + " "); });
          agentsBox.appendChild(chip);
        });
      }
      var f = h("a", "roomfile", "office/rooms/" + fileKey + ".json");
      f.href = roomBlobUrl(r.id);
      f.target = "_blank";
      f.rel = "noreferrer noopener";
      agentsBox.appendChild(f);
    }
    paintSync();
  }

  function avatarFor(tag) {
    return { PICKLE: "🐣", DESKTOP: "🖥️", GPT: "🤖", FIX: "🔧", USER: "✍️", LOCAL: "📎" }[tag] || "💬";
  }

  function renderMessages(opts) {
    opts = opts || {};
    var box = $("#messages");
    if (!box) return;
    var body = $("#roomBody");
    var nearBottom = !body || (body.scrollHeight - body.scrollTop - body.clientHeight < 90);
    var prevTop = body ? body.scrollTop : 0;

    box.innerHTML = "";
    var list = state.messages[state.roomId] || [];

    if (!list.length) {
      var empty = h("div", "msg-empty");
      empty.appendChild(h("b", null, "아직 이 방에는 남긴 말이 없습니다."));
      empty.appendChild(h("span", null, state.token
        ? "아래에 하고 싶은 말을 적고 Enter 를 누르면 office/rooms/" + roomFileKey(state.roomId) + ".json 에 바로 쌓입니다."
        : "⚙️ 연결 탭에서 GitHub 토큰을 넣으면 이 방의 Hub 기록을 읽고 보낼 수 있습니다. 지금은 로컬 스냅샷입니다."));
      box.appendChild(empty);
    }

    list.forEach(function (m) {
      var wrap = h("div", "msg" + (m.who === "지완" ? " is-me" : ""));
      wrap.dataset.tone = m.tone || "hub";
      wrap.appendChild(h("div", "msg-av", avatarFor(m.tag)));

      var main = h("div", "msg-main");
      var meta = h("div", "msg-meta");
      meta.appendChild(h("b", null, m.who || "김지"));
      meta.appendChild(h("span", "tagchip", m.tag || "PICKLE"));
      if (m.time) meta.appendChild(h("span", null, m.time));
      if (m.mentions && m.mentions.length) {
        var mrow = h("span", "mention-row");
        mrow.appendChild(h("span", "mention-arrow", "→"));
        m.mentions.forEach(function (a) { mrow.appendChild(h("span", "mention", "@" + a)); });
        meta.appendChild(mrow);
      }
      main.appendChild(meta);

      var bubble = h("div", "bubble");
      fillMentions(bubble, m.text || "");
      main.appendChild(bubble);

      var foot = h("div", "msg-foot");
      if (m.pending) foot.appendChild(h("span", "srcchip chip-pending", "⏳ Hub 전송 중…"));
      if (m.unsent) {
        var q = h("button", "srcchip chip-pending", "🔒 " + (m.sendNote || "Hub 연결 후 전송") + " · 눌러서 보내기");
        q.type = "button";
        q.addEventListener("click", function () { retryMessage(state.roomId, m.id); });
        foot.appendChild(q);
      }
      if (m.failed) {
        var retry = h("button", "srcchip chip-failed", "⚠ " + (m.error || "전송 실패") + " · 다시 전송");
        retry.type = "button";
        retry.addEventListener("click", function () { retryMessage(state.roomId, m.id); });
        foot.appendChild(retry);
      }
      if (m.localNote) foot.appendChild(h("span", "srcchip", "이전 버전에서 이 브라우저에만 저장한 메모"));
      if (m.source) {
        var a = h("a", "srcchip", "📄 " + m.source);
        a.href = "https://github.com/" + REPO + "/blob/" + D.meta.branch + "/" + m.source;
        a.target = "_blank";
        a.rel = "noreferrer noopener";
        foot.appendChild(a);
      }
      if (m.commitUrl) {
        var c = h("a", "srcchip chip-committed", "✓ 기준 " + m.who);
        c.href = m.commitUrl;
        c.target = "_blank";
        c.rel = "noreferrer noopener";
        foot.appendChild(c);
      }
      if (foot.childNodes.length) main.appendChild(foot);

      wrap.appendChild(main);
      box.appendChild(wrap);
    });

    requestAnimationFrame(function () {
      if (!body) return;
      if (opts.alwaysBottom || nearBottom || !opts.keepScroll) body.scrollTop = body.scrollHeight;
      else body.scrollTop = prevTop;
    });
  }

  function renderRailFiles() {
    var ul = $("#railFiles");
    if (!ul) return;
    ul.innerHTML = "";

    var roomId = state.roomId;
    var key = roomFileKey(roomId);
    var roomLi = h("li");
    var roomA = h("a", null, "office/rooms/" + key + ".json");
    roomA.href = roomBlobUrl(roomId);
    roomA.target = "_blank";
    roomA.rel = "noreferrer noopener";
    roomA.title = "이 방의 채팅 기록 파일";
    roomLi.appendChild(roomA);
    ul.appendChild(roomLi);

    var items = (state.files && state.files.notes ? state.files.notes : (D.hubFiles && D.hubFiles.notes) || []).slice(0, 4);
    items.forEach(function (name) {
      var li = h("li");
      var a = h("a", null, name);
      a.href = "https://github.com/" + REPO + "/blob/" + D.meta.branch + "/notes/" + name;
      a.target = "_blank";
      a.rel = "noreferrer noopener";
      a.title = name;
      li.appendChild(a);
      ul.appendChild(li);
    });
  }

  function renderRooms() {
    renderRoomTabs();
    renderRoomHead();
    renderMessages({ alwaysBottom: true });
    renderRailFiles();
    renderMap();
    saveRooms();
    updateKindChip();   /* 방을 바꾸면 입력창 힌트도 그 방 파일로 바꾼다 */
  }

  /* ── 입력창 도우미 ────────────────────────────────── */
  function autoGrow(ta) {
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 240) + "px";
  }

  function insertAtCursor(ta, text) {
    if (!ta) return;
    var start = ta.selectionStart == null ? ta.value.length : ta.selectionStart;
    var end = ta.selectionEnd == null ? ta.value.length : ta.selectionEnd;
    ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
    var pos = start + text.length;
    ta.focus();
    try { ta.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
    autoGrow(ta);
    updateKindChip();
  }

  function updateKindChip() {
    var chip = $("#kindChip");
    var hint = $("#composerHint");
    var ta = $("#composerText");
    if (!ta) return;
    var mentions = parseMentions(ta.value);
    if (chip) {
      chip.dataset.kind = mentions.length ? "order" : "chat";
      chip.textContent = mentions.length
        ? "오더 · " + mentions.map(function (m) { return "@" + m; }).join(" ")
        : "채팅";
    }
    if (hint) {
      hint.textContent = mentions.length
        ? "@멘션 오더 → " + roomFilePath(state.roomId) + " + orders/"
        : "Enter 로 전송 → " + roomFilePath(state.roomId);
    }
    $$("#mentionChips .mchip").forEach(function (b) {
      b.classList.toggle("is-on", mentions.indexOf(b.dataset.mention) >= 0);
    });
  }

  function markdownForComposer() {
    var room = roomById(state.roomId);
    var text = $("#composerText").value.trim();
    if (!text) return null;
    return buildDoc(room, kindOf(text), text);
  }

  /* ── 화면: 대시보드 ───────────────────────────────── */
  function renderDashboard() {
    var s = D.summary;
    var kpis = [
      { label: "오늘 증가", value: "+" + num(s.today) + "원", sub: "포인트 " + num(s.todayPoints) + "원 + 사례금 " + num(s.todayFee) + "원", cls: "up" },
      { label: "누적 확정 수익", value: num(s.total) + "원", sub: s.ledgerRows ? "원장 " + num(s.ledgerRows) + "행 기준" : "연결 후 표시", cls: "" },
      { label: "지급 예정", value: num(s.pending) + "원", sub: s.pending == null ? "입금 대기 · 연결 후 표시" : "입금 대기 · 통장 확인 전", cls: "warn" },
      { label: "통장 입금", value: won(s.paid), sub: "포인트는 아직 현금 아님", cls: "" }
    ];
    var box = $("#kpis");
    box.innerHTML = "";
    kpis.forEach(function (k, i) {
      var c = h("div", "kpi" + (i === 1 ? " accent" : ""));
      c.appendChild(h("div", "k-label", k.label));
      c.appendChild(h("div", "k-value", k.value));
      c.appendChild(h("div", "k-sub" + (k.cls ? " " + k.cls : ""), k.sub));
      box.appendChild(c);
    });

    var pf = $("#platforms");
    pf.innerHTML = "";
    (D.platforms || []).forEach(function (p) {
      var c = h("div", "plat");
      var top = h("div", "plat-top");
      var nm = h("div", "plat-name");
      nm.appendChild(h("span", null, p.emoji));
      nm.appendChild(document.createTextNode(p.name));
      top.appendChild(nm);
      top.appendChild(h("span", "tone " + p.stateTone, p.state));
      c.appendChild(top);
      c.appendChild(h("div", "plat-bal", p.balance));
      c.appendChild(h("div", "plat-note", p.note));
      var conf = h("div", "plat-conf");
      conf.appendChild(document.createTextNode("원장 확정 "));
      conf.appendChild(h("b", null, won(p.confirmed)));
      c.appendChild(conf);
      pf.appendChild(c);
    });

    var pr = $("#projects");
    pr.innerHTML = "";
    (D.projects || []).forEach(function (p) {
      var row = h("div", "proj");
      row.appendChild(h("div", "proj-no", p.emoji));
      var body = h("div", "proj-body");
      var title = h("div", "proj-title");
      title.appendChild(h("h4", null, p.no + ". " + p.name));
      title.appendChild(h("span", "tone " + p.tone, p.status));
      body.appendChild(title);
      body.appendChild(h("p", "proj-desc", p.desc));
      var nx = h("div", "proj-next");
      nx.appendChild(document.createTextNode("다음: "));
      nx.appendChild(h("b", null, p.next));
      body.appendChild(nx);
      row.appendChild(body);
      row.appendChild(h("div", "proj-amount", p.amount));
      pr.appendChild(row);
    });

    var ex = $("#extraPipelines");
    ex.innerHTML = "";
    (D.extraPipelines || []).forEach(function (p) {
      var li = h("li");
      li.appendChild(h("b", null, p.name));
      li.appendChild(h("span", null, p.state));
      ex.appendChild(li);
    });
  }

  /* ── 화면: 캘린더 ─────────────────────────────────── */
  var WD = ["일", "월", "화", "수", "목", "금", "토"];

  function renderCalendar() {
    var grid = $("#monthGrid");
    if (!grid) return;
    grid.innerHTML = "";
    WD.forEach(function (w, i) {
      grid.appendChild(h("div", "mhead" + (i === 0 ? " sun" : ""), w));
    });

    var byDate = {};
    (D.calendar || []).forEach(function (e) {
      if (!byDate[e.date]) byDate[e.date] = [];
      byDate[e.date].push(e);
    });

    var startPad = 2; /* 2026-12-01 은 화요일 */
    var days = 31;
    for (var i = 0; i < startPad; i++) grid.appendChild(h("div", "mday empty"));

    for (var d = 1; d <= days; d++) {
      var iso = "2026-12-" + (d < 10 ? "0" + d : d);
      var evs = byDate[iso] || [];
      var cell = h("div", "mday" + (evs.length ? " has" : ""));
      cell.dataset.has = evs.length ? (evs[0].tone || "muted") : "";
      cell.appendChild(h("span", "n", String(d)));
      evs.slice(0, 2).forEach(function (e) {
        cell.appendChild(h("span", "ev " + (e.tone || "muted"), e.short || e.title));
      });
      grid.appendChild(cell);
    }

    var list = $("#calList");
    list.innerHTML = "";
    (D.calendar || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (e) {
      var row = h("div", "cal-item");
      var dt = h("div", "cal-date");
      var parts = e.date.split("-");
      dt.appendChild(document.createTextNode(parts[1] + "/" + parts[2]));
      var wd = new Date(e.date + "T00:00:00+09:00").getDay();
      dt.appendChild(h("small", null, WD[wd] + "요일"));
      row.appendChild(dt);

      var body = h("div", "cal-body");
      var t = h("h4");
      t.appendChild(document.createTextNode(e.title));
      t.appendChild(h("span", "tone " + (e.tone || "muted"), e.tag));
      body.appendChild(t);
      body.appendChild(h("p", null, e.detail));
      row.appendChild(body);
      list.appendChild(row);
    });
  }

  /* ── 화면: 수익원장 ───────────────────────────────── */
  function renderLedger() {
    var s = D.summary;
    var kp = $("#ledgerKpis");
    if (!kp) return;
    kp.innerHTML = "";
    [
      { label: "누적 확정", value: won(s.total), sub: s.total == null ? "연결 후 표시" : "포인트 + 사례금 환산" },
      { label: "오늘", value: "+" + num(s.todayPoints) + "P", sub: "+" + won(s.today) + " (사례금 포함)", cls: "up" },
      { label: "지급 예정", value: won(s.pending), sub: "입금 대기", cls: "warn" }
    ].forEach(function (k) {
      var c = h("div", "kpi");
      c.appendChild(h("div", "k-label", k.label));
      c.appendChild(h("div", "k-value", k.value));
      c.appendChild(h("div", "k-sub" + (k.cls ? " " + k.cls : ""), k.sub));
      kp.appendChild(c);
    });

    var total = (D.share || []).reduce(function (a, x) { return a + (Number(x.value) || 0); }, 0);
    var bars = $("#shareBars");
    bars.innerHTML = "";
    if (!total) {
      bars.appendChild(h("div", "locked-note", "🔒 플랫폼별 비중은 ⚙️ 연결 후 표시됩니다."));
    } else {
      D.share.forEach(function (x) {
        var row = h("div", "bar-row");
        row.appendChild(h("div", "bar-label", x.label));
        var track = h("div", "bar-track");
        var fill = h("div", "bar-fill");
        fill.dataset.pct = String(Math.round((Number(x.value) || 0) / total * 1000) / 10);
        track.appendChild(fill);
        row.appendChild(track);
        var v = h("div", "bar-val");
        v.appendChild(h("b", null, won(x.value)));
        v.appendChild(document.createTextNode(" · " + Math.round((Number(x.value) || 0) / total * 100) + "%"));
        row.appendChild(v);
        bars.appendChild(row);
      });
    }

    var tb = $("#ledgerBody");
    tb.innerHTML = "";
    (D.ledger || []).forEach(function (r) {
      var tr = h("tr");
      tr.appendChild(h("td", null, r.date));
      tr.appendChild(h("td", "plat", r.platform));
      tr.appendChild(h("td", null, r.activity));
      var d = h("td", "num");
      var dspan = h("span", "delta " + (r.tone || "muted"), r.delta == null ? "***" : (r.delta > 0 ? "+" + num(r.delta) : "0"));
      d.appendChild(dspan);
      tr.appendChild(d);
      tr.appendChild(h("td", "num", num(r.total)));
      tb.appendChild(tr);
    });
  }

  function animateBars() {
    $$(".bar-fill").forEach(function (f) {
      var pct = f.dataset.pct || "0";
      f.style.width = "0%";
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { f.style.width = pct + "%"; });
      });
    });
  }

  /* ── 화면: 연결 ───────────────────────────────────── */
  /* ── 화면: FreeRun 30단 상태판 ────────────────────────
     · 스냅샷(D.freerun)만 있어도 30단 구조를 그리고 상태는 '미확인'으로 둔다.
     · 토큰이 있으면 Hub 의 office/data/freerun-status.json 을 읽어 실제 상태로 다시 그린다.
     · 지시를 적어 '오더로 보내기'를 누르면 orders/ 에 Route: freerun 오더를 커밋한다.
     ------------------------------------------------------------ */
  var LS_FR_MODE = "jiwan-office-freerun-mode";
  var LS_FR_MODEL = "jiwan-office-freerun-model";
  var frLive = { status: null, byRank: {}, on: false, timer: null };

  function frSnap() { return D.freerun || null; }

  function frModes() { var f = frSnap(); return (f && f.modes) || []; }
  function frTiers() { var f = frSnap(); return (f && f.tiers) || []; }
  function frSlots() { var f = frSnap(); return (f && f.slots) || []; }

  function frModeGet() {
    var saved = null;
    try { saved = localStorage.getItem(LS_FR_MODE); } catch (e) { saved = null; }
    var ok = frModes().some(function (m) { return m.id === saved; });
    return ok ? saved : "auto";
  }
  function frModeSet(id) {
    try { localStorage.setItem(LS_FR_MODE, id); } catch (e) { /* noop */ }
  }
  function frModelGet() {
    var saved = null;
    try { saved = localStorage.getItem(LS_FR_MODEL); } catch (e) { saved = null; }
    var has = frSlots().some(function (s) { return s.id === saved; });
    return has ? saved : (frSlots()[0] || {}).id || "";
  }
  function frModelSet(id) {
    try { localStorage.setItem(LS_FR_MODEL, id); } catch (e) { /* noop */ }
  }

  function frSlotStatus(rank) {
    if (frLive.on && frLive.byRank[rank]) return frLive.byRank[rank].status || "unknown";
    var f = frSnap();
    if (!f || !f.status) return "unknown";
    return f.status[rank] || "unknown";
  }
  function frSlotUsed(rank) {
    if (frLive.on && frLive.byRank[rank]) return frLive.byRank[rank].used || 0;
    var f = frSnap();
    if (!f || !f.used) return 0;
    return f.used[rank] || 0;
  }
  function frSlotNote(rank) {
    if (frLive.on && frLive.byRank[rank]) return frLive.byRank[rank].note || "";
    return "";
  }

  var FR_STATUS_LABEL = { idle: "대기", ready: "사용중", exhausted: "✕ 소진", unknown: "미확인" };

  function frUntilReset() {
    var n = kstNow();
    var hh = parseInt(n.hhmmss.slice(0, 2), 10);
    var mm = parseInt(n.hhmmss.slice(2, 4), 10);
    var ss = parseInt(n.hhmmss.slice(4, 6), 10);
    return 86400 - (hh * 3600 + mm * 60 + ss);
  }
  function frHMS(sec) {
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    if (h > 0) return h + "시간 " + m + "분";
    return m + "분";
  }

  function frCounts() {
    var slots = frSlots();
    var out = { total: slots.length, exhausted: 0, ready: 0, idle: 0, unknown: 0, used: 0 };
    slots.forEach(function (s) {
      var st = frSlotStatus(s.rank);
      if (st === "exhausted") out.exhausted++;
      else if (st === "ready") out.ready++;
      else if (st === "idle") out.idle++;
      else out.unknown++;
      out.used += frSlotUsed(s.rank);
    });
    return out;
  }

  function frKpi(label, value, sub, accent) {
    var box = h("div", "kpi" + (accent ? " accent" : ""));
    box.appendChild(h("div", "k-label", label));
    var v = h("div", "k-value");
    v.appendChild(document.createTextNode(value));
    box.appendChild(v);
    if (sub) box.appendChild(h("div", "k-sub", sub));
    return box;
  }

  function renderFreerunKpis() {
    var box = $("#frKpis");
    if (!box) return;
    var c = frCounts();
    var alive = c.total - c.exhausted;
    var unknownAll = c.unknown === c.total;
    box.innerHTML = "";
    box.appendChild(frKpi("살아있는 슬롯", unknownAll ? "—" : (alive + " / " + c.total),
      unknownAll ? "러너를 돌리면 채워집니다" : (c.exhausted ? c.exhausted + "개는 오늘 소진" : "소진 없음"), true));
    box.appendChild(frKpi("오늘 소진 (✕)", String(c.exhausted), "KST 00:00 에 복구"));
    box.appendChild(frKpi("오늘 시도", String(c.used), "건너뛴 슬롯 제외"));
    var left = frUntilReset();
    box.appendChild(frKpi("자정까지", frHMS(left), "일일 카운터 리셋"));

    var badge = $("#frBadge");
    if (badge) badge.textContent = unknownAll ? "미확인" : (alive + "/" + c.total);
  }

  function renderFreerunFlow() {
    var box = $("#frFlow");
    if (!box) return;
    box.innerHTML = "";
    var steps = [
      ["지시", "회의실 · 이 화면"],
      ["오더", "orders/ (Route: freerun)"],
      ["러너", "run_order.py · 데스크톱"],
      ["순위", "1 → 30 (모드에 따라)"],
      ["결과", "results/ + 상태판"]
    ];
    steps.forEach(function (pair, i) {
      if (i) box.appendChild(h("span", "fr-arrow", "→"));
      var node = h("span", "fr-node");
      node.appendChild(document.createTextNode(pair[0]));
      node.appendChild(h("em", null, pair[1]));
      box.appendChild(node);
    });
  }

  function renderFreerunModes() {
    var box = $("#frModes");
    if (!box) return;
    var current = frModeGet();
    box.innerHTML = "";
    frModes().forEach(function (m) {
      var b = h("button", "fr-mode");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", m.id === current ? "true" : "false");
      b.setAttribute("data-mode", m.id);
      b.appendChild(h("b", null, (m.emoji ? m.emoji + " " : "") + m.label));
      b.appendChild(h("span", null, m.use || ""));
      if (m.cli) {
        var code = h("code", null, m.cli);
        b.appendChild(code);
      }
      b.addEventListener("click", function () {
        frModeSet(m.id);
        renderFreerunModes();
      });
      box.appendChild(b);
    });

    var mode = frModeGet();
    var def = null;
    frModes().forEach(function (m) { if (m.id === mode) def = m; });
    if ($("#frModeHelp")) {
      $("#frModeHelp").textContent = def ? (def.cli || def.label) : "";
    }

    var fixedRow = $("#frFixedRow");
    if (fixedRow) fixedRow.hidden = mode !== "fixed";
    var sel = $("#frModel");
    if (sel) {
      var keep = frModelGet();
      sel.innerHTML = "";
      frSlots().forEach(function (s) {
        var o = document.createElement("option");
        o.value = s.id;
        o.textContent = s.rank + "순위 · " + s.id + " (" + (s.limit || "") + ")";
        if (s.id === keep) o.selected = true;
        sel.appendChild(o);
      });
      sel.onchange = function () { frModelSet(sel.value); };
    }
  }

  function renderFreerunTiers() {
    var box = $("#frTiers");
    if (!box) return;
    box.innerHTML = "";
    frTiers().forEach(function (t) {
      var panel = h("div", "panel fr-tier");
      var head = h("div", "panel-head");
      var left = h("div");
      left.appendChild(h("h3", null, (t.emoji ? t.emoji + " " : "") + t.label + " (" + t.from + "~" + t.to + "순위)"));
      head.appendChild(left);
      head.appendChild(h("span", "fr-tier-note", t.note || ""));
      panel.appendChild(head);

      var rows = h("div", "fr-rows");
      frSlots().forEach(function (s) {
        if (s.tier !== t.id) return;
        var st = frSlotStatus(s.rank);
        var row = h("div", "fr-slot");
        row.setAttribute("data-s", st);
        row.appendChild(h("div", "fr-rank", String(s.rank)));
        var model = h("div", "fr-model");
        model.appendChild(document.createTextNode(s.id));
        if (s.note) model.appendChild(h("small", null, s.note));
        row.appendChild(model);
        var used = frSlotUsed(s.rank);
        var limitText;
        if (s.unlimited) limitText = "∞" + (used ? " · " + used + "회" : "");
        else if (s.dailyLimit) limitText = used + " / " + s.dailyLimit + "회";
        else limitText = s.limit || "";
        row.appendChild(h("div", "fr-limit", limitText));
        var chip = h("span", "fr-chip", FR_STATUS_LABEL[st] || st);
        chip.setAttribute("data-s", st);
        if (frSlotNote(s.rank)) chip.title = frSlotNote(s.rank);
        row.appendChild(chip);
        rows.appendChild(row);
      });
      panel.appendChild(rows);
      box.appendChild(panel);
    });
  }

  function renderFreerunLast() {
    var box = $("#frLast");
    if (!box) return;
    box.innerHTML = "";
    var f = frSnap();
    var live = frLive.on ? frLive.status : null;
    var run = (live && live.last_run) || (f && f.lastRun) || null;
    var asof = $("#frLastAsOf");
    if (!run) {
      if (asof) asof.textContent = "아직 없음";
      box.appendChild(h("p", "fr-note", (live && live.note) || (f && f.note) || "데스크톱 러너를 한 번 돌리면 여기에 마지막 실행이 남습니다."));
      return;
    }
    if (asof) asof.textContent = (run.finished_at || "") + " KST";
    var head = h("div", "fr-runhead");
    head.appendChild(h("b", null, run.order_id ? "오더 " + run.order_id : "지시 실행"));
    head.appendChild(document.createTextNode("· 모드 " + run.mode));
    head.appendChild(document.createTextNode("· " + (run.ok ? "성공" : "막힘")));
    if (run.slot) head.appendChild(document.createTextNode("· " + run.slot.rank + "순위 " + run.slot.model));
    head.appendChild(document.createTextNode("· 시도 " + (run.tried || 0) + "회"));
    box.appendChild(head);

    var attempts = h("div", "fr-attempts");
    (run.attempts || []).forEach(function (a) {
      var chip = h("span", "fr-attempt", a.rank + "위 " + (a.status === "ok" ? "✓" : (a.status === "skipped" ? "건너뜀" : "✕")));
      chip.setAttribute("data-k", a.status === "ok" ? "ok" : (a.code === "rate_limit" ? "rate_limit" : (a.status === "skipped" ? "skipped" : "err")));
      chip.title = a.model;
      attempts.appendChild(chip);
    });
    box.appendChild(attempts);
  }

  function renderFreerunLanes() {
    var box = $("#frLanes");
    if (!box) return;
    box.innerHTML = "";
    var f = frSnap();
    var lanes = (f && f.routing && f.routing.lanes) || [];
    lanes.forEach(function (lane) {
      var card = h("div", "fr-lane");
      card.appendChild(h("h4", null, lane.label + (lane.tag ? " · " + lane.tag : "")));
      card.appendChild(h("p", "fr-lane-where", lane.where || ""));
      var ul = h("ul");
      (lane.owns || []).forEach(function (x) { ul.appendChild(h("li", null, x)); });
      card.appendChild(ul);
      if ((lane.not || []).length) card.appendChild(h("p", "fr-lane-not", "맡지 않음: " + lane.not.join(" · ")));
      box.appendChild(card);
    });
    if ($("#frRule")) $("#frRule").textContent = (f && f.routing && f.routing.rule) || "";
  }

  function renderFreerun() {
    if (!$("#frKpis")) return;
    var f = frSnap();
    var asof = $("#frAsOf");
    if (asof) {
      if (frLive.on && frLive.status) {
        asof.textContent = "Hub 최신 · " + (frLive.status.generated_at || "") + " KST";
      } else if (f && f.generatedAt) {
        asof.textContent = "스냅샷 · " + f.generatedAt + " KST";
      } else {
        asof.textContent = "미확인";
      }
    }
    renderFreerunKpis();
    renderFreerunFlow();
    renderFreerunModes();
    renderFreerunTiers();
    renderFreerunLast();
    renderFreerunLanes();
  }

  /* Hub 의 실제 상태판을 읽어 화면을 다시 그린다 */
  function loadFreerunStatus() {
    if (!state.token) {
      frLive.on = false;
      frLive.status = null;
      frLive.byRank = {};
      renderFreerun();
      return Promise.resolve(false);
    }
    return gh("/repos/" + REPO + "/contents/office/data/freerun-status.json?ref=" + D.meta.branch)
      .then(function (file) {
        var doc = null;
        try { doc = JSON.parse(b64decodeUtf8((file && file.content) || "")); } catch (e) { doc = null; }
        if (!doc) throw new Error("상태판 형식을 읽지 못했습니다.");
        var byRank = {};
        (doc.slots || []).forEach(function (s) { byRank[s.rank] = s; });
        frLive.status = doc;
        frLive.byRank = byRank;
        frLive.on = true;
        renderFreerun();
        return true;
      })
      .catch(function () {
        frLive.on = false;
        frLive.status = null;
        frLive.byRank = {};
        renderFreerun();
        return false;
      });
  }

  function frCommandText() {
    var text = ($("#frText") && $("#frText").value || "").trim();
    var mode = frModeGet();
    var cmd = "python automation/office-freerun/run_order.py";
    if (mode === "fixed") cmd += " --mode fixed --model " + frModelGet();
    else if (mode === "free") cmd += " --mode free";
    cmd += " --text \"" + (text || "지시를 여기에") + "\"";
    return cmd;
  }

  function frBuildOrder(text) {
    var t = kstNow();
    var stamp = t.date.replace(/-/g, "") + "-" + t.hhmmss;
    var mode = frModeGet();
    var model = mode === "fixed" ? frModelGet() : "(자동)";
    var id = "FR-" + stamp;
    var path = "orders/" + t.date + "-freerun-" + t.hhmmss + ".md";
    var md = [
      "---",
      "id: " + id,
      "kind: order",
      "route: freerun",
      "mode: " + mode,
      "model: " + model,
      "assignees: [데스크톱]",
      "status: 대기",
      "created: " + t.iso,
      "attempts: 0",
      "retryable: true",
      "result_path: " + orderResultPath(id, t.date, false),
      'parent: ""',
      "collab: single",
      "---",
      "",
      "# Order: " + id,
      "",
      "- **Route:** freerun",
      "- **Mode:** " + mode,
      "- **Model:** " + model,
      "- **Assignee:** 데스크톱 김지 (FreeRun 30단)",
      "- **Requires approval:** 코드 수정·테스트까지. 결제·계정·본인인증·외부 게시가 나오면 멈추고 물어봅니다.",
      "",
      "## 지시",
      text,
      "",
      "## 완료 조건",
      "- 순위대로 시도한 기록(시도표)과 최종 성공 순위를 `" + orderResultPath(id, t.date, false) + "` 에 남깁니다.",
      "- 종료 코드 0 + 출력 + 결과 파일이 모두 있을 때만 '완료'. 상태는 `orders/status/" + id + "/desktop.json`.",
      "- 테스트가 있으면 실제로 돌린 결과를 함께 적습니다.",
      ""
    ].join("\n");
    return { id: id, path: path, md: md, mode: mode, model: model };
  }

  function frSendOrder() {
    var text = ($("#frText") && $("#frText").value || "").trim();
    if (!text) { toast("먼저 시킬 일을 적어 주세요.", true); return; }
    var order = frBuildOrder(text);
    if (!state.token) {
      toast("Hub 토큰이 없어 오더를 커밋하지 못했습니다. ⚙️ 연결 탭에서 토큰을 넣거나 'PC 명령 복사'로 바로 실행하세요.", true);
      return;
    }
    var btn = $("#frSend");
    if (btn) btn.disabled = true;
    gh("/repos/" + REPO + "/contents/" + encodeURI(order.path), {
      method: "PUT",
      body: {
        message: "orders: FreeRun 오더 " + order.id + " (" + order.mode + ")",
        content: toBase64(order.md),
        branch: D.meta.branch
      }
    }).then(function () {
      if ($("#frText")) $("#frText").value = "";
      if ($("#frHint")) {
        $("#frHint").textContent = order.path + " 에 커밋했습니다. 데스크톱에서 `python automation/office-freerun/run_order.py --watch-once --push` 를 돌리면 집어 갑니다.";
      }
      toast("오더를 보냈습니다: " + order.path);
      if (typeof refreshFiles === "function") refreshFiles();
    }).catch(function (err) {
      toast("오더 커밋 실패: " + (err.message || "알 수 없는 오류") + " — 화면은 그대로입니다.", true);
    }).then(function () {
      if (btn) btn.disabled = false;
    });
  }

  function bindFreerun() {
    if ($("#frSend")) $("#frSend").addEventListener("click", frSendOrder);
    if ($("#frCopyCmd")) {
      $("#frCopyCmd").addEventListener("click", function () {
        var cmd = frCommandText();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(cmd).then(function () { toast("PC 명령을 복사했습니다."); },
            function () { fallbackCopy(cmd); });
        } else {
          fallbackCopy(cmd);
        }
      });
    }
    if ($("#frTiers")) {
      frLive.timer = setInterval(function () {
        if (state.view !== "freerun") return;
        renderFreerunKpis();
      }, 60000);
    }
  }

  function renderFiles() {
    var grid = $("#filesGrid");
    if (!grid) return;
    grid.innerHTML = "";
    var groups = [
      { key: "office/rooms", title: "office/rooms", desc: "방별 채팅 JSON" },
      { key: "orders", title: "orders", desc: "오더 (멘션 시 자동 생성)" },
      { key: "notes", title: "notes", desc: "메모·현황판" },
      { key: "results", title: "results", desc: "결과 파일" }
    ];
    groups.forEach(function (g) {
      var col = h("div", "file-col");
      var hd = h("h4");
      hd.appendChild(document.createTextNode(g.title + "/"));
      hd.appendChild(h("span", null, g.desc));
      col.appendChild(hd);
      var list = (state.files && state.files[g.key]) ? state.files[g.key] : (D.hubFiles && D.hubFiles[g.key]);
      if (!list || !list.length) {
        col.appendChild(h("div", "file-empty", state.token ? "아직 파일이 없습니다." : "🔒 Hub 연결 후 표시"));
      } else {
        var ul = h("ul");
        list.slice(0, 10).forEach(function (name) {
          var li = h("li");
          var a = h("a", null, name);
          a.href = "https://github.com/" + REPO + "/blob/" + D.meta.branch + "/" + g.key + "/" + name;
          a.target = "_blank";
          a.rel = "noreferrer noopener";
          a.title = name;
          li.appendChild(a);
          ul.appendChild(li);
        });
        col.appendChild(ul);
      }
      grid.appendChild(col);
    });
  }

  function refreshFiles() {
    if (!state.token) return Promise.resolve();
    var dirs = ["office/rooms", "orders", "notes", "results"];
    return Promise.all(dirs.map(function (dir) {
      return gh("/repos/" + REPO + "/contents/" + dir + "?ref=" + D.meta.branch)
        .then(function (items) {
          if (!Array.isArray(items)) return [];
          return items.filter(function (x) { return x.type === "file"; })
            .map(function (x) { return x.name; })
            .sort().reverse();
        })
        .catch(function () { return null; });
    })).then(function (res) {
      var f = {};
      dirs.forEach(function (d, i) { f[d] = res[i] || (D.hubFiles && D.hubFiles[d]) || []; });
      state.files = f;
      renderFiles();
      renderRailFiles();
    });
  }

  /* ── 공개판: Hub 실데이터 읽기 ────────────────────── */
  function fetchHubOfficeData() {
    return gh("/repos/" + REPO + "/contents/office/assets/data.js?ref=" + BASE.meta.branch + "&t=" + Date.now())
      .then(function (file) {
        if (!file || !file.content) throw new Error("office/assets/data.js 를 읽지 못했습니다.");
        var src = b64decodeUtf8(file.content);
        if (src.length > 2000000) throw new Error("데이터 파일이 너무 큽니다.");
        /* Hub 의 data.js 는 JS 리터럴이라 JSON.parse 대신 별도 window 로 실행해 읽는다.
           이 페이지의 스크립트와 같은 출처(지완 님의 비공개 Hub)에서 온 파일이다. */
        var box = {};
        var data;
        try {
          data = new Function("window", "self", "globalThis", src + "\nreturn window.OFFICE_DATA;")(box, box, box);
        } catch (e) {
          throw new Error("데이터 형식을 해석하지 못했습니다.");
        }
        if (!data || !Array.isArray(data.rooms) || !data.rooms.length) throw new Error("방 목록이 비어 있습니다.");
        return data;
      });
  }

  function applyData(next, live) {
    var savedCustom = readJSON(LS_ROOMS, null) || {};
    D = next;
    isLive = !!live;
    document.body.classList.toggle("is-live", isLive);

    var rooms = next.rooms.map(function (r) {
      return { id: r.id, name: r.name, emoji: r.emoji, people: r.people, role: r.role, desc: r.desc, on: r.on, tag: r.tag };
    });
    (savedCustom.custom || []).forEach(function (r) { rooms.push(r); });

    state.rooms = rooms;
    state.messages = {};
    state.seedMsgs = {};
    next.rooms.forEach(function (r) {
      state.seedMsgs[r.id] = (r.seed || []).map(function (m) { return seedToView(m, r.id); });
    });
    rooms.forEach(function (r) { state.messages[r.id] = (state.seedMsgs[r.id] || []).slice(); });
    if (!rooms.some(function (r) { return r.id === state.roomId; })) state.roomId = rooms[0].id;

    var sm = next.summary || {};
    if ($("#badgeTotal")) $("#badgeTotal").textContent = won(sm.total);
    var asof = sm.snapshot || "";
    var d1 = $("#dashAsOf"); if (d1) d1.textContent = "기준 " + asof + " KST";
    var d2 = $("#railAsOf"); if (d2) d2.textContent = asof;
    var d3 = $("#mapAsOf"); if (d3) d3.textContent = "본부 " + rooms.length + "실 · " + asof;
    var lt = $("#ledgerAsOf");
    if (lt) lt.textContent = sm.total == null ? "🔒 연결 전 비공개" : (num(sm.ledgerRows) + "행 · 누적 " + won(sm.total));
    var ht = $("#hqToday"); if (ht) ht.textContent = sm.submittedToday == null ? "—" : String(sm.submittedToday);
    var dn = $("#dashNote");
    if (dn) {
      dn.textContent = next.meta.masked
        ? "공개용 화면이라 금액은 ***로 표시됩니다. 연결하면 원장에 확정 기록된 값과 지급 예정액을 구분해 보여 줍니다."
        : "실제 통장 입금은 아직 " + won(sm.paid) + "입니다. 아래 수치는 원장에 확정 기록된 값과 지급 예정액을 구분해 표시합니다.";
    }

    renderDashboard();
    renderCalendar();
    renderLedger();
    renderRooms();
    renderMap();
    renderFiles();
    renderFreerun();
    if (state.token) { loadRoom(state.roomId, { silent: true }); loadFreerunStatus(); }
  }

  function connect() {
    var input = $("#tokenInput");
    var typed = input.value.trim();
    if (typed) {
      state.token = typed;
      saveToken(typed, !!($("#tokenRemember") && $("#tokenRemember").checked));
    } else if (!state.token) {
      setStatus("err", "토큰을 입력해 주세요. github.com → Settings → Developer settings → Fine-grained tokens 에서 만들 수 있습니다.");
      return;
    }
    setStatus("", "연결 확인 중…");
    ensureRepo().then(function (repo) {
      var afterLive = function () {
        setStatus("ok", "연결됐습니다. " + repo.full_name + " · " + (repo.private ? "비공개" : "공개") + " · 기본 브랜치 " + repo.default_branch + " — 이 방의 채팅을 Hub 파일에서 읽습니다." +
          (/^gh[opsu]_/.test(state.token || "") ? " ⚠️ 클래식 토큰(ghp_)은 모든 저장소 권한을 가집니다. kimgemji/Hub 하나·Contents 권한만 준 fine-grained 토큰(github_pat_)으로 바꾸길 권합니다." : ""));
        input.value = "";
        input.placeholder = "저장된 토큰을 쓰는 중";
        notifyAuth();
        return refreshFiles().then(function () { return loadRoom(state.roomId, { silent: true }); });
      };
      if (BASE.meta.masked && !isLive) {
        setStatus("", "Hub에서 실제 내역을 읽는 중…");
        return fetchHubOfficeData().then(function (live) {
          applyData(live, true);
          return afterLive();
        }, function (err) {
          setStatus("err", "저장소는 연결됐지만 office/assets/data.js 를 읽지 못했습니다: " + (err.message || "알 수 없는 오류") + " — 가려진 스냅샷으로 계속 표시합니다.");
          input.value = "";
          input.placeholder = "저장된 토큰을 쓰는 중";
          return refreshFiles().then(function () { return loadRoom(state.roomId, { silent: true }); });
        });
      }
      return afterLive();
    }).catch(function (err) {
      state.token = null;
      saveToken(null);
      setBadge("error", "연결 실패");
      setStatus("err", "연결하지 못했습니다: " + (err.message || "알 수 없는 오류") + " — 토큰 권한(Contents)과 저장소 이름을 확인해 주세요.");
      paintSync();
    });
  }

  function setStatus(cls, text) {
    var el = $("#connectStatus");
    if (!el) return;
    el.className = "status-line" + (cls ? " " + cls : "");
    el.textContent = text;
  }

  function disconnect() {
    state.token = null;
    state.repo = null;
    state.files = null;
    state.chat = {};
    saveToken(null);
    var input = $("#tokenInput");
    input.value = "";
    input.placeholder = "github_pat_...";
    if (BASE.meta.masked) applyData(BASE, false);
    setBadge("offline", BASE.meta.masked ? "공개용 · 금액 비공개" : "오프라인 스냅샷");
    if ($("#connectState")) $("#connectState").textContent = "연결 안 됨";
    if ($("#railHub")) $("#railHub").textContent = BASE.meta.masked ? "공개용" : "오프라인";
    setStatus("", "연결을 해제했습니다. 토큰은 이 브라우저에서 지웠고, 화면은 내장 스냅샷으로 돌아갔습니다.");
    notifyAuth();
    renderRooms();
    renderFiles();
    renderRailFiles();
    paintSync();
  }

  /* ── 자동 새로고침 ────────────────────────────────── */
  function setPoll(on) {
    state.poll = !!on;
    try { localStorage.setItem(LS_POLL, state.poll ? "1" : "0"); } catch (e) { /* noop */ }
    var btn = $("#btnAutoPoll");
    if (btn) {
      btn.setAttribute("aria-pressed", state.poll ? "true" : "false");
      btn.classList.toggle("is-on", state.poll);
      btn.textContent = state.poll ? "⏱ 자동 20초 ON" : "⏱ 자동 20초";
    }
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    if (state.poll) {
      state.pollTimer = setInterval(function () {
        if (state.view !== "rooms" || !state.token) return;
        loadRoom(state.roomId, { silent: true });
      }, POLL_MS);
    }
  }

  /* ── 초기화 ───────────────────────────────────────── */
  function bind() {
    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { setView(b.dataset.view); });
    });
    $("#roomTabs").addEventListener("scroll", updateStripFades, { passive: true });
    window.addEventListener("resize", updateStripFades);

    $("#roomTabs").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var idx = state.rooms.findIndex(function (r) { return r.id === state.roomId; });
      var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + state.rooms.length) % state.rooms.length;
      state.roomId = state.rooms[next].id;
      renderRooms();
      if (state.token) loadRoom(state.roomId, { silent: true });
      var active = $(".room.is-active");
      if (active) active.focus();
    });

    var ta = $("#composerText");
    ta.addEventListener("input", function () { autoGrow(ta); updateKindChip(); });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    var chips = $("#mentionChips");
    if (chips) {
      chips.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-mention]");
        if (!b) return;
        insertAtCursor(ta, "@" + b.dataset.mention + " ");
      });
    }

    $("#btnSend").addEventListener("click", function () { sendMessage(); });
    $("#btnPost").addEventListener("click", keepLocal);

    $("#btnCopy").addEventListener("click", function () {
      var md = markdownForComposer();
      if (!md) { toast("복사할 내용을 먼저 적어 주세요.", true); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(function () {
          toast("마크다운을 복사했습니다.");
        }).catch(function () { fallbackCopy(md); });
      } else {
        fallbackCopy(md);
      }
    });
    $("#btnSave").addEventListener("click", function () {
      var md = markdownForComposer();
      if (!md) { toast("저장할 내용을 먼저 적어 주세요.", true); return; }
      var room = roomById(state.roomId);
      var blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = docPath(room, kindOf($("#composerText").value)).split("/").pop();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast("저장했습니다: " + a.download);
    });

    $("#quickOrders").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-fill]");
      if (!b) return;
      ta.value = b.dataset.fill;
      autoGrow(ta);
      updateKindChip();
      ta.focus();
      try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (err) { /* noop */ }
      if (window.innerWidth < 700) $("#roomBody").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("#btnRoomRefresh").addEventListener("click", function () {
      if (!state.token) {
        toast("먼저 토큰을 연결해 주세요. (⚙️ 연결 탭)", true);
        return;
      }
      loadRoom(state.roomId, { silent: false }).then(function (doc) {
        if (doc) toast("이 방의 Hub 기록을 다시 읽었습니다 — " + roomFilePath(state.roomId));
      });
    });

    $("#btnAutoPoll").addEventListener("click", function () {
      if (!state.poll && !state.token) {
        toast("자동 새로고침은 Hub 연결 후에 쓸 수 있습니다.", true);
        return;
      }
      setPoll(!state.poll);
      toast(state.poll ? "20초마다 이 방의 새 메시지를 확인합니다." : "자동 새로고침을 껐습니다.");
    });

    bindFreerun();

    $("#btnConnect").addEventListener("click", connect);
    $("#btnDisconnect").addEventListener("click", disconnect);
    $("#btnRefresh").addEventListener("click", function () {
      if (!state.token) { toast("먼저 토큰을 연결해 주세요.", true); return; }
      refreshFiles().then(function () { toast("Hub 파일 목록을 새로 읽었습니다."); });
    });
    $("#tokenInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); connect(); }
    });
  }

  function fallbackCopy(text) {
    var t = document.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(t);
    toast(ok ? "마크다운을 복사했습니다." : "복사하지 못했습니다. .md 저장을 사용해 주세요.", !ok);
  }

  function init() {
    loadRooms();
    loadChatLocal();
    state.token = loadToken();
    if ($("#tokenRemember")) {
      $("#tokenRemember").checked = tokenRemembered();
      $("#tokenRemember").addEventListener("change", function () {
        if (state.token) {
          saveToken(state.token, this.checked);
          toast(this.checked ? "이 브라우저에 기억합니다 (localStorage)." : "이 탭에서만 씁니다 — 탭을 닫으면 토큰이 지워집니다.");
        }
      });
    }
    if ($("#badgeTotal")) $("#badgeTotal").textContent = won(D.summary.total);

    applyRoomData(state.roomId, emptyRoom(state.roomId));
    renderDashboard();
    renderCalendar();
    renderLedger();
    renderRooms();
    renderMap();
    renderFiles();
    renderFreerun();
    updateKindChip();

    bind();

    var hash = (location.hash || "").replace("#", "");
    var saved = null;
    try { saved = localStorage.getItem(LS_VIEW); } catch (e) { saved = null; }
    setView(hash || saved || "map", { keepScroll: true });
    window.scrollTo({ top: 0 });

    var pollWanted = false;
    try { pollWanted = localStorage.getItem(LS_POLL) === "1"; } catch (e) { pollWanted = false; }

    if (state.token) {
      setStatus("", "저장된 토큰으로 연결을 확인하는 중…");
      ensureRepo().then(function () {
        $("#tokenInput").placeholder = "저장된 토큰을 쓰는 중";
        var finish = function () {
          setStatus("ok", "저장된 토큰으로 연결돼 있습니다. " + REPO + " · " + D.meta.branch);
          setPoll(pollWanted);
          notifyAuth();
          return refreshFiles().then(function () { return loadRoom(state.roomId, { silent: true }); });
        };
        if (BASE.meta.masked && !isLive) {
          return fetchHubOfficeData().then(function (live) {
            applyData(live, true);
            return finish();
          }, function (err) {
            setStatus("err", "저장소는 연결됐지만 office/assets/data.js 를 읽지 못했습니다: " + (err.message || "") + " — 가려진 화면으로 계속 표시합니다.");
            return finish();
          });
        }
        return finish();
      }).catch(function () {
        setBadge("error", BASE.meta.masked ? "연결 실패 · 가림 화면" : "연결 실패 · 스냅샷");
        setStatus("err", "저장된 토큰이 만료됐거나 권한이 없습니다. 새 토큰을 넣어 주세요. (그동안 화면은 스냅샷으로 동작합니다)");
        paintSync();
      });
    } else {
      setBadge("offline", BASE.meta.masked ? "공개용 · 금액 비공개" : "오프라인 스냅샷");
      if ($("#railHub")) $("#railHub").textContent = BASE.meta.masked ? "공개용" : "오프라인";
      setStatus("", BASE.meta.masked
        ? "아직 연결하지 않았습니다. 토큰 없이도 이 화면은 금액을 가린 공개용 스냅샷으로 동작합니다."
        : "아직 연결하지 않았습니다. 토큰 없이도 이 화면은 내장 스냅샷(11/30 16:48)으로 동작합니다.");
      paintSync();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* ── 김지완 AI 오피스 · app.js (공개 배포판) ──────────────────
   · 토큰 없음  : 금액을 가린 스냅샷(data.js)으로 모든 화면 동작
   · 토큰 있음  : kimgemji/Hub 의 office/assets/data.js 를 읽어 실제 값으로
                  다시 그리고, notes/·orders/·results/ 목록을 읽고 커밋
   · 토큰은 localStorage 에만 저장하고 api.github.com 외에는 보내지 않는다.
   ------------------------------------------------------------ */
(function () {
  "use strict";

  /* BASE = 금액·일정을 가린 공개용 스냅샷, D = 지금 화면이 쓰는 데이터 */
  var BASE = window.OFFICE_DATA;
  var D = BASE;
  var isLive = false;
  var LS_TOKEN = "jiwan-office-gh-token";
  var LS_ROOMS = "jiwan-office-rooms-v1";
  var LS_VIEW = "jiwan-office-view";

  var state = {
    view: "rooms",
    roomId: D.rooms[0].id,
    kind: "order",
    token: null,
    repo: null,
    files: null,
    rooms: [],
    messages: {},
    busy: false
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

  /* ── 한국 시간 ─────────────────────────────────────── */
  function kstNow() {
    var d = new Date();
    var f = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    });
    var p = {};
    f.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var hour24 = parseInt(p.hour, 10) % 24;
    var ampm = hour24 < 12 ? "오전" : "오후";
    var h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return {
      date: p.year + "-" + p.month + "-" + p.day,
      hhmm: p.hour + p.minute,
      iso: p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute + ":00+09:00",
      human: ampm + " " + h12 + ":" + p.minute
    };
  }

  /* ── 토스트 / 모달 ─────────────────────────────────── */
  var toastTimer = null;
  function toast(msg, bad) {
    var t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 3400);
  }

  function askConfirm(title, body, okLabel) {
    return new Promise(function (resolve) {
      var modal = $("#modal");
      $("#modalTitle").textContent = title;
      $("#modalBody").textContent = body;
      $("#modalOk").textContent = okLabel || "확인";
      modal.hidden = false;
      function done(v) {
        modal.hidden = true;
        $("#modalOk").removeEventListener("click", onOk);
        $("#modalCancel").removeEventListener("click", onNo);
        modal.removeEventListener("click", onBg);
        document.removeEventListener("keydown", onKey);
        resolve(v);
      }
      function onOk() { done(true); }
      function onNo() { done(false); }
      function onBg(e) { if (e.target === modal) done(false); }
      function onKey(e) { if (e.key === "Escape") done(false); }
      $("#modalOk").addEventListener("click", onOk);
      $("#modalCancel").addEventListener("click", onNo);
      modal.addEventListener("click", onBg);
      document.addEventListener("keydown", onKey);
      $("#modalOk").focus();
    });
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

  function loadToken() {
    try { return localStorage.getItem(LS_TOKEN) || null; } catch (e) { return null; }
  }
  function saveToken(t) {
    try {
      if (t) localStorage.setItem(LS_TOKEN, t);
      else localStorage.removeItem(LS_TOKEN);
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
      $("#railHub").textContent = "실시간";
      $("#connectState").textContent = "연결됨 · " + (repo.private ? "비공개 저장소" : "공개 저장소");
      return repo;
    });
  }

  function setBadge(stateName, text) {
    var b = $("#hubBadge");
    if (!b) return;
    b.dataset.state = stateName;
    $("#hubBadgeText").textContent = text;
    var hq = $("#hqConn");
    if (hq) hq.textContent = stateName === "live" ? "Hub 실시간 연결" : (stateName === "error" ? "연결 실패 · 가림 화면" : (D.meta.masked ? "공개용 스냅샷" : "오프라인 스냅샷"));
  }

  /* ── 문서 생성 ────────────────────────────────────── */
  function roomById(id) {
    for (var i = 0; i < state.rooms.length; i++) {
      if (state.rooms[i].id === id) return state.rooms[i];
    }
    return state.rooms[0];
  }

  function buildDoc(room, kind, text) {
    var t = kstNow();
    var isOrder = kind === "order";
    var head = [
      "---",
      'title: "' + (isOrder ? "오더" : "메모") + " · " + room.name + " · " + t.date + '"',
      "kind: " + (isOrder ? "order" : "note"),
      "room: " + room.name,
      "created: " + t.iso,
      "source: 김지완 AI 오피스",
      "---",
      "",
      "# " + (isOrder ? "오더" : "메모") + " — " + room.name,
      "",
      "- 작성: 김지완 (" + t.date + " " + t.hhmm + " KST)",
      "- 방 역할: " + room.role,
      ""
    ].join("\n");
    var tail = isOrder
      ? "\n\n## 결과 파일\n\n- `results/" + t.date + "-" + slug(room.name) + "-result.md`\n"
      : "\n";
    return head + text.trim() + tail;
  }

  function slug(s) {
    return String(s).replace(/[\\/:*?"<>|\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  }

  function docPath(room, kind) {
    var t = kstNow();
    var dir = kind === "order" ? "orders" : "notes";
    var label = kind === "order" ? "오더" : "메모";
    return dir + "/" + t.date + "-" + slug(room.name) + "-" + label + "-" + t.hhmm + ".md";
  }

  function toBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  /* ── 방 상태 ──────────────────────────────────────── */
  function loadRooms() {
    var saved = readJSON(LS_ROOMS, null) || {};
    state.rooms = D.rooms.map(function (r) {
      return { id: r.id, name: r.name, emoji: r.emoji, people: r.people, role: r.role, desc: r.desc, on: r.on, tag: r.tag };
    });
    (saved.custom || []).forEach(function (r) { state.rooms.push(r); });
    state.messages = saved.messages || {};
    D.rooms.forEach(function (r) {
      if (!state.messages[r.id]) state.messages[r.id] = r.seed.slice();
    });
  }

  function saveRooms() {
    var custom = state.rooms.filter(function (r) {
      return !D.rooms.some(function (d) { return d.id === r.id; });
    });
    writeJSON(LS_ROOMS, { custom: custom, messages: state.messages });
  }

  /* ── 화면: 맵(본부) ───────────────────────────────── */
  var MAP_ORDER = ["assembly", "kimji", "geumji", "gpt", "lounge", "news", "repair"];

  function previewOf(roomId) {
    var list = state.messages[roomId] || [];
    if (!list.length) return "아직 남긴 말이 없습니다. 첫 메모를 남겨 보세요.";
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
    $("#hqRoomCount").textContent = String(rooms.length);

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
  }

  /* ── 화면: 탭 ─────────────────────────────────────── */
  function setView(name, opts) {
    var allowed = ["map", "rooms", "dash", "cal", "ledger", "connect"];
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
    state.rooms.push({ id: id, name: name, emoji: "📎", people: 1, role: "지완 님이 만든 방", desc: "새로 만든 방입니다. 여기에 적은 오더·메모는 이 브라우저에 저장됩니다.", on: "로컬", tag: "LOCAL" });
    state.messages[id] = [{
      who: "수리사", tag: "FIX", time: kstNow().human, tone: "note",
      text: "‘" + name + "’ 방을 만들었습니다. 오더·메모를 적으면 notes/·orders/ 로 커밋하거나 .md 로 저장할 수 있습니다."
    }];
    state.roomId = id;
    saveRooms();
    renderRooms();
    renderMap();
    setView("rooms");
    toast("방을 추가했습니다: " + name + " — 본부와 회의실에 함께 생겼습니다.");
  }

  function renderRoomHead() {
    var r = roomById(state.roomId);
    $("#roomName").textContent = r.name;
    $("#roomRole").textContent = r.role;
    $("#roomOn").textContent = r.on || "ON";
    $("#railDesc").textContent = r.desc || "";
    $("#roomStamp").textContent = "방금 확인 · " + kstNow().human;
  }

  function avatarFor(tag) {
    return { PICKLE: "🐣", DESKTOP: "🖥️", GPT: "🤖", FIX: "🔧", USER: "✍️", LOCAL: "📎" }[tag] || "💬";
  }

  function renderMessages() {
    var box = $("#messages");
    box.innerHTML = "";
    var list = state.messages[state.roomId] || [];
    list.forEach(function (m) {
      var wrap = h("div", "msg");
      wrap.dataset.tone = m.tone || "hub";
      wrap.appendChild(h("div", "msg-av", avatarFor(m.tag)));

      var main = h("div", "msg-main");
      var meta = h("div", "msg-meta");
      meta.appendChild(h("b", null, m.who || "김지"));
      meta.appendChild(h("span", "tagchip", m.tag || "PICKLE"));
      meta.appendChild(h("span", null, m.time || ""));
      main.appendChild(meta);

      var bubble = h("div", "bubble", m.text || "");
      main.appendChild(bubble);

      var foot = h("div", "msg-foot");
      if (m.source) {
        var a = h("a", "srcchip", "📄 " + m.source);
        a.href = "https://github.com/" + REPO + "/blob/" + D.meta.branch + "/" + m.source;
        a.target = "_blank";
        a.rel = "noreferrer noopener";
        foot.appendChild(a);
      }
      if (m.commitUrl) {
        var c = h("a", "srcchip chip-committed", "✓ 커밋됨 " + (m.commitSha || "").slice(0, 7));
        c.href = m.commitUrl;
        c.target = "_blank";
        c.rel = "noreferrer noopener";
        foot.appendChild(c);
      } else if (m.local) {
        foot.appendChild(h("span", "srcchip", "이 브라우저에만 저장"));
      }
      if (foot.childNodes.length) main.appendChild(foot);

      wrap.appendChild(main);
      box.appendChild(wrap);
    });
    requestAnimationFrame(function () {
      var body = $("#roomBody");
      body.scrollTop = body.scrollHeight;
    });
  }

  function renderRailFiles() {
    var ul = $("#railFiles");
    ul.innerHTML = "";
    var items = (state.files && state.files.notes ? state.files.notes : D.hubFiles.notes).slice(0, 5);
    if (!items.length) {
      ul.appendChild(h("li", "file-locked", state.token ? "아직 파일이 없습니다." : "🔒 Hub 연결 후 표시"));
      return;
    }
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
    renderMessages();
    renderRailFiles();
    renderMap();
    saveRooms();
  }

  function postMessage() {
    var ta = $("#composerText");
    var text = ta.value.trim();
    if (!text) { toast("내용을 먼저 적어 주세요.", true); ta.focus(); return; }
    var t = kstNow();
    var list = state.messages[state.roomId] = state.messages[state.roomId] || [];
    list.push({
      who: "지완", tag: "USER", time: t.human, tone: "local", local: true,
      text: (state.kind === "order" ? "📮 오더 · " : "🗒 메모 · ") + text
    });
    ta.value = "";
    autoGrow(ta);
    saveRooms();
    renderMessages();
    renderMap();
    toast("방에 남겼습니다. Hub에 올리려면 ‘Hub에 커밋’을 눌러 주세요.");
  }

  function commitMessage() {
    var ta = $("#composerText");
    var text = ta.value.trim();
    var room = roomById(state.roomId);
    if (!text) { toast("내용을 먼저 적어 주세요.", true); ta.focus(); return; }

    if (!state.token) {
      toast("GitHub 토큰이 없습니다. 연결 탭에서 토큰을 넣으면 바로 커밋됩니다.", true);
      setView("connect");
      $("#tokenInput").focus();
      return;
    }
    if (state.busy) return;

    var path = docPath(room, state.kind);
    var doc = buildDoc(room, state.kind, text);

    askConfirm(
      "Hub에 커밋할까요?",
      REPO + " / " + path + "\n\n" + (state.kind === "order" ? "오더" : "메모") + " · " + room.name + " · " + kstNow().date + "\n커밋은 나중에 revert 로 되돌릴 수 있습니다.",
      "커밋"
    ).then(function (ok) {
      if (!ok) return;
      state.busy = true;
      var btn = $("#btnCommit");
      btn.disabled = true;
      btn.textContent = "커밋 중…";

      ensureRepo().then(function () { return uniquePath(path); }).then(function (p) {
        path = p;
        return gh("/repos/" + REPO + "/contents/" + encodeURI(path), {
          method: "PUT",
          body: {
            message: (state.kind === "order" ? "orders: " : "notes: ") + room.name + " " + (state.kind === "order" ? "오더" : "메모") + " (" + kstNow().date + ")",
            content: toBase64(doc),
            branch: D.meta.branch
          }
        });
      }).then(function (res) {
        var list = state.messages[state.roomId] = state.messages[state.roomId] || [];
        list.push({
          who: "지완", tag: "USER", time: kstNow().human, tone: "ok",
          text: (state.kind === "order" ? "📮 오더 · " : "🗒 메모 · ") + text,
          source: path,
          commitUrl: res && res.commit ? res.commit.html_url : null,
          commitSha: res && res.commit ? res.commit.sha : ""
        });
        ta.value = "";
        autoGrow(ta);
        saveRooms();
        renderMessages();
        renderMap();
        toast("커밋했습니다 — " + path);
        refreshFiles().catch(function () { /* 목록 갱신 실패는 조용히 */ });
      }).catch(function (err) {
        if (err && (err.status === 401 || err.status === 403)) {
          toast("토큰 권한이 부족합니다(401/403). Contents: Read and write 권한을 확인해 주세요.", true);
        } else {
          toast("커밋하지 못했습니다: " + (err && err.message ? err.message : "알 수 없는 오류"), true);
        }
      }).then(function () {
        state.busy = false;
        btn.disabled = false;
        btn.textContent = "📮 Hub에 커밋";
      });
    });
  }

  function uniquePath(path) {
    if (!state.token) return Promise.resolve(path);
    return gh("/repos/" + REPO + "/contents/" + encodeURI(path) + "?ref=" + D.meta.branch)
      .then(function (data) {
        if (!data || !data.sha) return path;
        var m = path.match(/^(.*?)(\.[^.]+)$/);
        var base = m ? m[1] : path;
        var ext = m ? m[2] : "";
        return base + "-2" + ext;
      })
      .catch(function (e) {
        if (e.status === 404) return path;
        throw e;
      });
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
      var v = h("div", "k-value", k.value);
      c.appendChild(v);
      c.appendChild(h("div", "k-sub" + (k.cls ? " " + k.cls : ""), k.sub));
      box.appendChild(c);
    });

    var pf = $("#platforms");
    pf.innerHTML = "";
    D.platforms.forEach(function (p) {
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
    D.projects.forEach(function (p) {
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
    D.extraPipelines.forEach(function (p) {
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
    grid.innerHTML = "";
    WD.forEach(function (w, i) {
      grid.appendChild(h("div", "mhead" + (i === 0 ? " sun" : ""), w));
    });

    var byDate = {};
    D.calendar.forEach(function (e) {
      if (!byDate[e.date]) byDate[e.date] = [];
      byDate[e.date].push(e);
    });

    // 2026-12-01 은 화요일
    var startPad = 2;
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
    D.calendar.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (e) {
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

    var total = D.share.reduce(function (a, x) { return a + (Number(x.value) || 0); }, 0);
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
    D.ledger.forEach(function (r) {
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
  function renderFiles() {
    var grid = $("#filesGrid");
    if (!grid) return;
    grid.innerHTML = "";
    var groups = [
      { key: "notes", title: "notes", desc: "메모·현황판" },
      { key: "orders", title: "orders", desc: "주문서" },
      { key: "results", title: "results", desc: "결과 파일" }
    ];
    groups.forEach(function (g) {
      var col = h("div", "file-col");
      var hd = h("h4");
      hd.appendChild(document.createTextNode(g.title + "/"));
      hd.appendChild(h("span", null, g.desc));
      col.appendChild(hd);
      var list = (state.files && state.files[g.key]) ? state.files[g.key] : D.hubFiles[g.key];
      if (!list || !list.length) {
        col.appendChild(h("div", "file-empty", state.token ? "아직 파일이 없습니다." : "🔒 Hub 연결 후 표시"));
      } else {
        var ul = h("ul");
        list.slice(0, 8).forEach(function (name) {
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
    var dirs = ["notes", "orders", "results"];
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
      dirs.forEach(function (d, i) { f[d] = res[i] || D.hubFiles[d]; });
      state.files = f;
      renderFiles();
      renderRailFiles();
    });
  }

  /* ── Hub 실제 데이터 읽기 ─────────────────────────── */
  function b64decodeUtf8(b64) {
    var bin = atob(String(b64).replace(/\s+/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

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

  function isUserAuthored(m) {
    return !!m && (m.tag === "USER" || m.who === "지완" || !!m.local || !!m.commitUrl);
  }

  function applyData(next, live) {
    var saved = readJSON(LS_ROOMS, null) || {};
    var prev = state.messages || {};
    D = next;
    isLive = !!live;
    document.body.classList.toggle("is-live", isLive);

    var rooms = next.rooms.map(function (r) {
      return { id: r.id, name: r.name, emoji: r.emoji, people: r.people, role: r.role, desc: r.desc, on: r.on, tag: r.tag };
    });
    (saved.custom || []).forEach(function (r) { rooms.push(r); });

    var msgs = {};
    next.rooms.forEach(function (r) {
      var keep = (prev[r.id] || []).filter(isUserAuthored);
      msgs[r.id] = (r.seed || []).slice().concat(keep);
    });
    (saved.custom || []).forEach(function (r) { msgs[r.id] = prev[r.id] || []; });

    state.rooms = rooms;
    state.messages = msgs;
    if (!rooms.some(function (r) { return r.id === state.roomId; })) state.roomId = rooms[0].id;

    var sm = next.summary || {};
    $("#badgeTotal").textContent = won(sm.total);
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
  }

  function connect() {
    var input = $("#tokenInput");
    var typed = input.value.trim();
    if (typed) {
      state.token = typed;
      saveToken(typed);
    } else if (!state.token) {
      setStatus("err", "토큰을 입력해 주세요. github.com → Settings → Developer settings → Fine-grained tokens 에서 만들 수 있습니다.");
      return;
    }
    setStatus("", "연결 확인 중…");
    ensureRepo().then(function (repo) {
      setStatus("", "Hub에서 실제 내역을 읽는 중…");
      return fetchHubOfficeData().then(function (live) {
        applyData(live, true);
        setStatus("ok", "연결됐습니다. " + repo.full_name + " · " + (repo.private ? "비공개" : "공개") + " · 기본 브랜치 " + repo.default_branch + " — 실제 내역을 불러왔습니다.");
        input.value = "";
        input.placeholder = "저장된 토큰을 쓰는 중";
        return refreshFiles();
      }, function (err) {
        setBadge("live", "Hub 연결됨 · 가림 화면");
        setStatus("err", "저장소는 연결됐지만 office/assets/data.js 를 읽지 못했습니다: " + (err.message || "알 수 없는 오류") + " — 가려진 스냅샷으로 계속 표시합니다.");
        input.value = "";
        input.placeholder = "저장된 토큰을 쓰는 중";
        return refreshFiles();
      });
    }).catch(function (err) {
      state.token = null;
      saveToken(null);
      setBadge("error", "연결 실패");
      setStatus("err", "연결하지 못했습니다: " + (err.message || "알 수 없는 오류") + " — 토큰 권한(Contents)과 저장소 이름을 확인해 주세요.");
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
    saveToken(null);
    var input = $("#tokenInput");
    input.value = "";
    input.placeholder = "github_pat_...";
    applyData(BASE, false);
    setBadge("offline", "공개용 · 금액 비공개");
    $("#connectState").textContent = "연결 안 됨";
    $("#railHub").textContent = "공개용";
    setStatus("", "연결을 해제했습니다. 토큰은 이 브라우저에서 지웠고, 화면은 금액을 가린 상태로 돌아갔습니다.");
    renderFiles();
    renderRailFiles();
  }

  /* ── 입력 보조 ────────────────────────────────────── */
  function autoGrow(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 240) + "px";
  }

  function markdownForComposer() {
    var room = roomById(state.roomId);
    var text = $("#composerText").value.trim();
    if (!text) return null;
    return buildDoc(room, state.kind, text);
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
      var active = $(".room.is-active");
      if (active) active.focus();
    });

    $("#kindSeg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-kind]");
      if (!b) return;
      state.kind = b.dataset.kind;
      $$("#kindSeg button").forEach(function (x) { x.classList.toggle("is-on", x === b); });
      $("#composerHint").textContent = state.kind === "order" ? "orders/ 에 커밋됩니다" : "notes/ 에 커밋됩니다";
      $("#composerText").placeholder = state.kind === "order"
        ? "새 오더를 적어 주세요. (Ctrl+Enter 로 방에 남기기)"
        : "짧은 메모·발견한 사실을 적어 주세요. (Ctrl+Enter 로 방에 남기기)";
    });

    var ta = $("#composerText");
    ta.addEventListener("input", function () { autoGrow(ta); });
    ta.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        postMessage();
      }
    });

    $("#btnPost").addEventListener("click", postMessage);
    $("#btnCommit").addEventListener("click", commitMessage);
    $("#btnCopy").addEventListener("click", function () {
      var md = markdownForComposer();
      if (!md) { toast("복사할 내용을 먼저 적어 주세요.", true); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(md).then(function () {
          toast("마크다운을 복사했습니다. Hub 웹에서 새 파일로 붙여 넣으세요.");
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
      a.download = docPath(room, state.kind).split("/").pop();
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
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      if (window.innerWidth < 700) $("#roomBody").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("#btnConnect").addEventListener("click", connect);
    $("#btnDisconnect").addEventListener("click", disconnect);
    $("#btnRefresh").addEventListener("click", function () {
      if (!state.token) { toast("먼저 토큰을 연결해 주세요.", true); return; }
      refreshFiles().then(function () { toast("Hub 파일 목록을 새로 읽었습니다."); });
    });
    $("#tokenInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); connect(); }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !$("#modal").hidden) return; // 모달이 처리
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
    state.token = loadToken();
    $("#badgeTotal").textContent = won(D.summary.total);

    applyData(BASE, false);

    bind();

    var hash = (location.hash || "").replace("#", "");
    var saved = null;
    try { saved = localStorage.getItem(LS_VIEW); } catch (e) { saved = null; }
    setView(hash || saved || "map", { keepScroll: true });
    window.scrollTo({ top: 0 });

    if (state.token) {
      setStatus("", "저장된 토큰으로 연결을 확인하는 중…");
      ensureRepo().then(function () {
        $("#tokenInput").placeholder = "저장된 토큰을 쓰는 중";
        return fetchHubOfficeData().then(function (live) {
          applyData(live, true);
          setStatus("ok", "저장된 토큰으로 연결돼 있습니다. " + REPO + " · " + BASE.meta.branch);
          return refreshFiles();
        }, function (err) {
          setStatus("err", "저장소는 연결됐지만 office/assets/data.js 를 읽지 못했습니다: " + (err.message || "") + " — 가려진 화면으로 계속 표시합니다.");
          return refreshFiles();
        });
      }).catch(function () {
        setBadge("error", "연결 실패 · 가림 화면");
        setStatus("err", "저장된 토큰이 만료됐거나 권한이 없습니다. 새 토큰을 넣어 주세요. (그동안 화면은 금액을 가린 스냅샷으로 동작합니다)");
      });
    } else {
      setBadge("offline", "공개용 · 금액 비공개");
      $("#railHub").textContent = "공개용";
      setStatus("", "아직 연결하지 않았습니다. 토큰 없이도 이 화면은 금액·일정을 가린 공개용 스냅샷으로 동작합니다.");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* ── 김지완 AI 오피스 · orders-board.js — 🧑‍💼 대표 탭 (AI 본사 2차) ─────────
   · 토큰이 있을 때만 비공개 Hub 에서 orders/*.md 와 orders/status/{id}/{담당}.json 을 읽어
     직원별 진행·상태 수·결과 링크·실패 원인·재시도를 보여 준다.
   · 공개판(토큰 없음)에는 어떤 오더 내용도 들어 있지 않다. 이 파일에는 데이터가 없다.
   · 네트워크는 app.js 의 gh() (api.github.com) 만 쓴다. 토큰 값은 이 파일이 보지 않는다.
   · 완료는 상태 파일이 '완료' 이고 결과 파일이 저장소에 실제로 있을 때만 완료로 그린다.
   ------------------------------------------------------------------------- */
(function (root) {
  "use strict";

  var WAITING = "대기", RUNNING = "실행 중", DONE = "완료", FAILED = "실패";
  var STATUSES = [WAITING, RUNNING, DONE, FAILED];
  var HARK_LABEL = "Hark 채팅에서 직접 지시";

  /* AGENTS:BEGIN — automation/orders/orderbook.py 의 AGENTS 와 같아야 합니다 (테스트가 확인) */
  var AGENTS = {"김지": {"slug": "kimji", "channel": "hark", "auto": false, "runner": null, "label": "Hark 채팅에서 직접 지시"}, "금지": {"slug": "geumji", "channel": "hark", "auto": false, "runner": null, "label": "Hark 채팅에서 직접 지시"}, "피클": {"slug": "pickle", "channel": "hark", "auto": false, "runner": null, "label": "Hark 채팅에서 직접 지시"}, "수리사": {"slug": "repair", "channel": "hark", "auto": false, "runner": null, "label": "Hark 채팅에서 직접 지시"}, "데스크톱": {"slug": "desktop", "channel": "freerun", "auto": true, "runner": "python automation/office-freerun/run_order.py --loop 60 --push", "label": "데스크톱 FreeRun 러너가 자동 실행"}, "브이": {"slug": "v", "channel": "v-bridge", "auto": true, "runner": "python automation/v-bridge/v_bridge.py --agent 브이 watch", "label": "v-bridge 가 브이 앱으로 넘김"}, "GPT": {"slug": "gpt", "channel": "gpt-bridge", "auto": true, "runner": "python automation/v-bridge/v_bridge.py --agent GPT watch", "label": "GPT 핸드오프(브리지)로 넘김"}};
  /* AGENTS:END */
  var ALIASES = { gpt: "GPT", chatgpt: "GPT", "지피티": "GPT", v: "브이", vooy: "브이", desktop: "데스크톱",
    "데스크탑": "데스크톱", freerun: "데스크톱", pickle: "피클", kimji: "김지", geumji: "금지", repair: "수리사" };

  /* ── 순수 함수 (node 테스트가 직접 부른다) ─────────────────────────── */
  function safeId(v) {
    return String(v || "").replace(/[^0-9A-Za-z._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  function canon(raw) {
    var s = String(raw || "").trim().replace(/^["']|["']$/g, "").replace(/^@/, "").trim();
    if (!s) return null;
    if (/^데스크[톱탑]/.test(s) || /freerun/i.test(s)) return "데스크톱";
    if (AGENTS[s]) return s;
    if (ALIASES[s.toLowerCase()]) return ALIASES[s.toLowerCase()];
    var head = s.split(/[\s(]/)[0];
    return AGENTS[head] ? head : s;
  }

  function agentInfo(name) {
    var a = AGENTS[name];
    if (a) return { name: name, slug: a.slug, channel: a.channel, auto: a.auto, runner: a.runner, label: a.label };
    return { name: name, slug: safeId(name).toLowerCase() || "unknown", channel: "manual", auto: false, runner: null,
      label: "담당 러너 없음 (수동)" };
  }

  function isHark(name) { return agentInfo(name).channel === "hark"; }

  function splitFront(text) {
    text = String(text || "");
    if (text.indexOf("---") !== 0) return { fm: {}, body: text };
    var end = text.indexOf("\n---", 3);
    if (end < 0) return { fm: {}, body: text };
    var head = text.slice(3, end);
    var body = text.slice(end + 4);
    var fm = {};
    head.split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/);
      if (!m || Object.prototype.hasOwnProperty.call(fm, m[1])) return;
      var v = m[2].trim();
      if (v.length >= 2 && v[0] === v[v.length - 1] && (v[0] === '"' || v[0] === "'")) v = v.slice(1, -1);
      fm[m[1]] = v;
    });
    return { fm: fm, body: body };
  }

  function list(v) {
    v = String(v || "").trim();
    if (v[0] === "[" && v[v.length - 1] === "]") v = v.slice(1, -1);
    return v.split(",").map(function (x) { return x.trim().replace(/^["']|["']$/g, ""); }).filter(Boolean);
  }

  function bullet(body, name) {
    var re = new RegExp("^\\s*[-*]\\s*\\**" + name + "\\**\\s*:\\s*\\**\\s*(.+)$", "im");
    var m = body.match(re);
    return m ? m[1].replace(/\*/g, "").replace(/`/g, "").trim() : null;
  }

  function parseOrder(path, text) {
    var sp = splitFront(text);
    var fm = sp.fm, body = sp.body;
    var title = "";
    body.split(/\r?\n/).some(function (l) { if (/^\s*#/.test(l)) { title = l.replace(/^\s*#+/, "").trim(); return true; } return false; });
    var stem = String(path).split("/").pop().replace(/\.md$/i, "");
    var id = fm.id || bullet(body, "Order ID");
    if (!id && /^order:/i.test(title)) id = title.split(":").slice(1).join(":").trim();
    id = safeId(id || stem) || stem;
    var route = String(fm.route || bullet(body, "Route") || "").toLowerCase();
    var raw = list(fm.assignees);
    if (!raw.length) raw = list(fm.Assignee || bullet(body, "Assignee") || "");
    var names = [];
    raw.forEach(function (r) { var n = canon(r); if (n && names.indexOf(n) < 0) names.push(n); });
    if (route === "freerun") names = ["데스크톱"];
    var kind = String(fm.kind || "order").toLowerCase();
    if (/^안내/.test(title) || body.indexOf("문서 성격:** **안내문") >= 0) kind = "guide";
    var im = body.match(/^##\s*(지시 내용|지시|명령|Instruction|Instructions|Objective|Task)\s*$([\s\S]*?)(?=^##\s|$(?![\s\S]))/im);
    var instruction = (im && im[2].trim()) || body.trim();
    var created = fm.created || bullet(body, "Created") || "";
    var dm = (created + " " + stem).match(/(20\d\d)-(\d\d)-(\d\d)/);
    return {
      path: path, id: id, title: title, kind: kind, standard: !!fm.id, route: route,
      assignees: names, created: created, date: dm ? dm[1] + "-" + dm[2] + "-" + dm[3] : null,
      collab: fm.collab || (names.length > 1 ? "all" : "single"), parent: fm.parent || null,
      room: fm.room || null, instruction: instruction
    };
  }

  function overall(subs) {
    if (!subs.length) return WAITING;
    if (subs.every(function (s) { return s === DONE; })) return DONE;
    if (subs.indexOf(RUNNING) >= 0) return RUNNING;
    if (subs.indexOf(FAILED) >= 0) return FAILED;
    return WAITING;
  }

  function resultPath(order, slug, attempt) {
    var parts = [order.date || "", String(order.id).toLowerCase()];
    if (slug && order.assignees.length > 1) parts.push(slug);
    if (attempt > 1) parts.push("a" + attempt);
    return "results/" + parts.join("-") + "-result.md";
  }

  function blankStatus(order, name) {
    var a = agentInfo(name);
    return { schema: "office-order-status/v1", order_id: order.id, order_path: order.path, assignee: name,
      slug: a.slug, channel: a.channel, status: WAITING, attempt: 0, attempts: [], retryable: null, cause: null,
      result_path: null, note: a.channel === "hark" ? HARK_LABEL : "", updated_at: null };
  }

  /* 화면의 '재시도' = orderbook.retry() 와 같은 모양: 실패 → 대기, 시도 번호 n+1 */
  function buildRetryStatus(prev, order, name, nowIso) {
    if (isHark(name)) throw new Error(name + " 는 Hark 채팅 담당입니다 — " + HARK_LABEL);
    var st = JSON.parse(JSON.stringify(prev || blankStatus(order, name)));
    if (st.status !== FAILED) throw new Error("실패한 몫만 재시도할 수 있습니다 (지금 '" + st.status + "').");
    if (st.retryable === false) throw new Error("재시도 불가로 기록된 몫입니다 — 필요하면 PC에서 orders.py retry --force");
    var n = (parseInt(st.attempt, 10) || 0) + 1;
    st.attempts = st.attempts || [];
    st.attempts.push({ n: n, status: WAITING, queued_at: nowIso, requeued_by: "office-ui",
      result_path: resultPath(order, st.slug, n) });
    st.status = WAITING; st.attempt = n; st.cause = null; st.retryable = null; st.result_path = null;
    st.updated_at = nowIso;
    return st;
  }

  /* 상태 + 저장소에 있는 결과 파일 목록 → 화면용 요약. 결과 파일이 없으면 완료로 그리지 않는다. */
  function summarize(order, statusByName, existing) {
    var subs = order.assignees.map(function (name) {
      var st = statusByName[name] || blankStatus(order, name);
      var a = agentInfo(name);
      var shown = st.status;
      var verified = true;
      if (shown === DONE && (!st.result_path || (existing && !existing[st.result_path]))) {
        shown = FAILED; verified = false;
      }
      return { name: name, slug: a.slug, channel: a.channel, auto: a.auto, label: a.label, runner: a.runner,
        status: shown, raw: st.status, verified: verified, attempt: st.attempt || 0, retryable: st.retryable,
        cause: verified ? st.cause : "완료로 기록됐지만 결과 파일을 찾지 못했습니다 (" + (st.result_path || "경로 없음") + ")",
        result_path: st.result_path, updated_at: st.updated_at, attempts: st.attempts || [], st: st };
    });
    var stats = subs.map(function (s) { return s.status; });
    return { order: order, status: overall(stats), subs: subs,
      done: stats.filter(function (s) { return s === DONE; }).length, total: stats.length };
  }

  var pure = { canon: canon, agentInfo: agentInfo, isHark: isHark, parseOrder: parseOrder, overall: overall,
    resultPath: resultPath, buildRetryStatus: buildRetryStatus, summarize: summarize, blankStatus: blankStatus,
    AGENTS: AGENTS, STATUSES: STATUSES, HARK_LABEL: HARK_LABEL };

  if (typeof document === "undefined") { root.OfficeOrders = { _pure: pure }; return; }

  /* ── 화면 ─────────────────────────────────────────────────────────── */
  var A = function () { return root.OfficeApp; };
  var cache = {};          /* blob sha → 내용 */
  var board = { loading: false, data: null, error: null, filter: "all", at: null };
  var MAX_ORDERS = 80;

  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) { return A().h(tag, cls, text); }

  function blob(sha) {
    if (cache[sha] != null) return Promise.resolve(cache[sha]);
    return A().gh("/repos/" + A().repo() + "/git/blobs/" + sha).then(function (b) {
      var text = A().b64((b && b.content) || "");
      cache[sha] = text;
      return text;
    });
  }

  function load() {
    var app = A();
    if (!app || !app.hasToken()) { board.data = null; render(); return Promise.resolve(null); }
    board.loading = true; board.error = null; render();
    return app.gh("/repos/" + app.repo() + "/git/trees/" + encodeURIComponent(app.branch()) + "?recursive=1")
      .then(function (tree) {
        var entries = (tree && tree.tree) || [];
        var orders = [], statuses = [], existing = {};
        entries.forEach(function (e) {
          if (e.type !== "blob") return;
          if (/^orders\/[^/]+\.md$/.test(e.path) && !/readme\.md$/i.test(e.path)) orders.push(e);
          var m = e.path.match(/^orders\/status\/([^/]+)\/([^/]+)\.json$/);
          if (m) statuses.push({ id: m[1], slug: m[2], path: e.path, sha: e.sha });
          if (/^results\//.test(e.path)) existing[e.path] = true;
        });
        orders.sort(function (a, b) { return a.path < b.path ? 1 : -1; });
        orders = orders.slice(0, MAX_ORDERS);
        return Promise.all([
          Promise.all(orders.map(function (e) {
            return blob(e.sha).then(function (t) { return parseOrder(e.path, t); }, function () { return null; });
          })),
          Promise.all(statuses.map(function (s) {
            return blob(s.sha).then(function (t) {
              try { var j = JSON.parse(t); j._sha = s.sha; j._path = s.path; return j; } catch (err) { return null; }
            }, function () { return null; });
          }))
        ]).then(function (res) {
          var byKey = {};
          res[1].forEach(function (st) { if (st && st.order_id && st.slug) byKey[st.order_id + "/" + st.slug] = st; });
          var rows = res[0].filter(function (o) { return o && o.kind !== "guide"; }).map(function (o) {
            var m = {};
            o.assignees.forEach(function (n) { var st = byKey[o.id + "/" + agentInfo(n).slug]; if (st) m[n] = st; });
            return summarize(o, m, existing);
          });
          board.data = { rows: rows, existing: existing };
          board.at = app.kstNow().human;
          return board.data;
        });
      })
      .catch(function (err) { board.error = err.message || "읽지 못했습니다"; })
      .then(function () { board.loading = false; render(); return board.data; });
  }

  function retry(row, sub) {
    var app = A();
    if (!app.hasToken()) { app.toast("먼저 ⚙️ 연결 탭에서 토큰을 넣어 주세요.", true); return; }
    var next;
    try { next = buildRetryStatus(sub.st, row.order, sub.name, app.kstNow().iso); }
    catch (e) { app.toast(e.message, true); return; }
    var sha = next._sha; var path = next._path || ("orders/status/" + row.order.id + "/" + sub.slug + ".json");
    delete next._sha; delete next._path;
    var body = { message: "orders: 재시도 " + row.order.id + " @" + sub.name + " (시도 #" + next.attempt + " · 오피스 화면)",
      content: app.toBase64(JSON.stringify(next, null, 2) + "\n"), branch: app.branch() };
    if (sha) body.sha = sha;
    return app.gh("/repos/" + app.repo() + "/contents/" + encodeURI(path), { method: "PUT", body: body })
      .then(function () {
        app.toast("다시 대기열에 넣었습니다 — @" + sub.name + " 시도 #" + next.attempt + ". 러너가 다음 확인 때 집어 갑니다.");
        return load();
      }, function (err) {
        app.toast("재시도 기록 실패: " + (err.message || "오류") + (err.status === 409 ? " — 새로고침 후 다시 눌러 주세요." : ""), true);
      });
  }

  function chip(status, extra) {
    var c = el("span", "ob-chip", status + (extra || ""));
    c.setAttribute("data-s", { "대기": "wait", "실행 중": "run", "완료": "done", "실패": "fail" }[status] || "wait");
    return c;
  }

  function blobUrl(path) {
    return "https://github.com/" + A().repo() + "/blob/" + A().branch() + "/" + path;
  }

  function link(path, text) {
    var a = el("a", "ob-link", text || path);
    a.href = blobUrl(path);
    a.target = "_blank";
    a.rel = "noreferrer noopener";
    return a;
  }

  function kpi(label, value, sub, accent) {
    var box = el("div", "kpi" + (accent ? " accent" : ""));
    box.appendChild(el("div", "k-label", label));
    box.appendChild(el("div", "k-value", String(value)));
    if (sub) box.appendChild(el("div", "k-sub", sub));
    return box;
  }

  function renderEmpty(box, text, sub) {
    var p = el("div", "ob-empty");
    p.appendChild(el("b", null, text));
    if (sub) p.appendChild(el("p", null, sub));
    box.appendChild(p);
  }

  function renderPeople(rows) {
    var box = $("#obPeople");
    if (!box) return;
    box.innerHTML = "";
    var people = {};
    Object.keys(AGENTS).forEach(function (n) { people[n] = { name: n, c: {}, last: null }; });
    rows.forEach(function (r) {
      r.subs.forEach(function (s) {
        var p = people[s.name] || (people[s.name] = { name: s.name, c: {}, last: null });
        p.c[s.status] = (p.c[s.status] || 0) + 1;
        if (s.updated_at && (!p.last || s.updated_at > p.last)) p.last = s.updated_at;
      });
    });
    Object.keys(people).forEach(function (n) {
      var p = people[n], a = agentInfo(n);
      var total = STATUSES.reduce(function (t, s) { return t + (p.c[s] || 0); }, 0);
      if (!total && !AGENTS[n]) return;
      var card = el("div", "ob-person");
      card.setAttribute("data-channel", a.channel);
      var head = el("div", "ob-person-head");
      head.appendChild(el("b", null, "@" + n));
      head.appendChild(el("span", "ob-tag", a.channel === "hark" ? "Hark" : a.channel));
      card.appendChild(head);
      var bar = el("div", "ob-bar");
      STATUSES.forEach(function (s) {
        if (!p.c[s]) return;
        var seg = el("i");
        seg.setAttribute("data-s", { "대기": "wait", "실행 중": "run", "완료": "done", "실패": "fail" }[s]);
        seg.style.flex = String(p.c[s]);
        seg.title = s + " " + p.c[s];
        bar.appendChild(seg);
      });
      if (!total) bar.appendChild(el("i", "ob-bar-empty"));
      card.appendChild(bar);
      var counts = el("div", "ob-counts");
      STATUSES.forEach(function (s) { counts.appendChild(el("span", null, s + " " + (p.c[s] || 0))); });
      card.appendChild(counts);
      card.appendChild(el("p", "ob-how", a.label));
      if (a.runner) {
        var b = el("button", "btn quiet sm", "PC 명령 복사");
        b.type = "button";
        b.addEventListener("click", function () { A().copy(a.runner); });
        card.appendChild(b);
      }
      if (p.last) card.appendChild(el("span", "ob-when", "마지막 변경 " + String(p.last).replace("T", " ").slice(0, 16)));
      box.appendChild(card);
    });
  }

  function renderRow(r) {
    var o = r.order;
    var item = el("article", "ob-order");
    item.setAttribute("data-s", r.status);
    var head = el("div", "ob-order-head");
    head.appendChild(chip(r.status));
    head.appendChild(el("b", "ob-id", o.id));
    head.appendChild(el("span", "ob-progress", r.done + "/" + r.total + " 완료"));
    if (o.collab === "all" && r.total > 1) head.appendChild(el("span", "ob-tag", "협업 · 전원 완료 시 완료"));
    if (o.parent) head.appendChild(el("span", "ob-tag", "상위 " + o.parent));
    item.appendChild(head);
    var text = String(o.instruction || o.title || "").replace(/\s+/g, " ").trim();
    item.appendChild(el("p", "ob-text", text.length > 160 ? text.slice(0, 160) + "…" : text));
    var meta = el("div", "ob-meta");
    meta.appendChild(el("span", null, (o.room ? o.room + " · " : "") + String(o.created || o.date || "").replace("T", " ").slice(0, 16)));
    meta.appendChild(link(o.path, "오더 파일"));
    item.appendChild(meta);

    var subs = el("div", "ob-subs");
    if (!r.subs.length) subs.appendChild(el("span", "ob-note", "담당자가 적혀 있지 않은 오더입니다."));
    r.subs.forEach(function (s) {
      var line = el("div", "ob-sub");
      line.appendChild(el("b", null, "@" + s.name));
      line.appendChild(chip(s.status, s.attempt > 1 ? " · 시도 #" + s.attempt : ""));
      if (s.channel === "hark" && s.status === WAITING) {
        line.appendChild(el("span", "ob-hark", HARK_LABEL));
      } else if (s.status === WAITING) {
        line.appendChild(el("span", "ob-note", s.auto ? s.label + " — 대기열" : s.label));
      }
      if (s.status === RUNNING) line.appendChild(el("span", "ob-note", "실행 중 · " + String(s.updated_at || "").replace("T", " ").slice(0, 16)));
      if (s.status === DONE && s.result_path) line.appendChild(link(s.result_path, "결과 보기"));
      if (s.status === FAILED) {
        line.appendChild(el("span", "ob-cause", "원인: " + (s.cause || "기록 없음")));
        line.appendChild(el("span", "ob-tag", s.retryable === false ? "재시도 불가" : "재시도 가능"));
        if (s.result_path && s.verified) line.appendChild(link(s.result_path, "실패 보고서"));
        if (s.verified && s.retryable !== false && s.channel !== "hark") {
          var b = el("button", "btn ghost sm", "↻ 재시도");
          b.type = "button";
          b.addEventListener("click", function () { b.disabled = true; retry(r, s); });
          line.appendChild(b);
        }
        var cmd = "python automation/orders/orders.py retry " + o.id + " --assignee " + s.name + " --push" +
          (s.retryable === false || !s.verified ? " --force" : "");
        var c = el("button", "btn quiet sm", "명령 복사");
        c.type = "button";
        c.title = cmd;
        c.addEventListener("click", function () { A().copy(cmd); });
        line.appendChild(c);
      }
      subs.appendChild(line);
    });
    item.appendChild(subs);
    return item;
  }

  function render() {
    var view = $("#view-boss");
    if (!view) return;
    var app = A();
    var kp = $("#obKpis"), listBox = $("#obList"), asof = $("#obAsOf"), legacyBox = $("#obLegacy");
    [kp, listBox, legacyBox].forEach(function (b) { if (b) b.innerHTML = ""; });
    var people = $("#obPeople"); if (people) people.innerHTML = "";
    if (!app || !app.hasToken()) {
      if (asof) asof.textContent = "연결 전";
      renderEmpty(listBox, "🔒 Hub 연결 후에 보입니다.",
        "오더·결과는 비공개 저장소 kimgemji/Hub 에만 있습니다. ⚙️ 연결 탭에서 토큰을 넣으면 이 브라우저가 직접 읽어 옵니다. 공개 화면에는 오더 내용이 들어 있지 않습니다.");
      ["대기", "실행 중", "완료", "실패"].forEach(function (s) { kp.appendChild(kpi(s, "—", "연결 후 표시")); });
      renderPeople([]);
      return;
    }
    if (board.loading && !board.data) {
      if (asof) asof.textContent = "읽는 중…";
      renderEmpty(listBox, "Hub 에서 오더와 상태를 읽는 중…");
      return;
    }
    if (board.error) {
      if (asof) asof.textContent = "읽기 실패";
      renderEmpty(listBox, "오더를 읽지 못했습니다: " + board.error, "토큰 권한(Contents: Read)과 연결 상태를 확인해 주세요.");
      return;
    }
    var rows = (board.data && board.data.rows) || [];
    if (asof) asof.textContent = (board.loading ? "새로 읽는 중… · " : "") + (board.at ? board.at + " 확인" : "");
    var std = rows.filter(function (r) { return r.order.standard; });
    var legacy = rows.filter(function (r) { return !r.order.standard; });
    var c = {};
    std.forEach(function (r) { c[r.status] = (c[r.status] || 0) + 1; });
    var harkWait = 0;
    std.forEach(function (r) { r.subs.forEach(function (s) { if (s.channel === "hark" && s.status === WAITING) harkWait++; }); });
    kp.appendChild(kpi("대기", c[WAITING] || 0, harkWait ? "Hark 직접 지시 몫 " + harkWait + "건" : "러너가 집어 갈 차례", true));
    kp.appendChild(kpi("실행 중", c[RUNNING] || 0, "러너·브리지가 처리 중"));
    kp.appendChild(kpi("완료", c[DONE] || 0, "결과 파일 확인됨"));
    kp.appendChild(kpi("실패", c[FAILED] || 0, (c[FAILED] ? "원인 확인 후 재시도" : "없음")));
    renderPeople(rows);

    var filtered = std.filter(function (r) { return board.filter === "all" || r.status === board.filter; });
    if (!filtered.length) {
      renderEmpty(listBox, board.filter === "all" ? "2차 형식 오더가 아직 없습니다." : "'" + board.filter + "' 상태인 오더가 없습니다.",
        board.filter === "all" ? "회의실에서 @브이·@GPT 처럼 멘션하거나 🚀 FreeRun 에서 오더를 보내면 여기에 쌓입니다." : "");
    }
    filtered.forEach(function (r) { listBox.appendChild(renderRow(r)); });
    $$("#obFilters button").forEach(function (b) { b.classList.toggle("is-on", b.dataset.f === board.filter); });

    if (legacyBox) {
      if (!legacy.length) { legacyBox.hidden = true; }
      else {
        legacyBox.hidden = false;
        var d = el("details", "ob-legacy");
        d.appendChild(el("summary", null, "이전 형식 오더 " + legacy.length + "건 (상태 집계에서 제외)"));
        legacy.forEach(function (r) { d.appendChild(renderRow(r)); });
        legacyBox.appendChild(d);
      }
    }
  }

  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function bind() {
    var f = $("#obFilters");
    if (f) f.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-f]");
      if (!b) return;
      board.filter = b.dataset.f;
      render();
    });
    var r = $("#obRefresh");
    if (r) r.addEventListener("click", function () {
      if (!A().hasToken()) { A().toast("먼저 ⚙️ 연결 탭에서 토큰을 넣어 주세요.", true); return; }
      load();
    });
    document.addEventListener("office:auth", function (e) {
      cache = {};
      board.data = null;
      if (e.detail && e.detail.connected && !$("#view-boss").hidden) load(); else render();
    });
  }

  root.OfficeOrders = {
    _pure: pure,
    show: function () { if (A() && A().hasToken() && !board.data && !board.loading) load(); else render(); },
    reload: load
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { bind(); render(); });
  else { bind(); render(); }
})(typeof window !== "undefined" ? window : globalThis);

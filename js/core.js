/* =====================================================================
   공통 도구 : 서버와 주고받기 · 로그인 저장 · 화면 틀 · 알림 · 대화상자
   ===================================================================== */
(function () {
  const C = (window.C = {});
  const CFG = window.APP_CONFIG || {};
  C.demo = !CFG.API_URL;

  /* ---------- 로그인 저장 ----------
     학생: '로그인 유지'를 고르면 이 기기에 계속 기억(localStorage), 아니면 창을 닫으면 사라짐(sessionStorage) */
  const SK = "hub-student-token", TK = "hub-teacher-token";
  function safe(fn, d) { try { return fn(); } catch (e) { return d; } }
  /* '로그인 유지'를 끈 학생 : 브라우저가 탭을 되살려도(크롬 '이전 탭 열기', 태블릿) 로그인이 남지 않게
     · 창을 닫고 1분이 지나 다시 열면 로그아웃   · 30분 동안 아무것도 안 하면 로그아웃 */
  const SEEN = "hub-s-seen", LEFT = "hub-s-left", IDLE_MS = 30 * 60000, AWAY_MS = 60000;
  function sessionValid() {
    const now = Date.now(), seen = +sessionStorage.getItem(SEEN) || 0, left = +sessionStorage.getItem(LEFT) || 0;
    if ((left && now - left > AWAY_MS) || (seen && now - seen > IDLE_MS)) {
      sessionStorage.removeItem(SK); sessionStorage.removeItem(SEEN); sessionStorage.removeItem(LEFT);
      try { sessionStorage.removeItem("hub.scache"); } catch (e) {}
      return false;
    }
    return true;
  }
  // 페이지를 열 때(되살릴 때) 한 번만 검사 — 화면을 보고 있는 도중에는 갑자기 끊기지 않음
  safe(() => { if (sessionStorage.getItem(SK) && sessionValid()) { sessionStorage.removeItem(LEFT); sessionStorage.setItem(SEEN, String(Date.now())); } });
  C.sTok = () => safe(() => localStorage.getItem(SK) || sessionStorage.getItem(SK), "") || "";
  C.setSTok = (t, remember) => safe(() => {
    sessionStorage.removeItem(SK); localStorage.removeItem(SK); sessionStorage.removeItem(LEFT);
    if (t) { (remember ? localStorage : sessionStorage).setItem(SK, t); sessionStorage.setItem(SEEN, String(Date.now())); }
  });
  // 학생이 화면을 쓰는 동안은 '방금 썼어요' 표시, 창을 닫을(떠날) 때는 시간 기록
  (function () {
    let last = 0;
    const touch = () => { const now = Date.now(); if (now - last > 15000) { last = now; safe(() => { if (sessionStorage.getItem(SK)) sessionStorage.setItem(SEEN, String(now)); }); } };
    ["pointerdown", "keydown", "touchstart"].forEach((ev) => addEventListener(ev, touch, { passive: true, capture: true }));
    addEventListener("pagehide", () => safe(() => { if (sessionStorage.getItem(SK)) sessionStorage.setItem(LEFT, String(Date.now())); }));
    addEventListener("pageshow", (e) => safe(() => {
      if (!sessionStorage.getItem(SK)) return;
      if (sessionValid()) sessionStorage.removeItem(LEFT);
      else if (e.persisted) location.reload(); // 뒤로가기 캐시로 되살아난 화면 → 로그인 화면으로
    }));
  })();
  C.sRemembered = () => safe(() => !!localStorage.getItem(SK), false);
  C.tTok = () => safe(() => localStorage.getItem(TK), "") || "";
  C.setTTok = (t) => safe(() => (t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK)));

  /* ---------- 서버와 주고받기 ---------- */
  class AppError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  C.AppError = AppError;

  let ready = null;
  C.ready = function () {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      if (!C.demo) return resolve();
      // 체험 모드 : 서버 대신 이 브라우저 안에서 같은 코드로 동작 (자료는 이 기기에만 저장)
      if (window.DEMO_API) return resolve();
      const s = document.createElement("script");
      s.src = (window.APP_ROOT || "") + "js/demo-backend.js";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("체험 모드를 불러오지 못했어요."));
      document.head.appendChild(s);
    });
    return ready;
  };

  async function send(req) {
    await C.ready();
    if (C.demo) return window.DEMO_API(req);
    const res = await fetch(CFG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // 구글 앱스 스크립트로 바로 보내는 방식
      body: JSON.stringify(req),
      redirect: "follow",
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  // ⚡ 쓰기 요청에 '지금 가진 자료 버전'을 같이 보내면, 서버가 바뀐 자료만 같이 돌려줘요 (한 번 묻고 끝)
  C.tvProvider = null; C.onState = null; C.onMe = null;
  C.call = async function (action, data, who) {
    const token = who === "teacher" ? C.tTok() : who === "student" ? C.sTok() : "";
    const req = { action, token, data: data || {} };
    if (who === "teacher" && action !== "tState" && C.tvProvider) { const tv = C.tvProvider(); if (tv) req.tv = tv; }
    if (who === "student" && C.onMe) req.wantMe = 1;
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await send(req);
        if (r && r.error) {
          if (r.error === "AUTH_S") { C.setSTok(""); C.onAuthLost && C.onAuthLost("student"); }
          if (r.error === "AUTH_T") { C.setTTok(""); C.onAuthLost && C.onAuthLost("teacher"); }
          if (r.error === "NO_ACTION") { C.oldServer(); throw new AppError(r.error, "앱스크립트가 예전 버전이라 이 기능을 몰라요. 앱스크립트에서 [배포 → 배포 관리 → 수정 → 새 버전 → 배포]를 해 주세요."); }
          throw new AppError(r.error, r.message);
        }
        if (r && r.state && C.onState) C.onState(r.state);
        if (r && r.me && C.onMe) C.onMe(r.me);
        return r ? r.data : null;
      } catch (e) {
        if (e instanceof AppError) throw e;
        last = e;
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }
    }
    console.error(last);
    throw new AppError("NETWORK", "서버와 연결이 잠시 불안정해요. 잠시 후 다시 해 주세요.");
  };
  C.T = (a, d) => C.call(a, d, "teacher");
  C.S = (a, d) => C.call(a, d, "student");

  /* ---------- 글자 · 날짜 ---------- */
  C.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  C.$ = (q, r) => (r || document).querySelector(q);
  C.$$ = (q, r) => Array.from((r || document).querySelectorAll(q));
  C.dayStr = (ts) => new Date(ts + 9 * 3600000).toISOString().slice(0, 10);
  C.today = () => C.dayStr(Date.now());
  C.fmt = (ts) => {
    if (!ts) return "";
    const d = new Date(ts + 9 * 3600000), p = (n) => String(n).padStart(2, "0");
    return d.getUTCMonth() + 1 + "/" + d.getUTCDate() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  };
  C.dayStart = (s) => (s ? Date.parse(s + "T00:00:00+09:00") : null);
  C.dayEnd = (s) => (s ? Date.parse(s + "T23:59:59+09:00") : null);
  C.dday = (ts) => {
    if (!ts) return "";
    const d = Math.ceil((C.dayStart(C.dayStr(ts)) - C.dayStart(C.today())) / 864e5);
    return d > 0 ? "D-" + d : d === 0 ? "D-DAY" : "마감";
  };
  C.num = (n) => Number(n || 0).toLocaleString();

  /* ---------- 유튜브 ---------- */
  C.ytId = function (input) {
    let s = String(input || "").trim();
    if (!s) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, "").toLowerCase();
    let id = null;
    if (host === "youtu.be") id = u.pathname.split("/")[1];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = u.searchParams.get("v");
      if (!id) { const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/); if (m) id = m[1]; }
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  };
  C.thumb = (id) => "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg";
  C.watch = (id) => "https://www.youtube.com/watch?v=" + id;

  /* ---------- 화면 틀 : 교실 배경 + 나무 보드 ---------- */
  C.frame = function (o) {
    let bg = document.getElementById("bg");
    if (!bg) {
      bg = document.createElement("div");
      bg.id = "bg";
      document.body.prepend(bg);
      bg.style.backgroundImage = 'url("' + PX.classroom() + '")';
      const deco = [["star", "left:2%;top:12%;width:34px"], ["star", "right:3%;bottom:8%;width:28px"], ["heart", "left:3%;bottom:14%;width:30px"]];
      deco.forEach((d) => { const el = document.createElement("div"); el.className = "deco no-print"; el.style.cssText = d[1]; el.innerHTML = PX.svg(d[0]); document.body.appendChild(el); });
    }
    const app = document.getElementById("app");
    app.innerHTML =
      '<div class="stage"><div class="title-wrap"><div class="title">' + (o.icon ? PX.svg(o.icon) : "") + "<h1>" + o.title + "</h1></div></div>" +
      '<div class="board"><div class="board-in">' + (o.actions ? '<div class="top-actions no-print">' + o.actions + "</div>" : "") +
      (o.ribbon ? '<div class="ribbon">' + o.ribbon + "</div>" : "") + '<div id="content"></div>' +
      (o.bottom ? '<div class="bottom-bar no-print">' + o.bottom + "</div>" : "") + "</div></div></div>";
    app.querySelectorAll(".title svg").forEach((s) => (s.style.cssText = "width:44px;height:44px"));
    return document.getElementById("content");
  };
  // 제목 두 가지 색 : "나의|학급 역할" → 앞은 파랑, 뒤는 노랑
  C.title2 = (a, b) => C.esc(a) + (b ? ' <span class="y">' + C.esc(b) + "</span>" : "");

  /* ---------- 알림 ---------- */
  C.toast = function (msg, type) {
    let box = document.getElementById("toastBox");
    if (!box) { box = document.createElement("div"); box.id = "toastBox"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.classList.add("bye"), 3000);
    setTimeout(() => t.remove(), 3400);
  };
  // 🔧 화면 파일과 앱스크립트가 짝이 맞는지 확인 (앱스크립트를 '새 버전'으로 배포 안 하면 새 기능이 안 돼요)
  C.BUILD = "2026-12-03n";
  C.oldServer = () => {
    if (C.demo || document.getElementById("oldSrv")) return;
    const d = document.createElement("div");
    d.id = "oldSrv"; d.className = "old-srv";
    d.innerHTML = "⚠️ 앱스크립트가 예전 버전이에요. 새 기능(자리 바꾸기·여러 곡 승인 등)이 안 되고 느릴 수 있어요.<br>앱스크립트에 새 Code.gs를 붙여 넣고 <b>배포 → 배포 관리 → ✏️ 수정 → 버전: 새 버전 → 배포</b>를 눌러 주세요. <button type=\"button\">닫기</button>";
    d.querySelector("button").onclick = () => d.remove();
    document.body.prepend(d);
  };
  C.checkServer = async () => {
    if (C.demo) return;
    let sv = "?";
    try { const r = await C.call("ver"); sv = (r && r.build) || "예전"; if (sv !== C.BUILD) C.oldServer(); } catch (e) {}
    // 오른쪽 아래 작은 글씨 : 화면 파일 · 앱스크립트 버전 (둘이 같으면 제대로 올라간 것)
    let b = document.getElementById("verTag");
    if (!b) { b = document.createElement("div"); b.id = "verTag"; b.className = "ver-tag"; document.body.appendChild(b); }
    b.textContent = "화면 " + C.BUILD + " · 서버 " + sv + (sv === C.BUILD ? " ✓" : " ✗");
  };
  C.err = (e) => C.toast((e && e.message) || "오류가 났어요", "error");

  /* ---------- 대화상자 (브라우저 기본 창 대신) ---------- */
  C.modal = function (html, o) {
    o = o || {};
    return new Promise((resolve) => {
      const ov = document.createElement("div");
      ov.className = "modal-ov";
      ov.innerHTML = '<div class="modal ' + (o.wide ? "wide" : "") + '" role="dialog">' + html + "</div>";
      document.body.appendChild(ov);
      const close = (v) => { ov.remove(); resolve(v); };
      ov.addEventListener("click", (e) => {
        if (e.target === ov) return close(null);
        const b = e.target.closest("[data-close]");
        if (b) close(b.dataset.close === "ok" ? (o.collect ? o.collect(ov) : true) : null);
      });
      ov.addEventListener("keydown", (e) => {
        if (e.key === "Escape") close(null);
        if (e.key === "Enter" && e.target.tagName === "INPUT" && o.collect) { e.preventDefault(); close(o.collect(ov)); }
      });
      if (o.onOpen) o.onOpen(ov, close);
      const f = ov.querySelector("input:not([type=checkbox]):not([type=radio]), select, textarea");
      if (f) setTimeout(() => { if (!ov.contains(document.activeElement)) f.focus(); }, 30);
    });
  };
  C.confirm = (msg, ok, danger) => C.modal('<div class="modal-msg">' + msg + '</div><div class="row end"><button class="pbtn white" data-close="no">취소</button><button class="pbtn ' + (danger ? "red" : "") + '" data-close="ok">' + (ok || "확인") + "</button></div>");
  C.alert = (msg) => C.modal('<div class="modal-msg">' + msg + '</div><div class="row end"><button class="pbtn" data-close="ok">확인</button></div>');
  C.form = (title, body, ok, wide) => C.modal("<h3>" + title + "</h3>" + body + '<div class="row end mt"><button class="pbtn white" data-close="no">취소</button><button class="pbtn" data-close="ok">' + (ok || "저장") + "</button></div>",
    { wide, collect: (ov) => { const o = {}; C.$$("[name]", ov).forEach((el) => (o[el.name] = el.type === "checkbox" ? el.checked : el.value)); return o; } });

  C.busy = async function (btn, fn) {
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { C.err(e); } finally { if (btn) btn.disabled = false; }
  };

  /* ---------- 내려받기 (엑셀에서 열 수 있는 CSV) ---------- */
  C.csv = (rows) => rows.map((r) => r.map((v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
  C.download = function (name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  C.modeBadge = function () {
    if (!C.demo || document.querySelector(".mode-badge")) return;
    const b = document.createElement("div");
    b.className = "mode-badge demo no-print";
    b.textContent = "🧪 체험 모드 · 이 기기에만 저장 (config.js에 서버 주소를 넣으면 실제 사용)";
    document.body.appendChild(b);
  };

  // 진행 막대
  C.pbar = (val, max, big) => {
    const pct = max > 0 ? Math.min(100, (val * 100) / max) : 0;
    return '<div class="pbar ' + (big ? "big " : "") + (pct >= 100 ? "done" : "") + '"><i style="width:' + pct + '%"></i><b>' + C.num(val) + " / " + C.num(max) + " (" + Math.floor(pct) + "%)</b></div>";
  };
})();

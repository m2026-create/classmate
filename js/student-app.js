/* =====================================================================
   🧒 학생 화면 (허브) — 로그인(유지) · 내 정보와 포인트 · 기능 버튼
   ===================================================================== */
(function () {
  const esc = C.esc;
  let ME = null;

  const ctx = {
    get me() { return ME; },
    pt: () => (ME ? ME.settings.pointName : "포인트"),
    reload: async () => { await loadMe(); return ME; },
    render: () => render(),
    go: (id) => (location.hash = id ? "#" + id : ""),
    act: (btn, action, data, onOk) => C.busy(btn, async () => {
      const r = await C.S(action, data);
      await loadMe();
      if (onOk) onOk(r); else if (r && r.message) C.toast(r.message, "ok");
      render();
      return r;
    }),
  };
  window.StudentCtx = ctx;

  async function boot() {
    C.onAuthLost = () => { ME = null; login(); };
    try { await C.ready(); } catch (e) { return C.err(e); }
    if (C.sTok()) { await loadMe(); if (ME) return start(); }
    login();
  }

  async function loadMe() {
    try { ME = await C.S("me"); } catch (e) { ME = null; if (e.code !== "AUTH_S") C.err(e); }
  }

  /* ---------- 로그인 ---------- */
  async function login() {
    let b = {};
    try { b = await C.call("boot"); } catch (e) {}
    const el = C.frame({ icon: "card", title: C.title2("우리 반", "로그인"), ribbon: b.className ? esc(b.className) + " · 함께 가꾸어요" : "번호와 비밀번호를 넣어요" });
    el.innerHTML = '<div class="pcard sky" style="max-width:440px;margin:0 auto"><div class="center">' + PX.svg("boy").replace("<svg", '<svg style="width:72px;height:72px"') + PX.svg("girl").replace("<svg", '<svg style="width:72px;height:72px"') + "</div>" +
      '<div class="field"><label for="ln">내 번호</label><input class="pinput big-pin" id="ln" type="number" inputmode="numeric" min="1" max="99" placeholder="번호"></div>' +
      '<div class="field"><label for="lp">비밀번호</label><input class="pinput big-pin" id="lp" type="password" maxlength="12" placeholder="••••" autocomplete="current-password"></div>' +
      '<label class="check"><input type="checkbox" id="keep" checked> 로그인 유지 (내 기기에서만 켜요)</label>' +
      '<div class="err" id="er"></div><button class="pbtn lg full" id="go">들어가기</button>' +
      '<p class="small muted center mt">처음 비밀번호는 0000이에요.</p></div>';
    const go = () => C.busy(C.$("#go"), async () => {
      try {
        const r = await C.call("studentLogin", { num: C.$("#ln").value, pw: C.$("#lp").value });
        C.setSTok(r.token, C.$("#keep").checked);
        await loadMe();
        start();
      } catch (x) { C.$("#er").textContent = x.message; C.$("#lp").value = ""; }
    });
    C.$("#go").onclick = go;
    C.$("#lp").onkeydown = (e) => { if (e.key === "Enter") go(); };
    C.$("#ln").onkeydown = (e) => { if (e.key === "Enter") C.$("#lp").focus(); };
    C.$("#ln").focus();
  }

  function start() {
    // 화면을 옮길 때마다 바로 그리고, 최신 자료를 받아 한 번 더 그려요 (입력 중이면 그대로)
    window.onhashchange = async () => {
      render();
      const before = JSON.stringify(ME);
      await loadMe();
      const a = document.activeElement, typing = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
      if (ME && JSON.stringify(ME) !== before && !typing && !document.querySelector(".modal-ov")) render();
      else if (!ME) login();
    };
    render();
  }

  function render() {
    if (!ME) return login();
    const id = location.hash.replace("#", "");
    let mod = id && Hub.get(id);
    if (mod && mod.student && !Hub.canSee(mod, "student", ctx)) mod = null; // 버튼이 안 보이는 화면은 주소로도 못 들어가요
    const actions = '<button class="pbtn sm white" id="sRef" title="새로고침">🔄</button><button class="pbtn sm white" id="sOut">👋 나가기</button>';
    const bottom = '<button class="pbtn" data-home>' + PX.svg("house") + "홈</button>";
    const el = mod && mod.student
      ? C.frame({ icon: Hub.val(mod.student.icon, ctx) || mod.icon, title: C.title2(Hub.val(mod.student.title, ctx) || mod.title), ribbon: esc(Hub.val(mod.student.desc, ctx) || ""), actions, bottom })
      : C.frame({ icon: "star", title: C.title2("나의", "학급"), ribbon: "우리는 " + esc(ME.settings.className || "행복한 우리 반") + "! 함께 가꾸어요", actions });
    C.$("#sOut").onclick = () => { C.setSTok(""); ME = null; location.hash = ""; login(); };
    C.$("#sRef").onclick = (e) => C.busy(e.target, async () => { await loadMe(); render(); });
    C.$$("[data-home]").forEach((b) => (b.onclick = () => ctx.go("")));
    if (mod && mod.student) { mod.student.render(el, ctx); window.scrollTo(0, 0); return; }
    home(el);
  }

  function home(el) {
    const m = ME.me, pt = esc(ctx.pt());
    const notes = [];
    if (!m.name) notes.push('<div class="pcard lemon mb row"><span class="grow">✏️ 아직 이름이 없어요. <b>내 정보</b>에서 이름을 적어 주세요!</span><a class="pbtn sm" href="#account">이름 정하기</a></div>');
    if (m.mustChange) notes.push('<div class="pcard pink mb row"><span class="grow">🔑 처음 비밀번호(0000)를 쓰고 있어요. 나만 아는 비밀번호로 바꿔요!</span><a class="pbtn sm pink" href="#account">비밀번호 바꾸기</a></div>');
    // 📬 새 메시지 (역할 배정 · 포인트 지급 알림)
    if (ME.notes && ME.notes.length) notes.unshift('<div class="pcard lemon mb" id="newNotes"><div class="row"><h3 class="grow" style="margin:0">📬 새 메시지 ' + ME.notes.length + '개</h3><button class="pbtn sm" id="readAll">모두 확인</button></div>' +
      ME.notes.slice(0, 5).map((n) => '<div class="row small" style="padding:6px 0;border-bottom:2px dashed #e9cf7a"><span class="grow">' + esc(n.text) + '</span><span class="muted">' + C.fmt(n.at) + "</span></div>").join("") +
      (ME.notes.length > 5 ? '<a class="small" href="#inbox">모두 보기 →</a>' : "") + "</div>");
    el.innerHTML = notes.join("") +
      '<div class="pcard sky profile mb"><div class="avatar">' + PX.svg(m.avatar === "girl" ? "girl" : "boy") + '</div><div><div class="who">' + m.num + '번</div><div class="nm" id="myName">' + esc(m.name || "이름을 정해 주세요") +
      '</div><span class="nametag mt" style="display:inline-block">' + esc(ME.settings.className || "우리 반") + '</span>' + (ME.roles.length ? ' <span class="tag" style="background:var(--lemon)">⭐ ' + ME.roles.map((r) => esc(r.name)).join(", ") + "</span>" : "") + '</div><div class="coinbox"><div class="small">내 ' + pt + '</div><div class="n" id="myPoint">' + PX.svg("coin") + " " + C.num(ME.balance) + "</div></div></div>" +
      (ME.recent.length ? '<div class="pcard paper mb"><h3>최근 ' + pt + " 기록</h3>" + ME.recent.map((l) => '<div class="row small" style="padding:3px 0;border-bottom:2px dashed #efdcbc"><span class="grow">' + esc(l.reason) + ' <span class="muted">' + C.fmt(l.at) + '</span></span><b class="' + (l.amount >= 0 ? "plus" : "minus") + '">' + (l.amount > 0 ? "+" : "") + l.amount + "</b></div>").join("") + "</div>" : "") +
      Hub.tiles("student", ctx);
    if (C.$("#readAll")) C.$("#readAll").onclick = (e) => C.busy(e.target, async () => { await C.S("notesRead"); await loadMe(); render(); });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();

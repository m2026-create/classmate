/* =====================================================================
   🧒 학생 화면 (허브) — 로그인(유지) · 내 정보와 포인트 · 기능 버튼
   ===================================================================== */
(function () {
  const esc = C.esc;
  let ME = null, fromWrite = false;
  // ⚡ 내 정보를 이 기기에 잠깐 기억 (로그인 유지를 켰을 때만 오래, 아니면 창을 닫으면 지워짐)
  const MK = "hub.scache";
  const store = () => (C.sRemembered() ? localStorage : sessionStorage);
  const saveMe = () => { try { if (ME && C.sTok()) store().setItem(MK, JSON.stringify({ tok: C.sTok().slice(-12), ME })); } catch (e) {} };
  const cachedMe = () => { try { const c = JSON.parse(sessionStorage.getItem(MK) || localStorage.getItem(MK) || "null"); return c && c.tok === C.sTok().slice(-12) ? c.ME : null; } catch (e) { return null; } };
  const dropMe = () => { try { sessionStorage.removeItem(MK); localStorage.removeItem(MK); } catch (e) {} };
  C.onMe = (me) => { ME = me; fromWrite = true; saveMe(); }; // 저장하면서 같이 받은 내 정보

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
    C.onAuthLost = () => { ME = null; dropMe(); login(); };
    try { await C.ready(); } catch (e) { return C.err(e); }
    if (C.sTok()) {
      const c = cachedMe();
      if (c) { ME = c; start(); loadMe().then(() => { if (!ME) login(); else render(); }); return; } // 지난 화면 먼저
      await loadMe(); if (ME) return start();
    }
    login();
  }

  async function loadMe() {
    if (fromWrite && ME) { fromWrite = false; return; } // 방금 저장하면서 받은 내 정보가 있으면 다시 묻지 않아요
    try { ME = await C.S("me"); fromWrite = false; saveMe(); } catch (e) { if (e.code === "AUTH_S" || !ME) { ME = null; dropMe(); } if (e.code !== "AUTH_S") C.err(e); }
  }

  /* ---------- 로그인 ---------- */
  async function login() {
    C.$$(".side-ban").forEach((x) => x.remove()); document.body.classList.remove("has-ban");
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
    startWatch();
  }

  // ⚡ 새 소식 확인 : 8초마다 숫자 하나만 물어보고(아주 가벼움), 바뀌었으면 내 정보를 다시 받아요.
  //   메인 화면이면 바로 다시 그리고, 다른 화면(체크·입력 중일 수 있음)이면 내 정보만 바꿔 둬요.
  let watch = 0, lastV = -1;
  function startWatch() {
    if (watch) return;
    watch = setInterval(async () => {
      if (document.hidden || !ME || !C.sTok()) return;
      try {
        const r = await C.call("ver");
        if (r.v === ME.v || r.v === lastV) return; // 내 정보가 받은 뒤로 바뀐 게 없음
        lastV = r.v;
        const before = JSON.stringify(ME);
        fromWrite = false; await loadMe();
        if (!ME) return login();
        if (JSON.stringify(ME) === before) return;
        const id = location.hash.replace("#", ""), a = document.activeElement;
        const busy = (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || document.querySelector(".modal-ov");
        const mod = id && Hub.get(id);
        if (!busy && (!id || !mod || (mod.student && mod.student.live))) { const y = window.scrollY; render(); window.scrollTo(0, y); }
      } catch (e) {}
    }, 8000);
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
    banners();
    C.$("#sOut").onclick = () => { C.setSTok(""); dropMe(); ME = null; location.hash = ""; banners(); login(); };
    C.$("#sRef").onclick = (e) => C.busy(e.target, async () => { await loadMe(); render(); });
    C.$$("[data-home]").forEach((b) => (b.onclick = () => ctx.go("")));
    if (mod && mod.student) { mod.student.render(el, ctx); window.scrollTo(0, 0); return; }
    home(el);
  }

  // 🎉 성공한 이벤트 : 선생님이 게시하면 화면 양옆에 (기본 7일)
  function banners() {
    C.$$(".side-ban").forEach((x) => x.remove());
    const list = (ME && ME.banners) || [];
    document.body.classList.toggle("has-ban", list.length > 0);
    if (!list.length) return;
    const pt = esc(ctx.pt());
    const L = document.createElement("div"), R = document.createElement("div");
    L.className = "side-ban l"; R.className = "side-ban r";
    L.innerHTML = list.map((b) => '<div class="pcard lemon">' + PX.svg("trophy").replace("<svg", '<svg style="width:56px;height:56px"') + '<div class="big">🎉 이벤트 성공!</div><div class="ttl">' + esc(b.title) + '</div><div class="small">' + b.people + "명이 함께 " + C.num(b.total) + " " + pt + " 모았어요</div></div>").join("");
    R.innerHTML = list.map((b) => '<div class="pcard pink">' + PX.svg("gift").replace("<svg", '<svg style="width:56px;height:56px"') + '<div class="big">🎁 ' + esc(b.reward || "보상") + "</div>" + (b.desc ? '<div class="small mt">' + esc(b.desc) + "</div>" : "") + '<div class="small mt muted">목표 ' + C.num(b.goal) + " " + pt + " 달성</div></div>").join("");
    document.body.appendChild(L); document.body.appendChild(R);
  }

  function home(el) {
    const m = ME.me, pt = esc(ctx.pt());
    const notes = [];
    if (!m.name) notes.push('<div class="pcard lemon mb row"><span class="grow">✏️ 아직 이름이 없어요. <b>내 정보</b>에서 이름을 적어 주세요!</span><a class="pbtn sm" href="#account">이름 정하기</a></div>');
    if (m.mustChange) notes.push('<div class="pcard pink mb row"><span class="grow">🔑 처음 비밀번호(0000)를 쓰고 있어요. 나만 아는 비밀번호로 바꿔요!</span><a class="pbtn sm pink" href="#account">비밀번호 바꾸기</a></div>');
    // 📬 새 메시지 (역할 배정 · 포인트 지급 알림)
    if (ME.notes && ME.notes.length) notes.unshift('<div class="pcard lemon mb" id="newNotes"><div class="row"><h3 class="grow" style="margin:0">📬 새 메시지 ' + ME.notes.length + '개</h3><button class="pbtn sm" id="readAll">모두 확인</button></div>' +
      ME.notes.slice(0, 5).map((n) => { const today = C.dayStr(n.at) === C.today(); return '<div class="row small' + (today ? " note-today" : "") + '" style="padding:6px 8px;margin-top:4px' + (today ? "" : ";border-bottom:2px dashed #e9cf7a") + '">' + (today ? '<span class="tag" style="background:var(--pink)">오늘</span>' : "") + '<span class="grow">' + esc(n.text) + '</span><span class="muted">' + C.fmt(n.at) + "</span></div>"; }).join("") +
      (ME.notes.length > 5 ? '<a class="small" href="#inbox">모두 보기 →</a>' : "") + "</div>");
    if (ME.banners && ME.banners.length) notes.unshift(ME.banners.map((b) => '<div class="pcard lemon mb top-ban center"><b>🎉 이벤트 성공! ' + esc(b.title) + "</b>" + (b.reward ? " · 🎁 " + esc(b.reward) : "") + "</div>").join(""));
    el.innerHTML = notes.join("") +
      '<div class="pcard sky profile mb"><div class="avatar">' + PX.svg(m.avatar === "girl" ? "girl" : "boy") + '</div><div><div class="who">' + m.num + '번</div><div class="nm" id="myName">' + esc(m.name || "이름을 정해 주세요") +
      '</div><span class="nametag mt" style="display:inline-block">' + esc(ME.settings.className || "우리 반") + '</span>' + (ME.roles.length ? ' <span class="tag" style="background:var(--lemon)">⭐ ' + ME.roles.map((r) => esc(r.name)).join(", ") + "</span>" : "") + '</div><div class="coinbox"><div class="small">내 ' + pt + '</div><div class="n" id="myPoint">' + PX.svg("coin") + " " + C.num(ME.balance) + "</div></div></div>" +
      (ME.recent.length ? '<div class="pcard paper mb"><h3>최근 ' + pt + " 기록</h3>" + ME.recent.map((l) => '<div class="row small" style="padding:3px 0;border-bottom:2px dashed #efdcbc"><span class="grow">' + esc(l.reason) + ' <span class="muted">' + C.fmt(l.at) + '</span></span><b class="' + (l.amount >= 0 ? "plus" : "minus") + '">' + (l.amount > 0 ? "+" : "") + l.amount + "</b></div>").join("") + "</div>" : "") +
      Hub.tiles("student", ctx);
    if (C.$("#readAll")) C.$("#readAll").onclick = (e) => C.busy(e.target, async () => { await C.S("notesRead"); await loadMe(); render(); });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();

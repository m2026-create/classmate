/* =====================================================================
   🧑‍🏫 선생님 화면 (허브) — 로그인 · 메인 버튼 · 각 관리 화면으로 이동
   ===================================================================== */
(function () {
  const esc = C.esc;
  let D = null, poll = null, dirty = false, gotState = false, pending = 0, queue = Promise.resolve();
  // ⚡ 지난 자료를 이 기기에 잠깐 기억 → 들어오자마자 화면을 그리고, 바뀐 것만 서버에서 받아요 (잠그기 하면 지워요)
  const CK = "hub.tcache";
  const saveCache = (() => { let t = 0; return () => { clearTimeout(t); t = setTimeout(() => { try { if (D && C.tTok()) localStorage.setItem(CK, JSON.stringify({ tok: C.tTok().slice(-12), D })); } catch (e) {} }, 400); }; })();
  const loadCache = () => { try { const c = JSON.parse(localStorage.getItem(CK) || "null"); return c && c.tok === C.tTok().slice(-12) ? c.D : null; } catch (e) { return null; } };
  const dropCache = () => { try { localStorage.removeItem(CK); } catch (e) {} };
  // 🔒 잠그기 : 이 컴퓨터에 남은 학생 이름 사본도 지워요 (시트에 이미 저장된 것만 · 못 올린 자료는 남겨요)
  const dropNames = () => { try {
    localStorage.removeItem("hub.seat.hub"); localStorage.removeItem("hub.present");
    const st = JSON.parse(localStorage.getItem("hub.seat.store") || "null"); if (st && st.synced) localStorage.removeItem("hub.seat.store");
    if (window.__present) window.__present.reset();
  } catch (e) {} };
  function merge(r) {
    if (!r || r.unchanged) return false;
    if (r.partial && D) { Object.keys(r).forEach((k) => { if (k !== "partial") D[k] = r[k]; }); }
    else D = r;
    saveCache();
    return true;
  }
  C.tvProvider = () => (D && D.tv ? D.tv : null);
  C.onState = (st) => { if (merge(st)) gotState = true; };

  /* 모듈들이 쓰는 도구 모음 */
  const ctx = {
    get D() { return D; },
    students: () => (D ? D.students.filter((s) => s.active).sort((a, b) => a.num - b.num) : []),
    all: () => (D ? D.students.slice().sort((a, b) => a.num - b.num) : []),
    stu: (id) => (D ? D.students.find((s) => s.id === id) : null),
    sName: (id) => { const s = ctx.stu(id); return s ? s.num + "번 " + (s.name || "(이름 없음)") : "(삭제된 학생)"; },
    bal: (id) => (D && D.balances[id]) || 0,
    pt: () => (D ? D.settings.pointName : "포인트"),
    refresh: (force) => refresh(force),
    render: () => render(),
    go: (id) => go(id),
    // 서버에 바꾸기 요청 → 새로 불러오기 → 다시 그리기
    // 기다리지 않고 보내기 (화면은 모듈이 먼저 바꿔 둠) → 끝나면 진짜 자료로 다시 그리기
    send: async (action, data) => {
      gotState = false;
      try {
        const r = await C.T(action, data);
        if (!gotState) await refresh(true);
        if (canRedraw()) { const y = window.scrollY; render(); window.scrollTo(0, y); }
        return r;
      } catch (e) { C.err(e); await refresh(true); render(); throw e; }
    },
    // ⚡ 기다리지 않기 : 화면을 먼저 바꾸고(patch) 바로 다시 그린 뒤, 서버 저장은 뒤에서 차례대로
    //    저장이 실패하면 알려 주고 서버 자료로 되돌려요
    fast: (action, data, patch, okMsg, opt) => {
      opt = opt || {};
      if (patch) { try { patch(D); } catch (e) {} saveCache(); }
      redraw();
      if (okMsg) C.toast(okMsg, "ok");
      pending++;
      const job = queue.then(async () => {
        gotState = false;
        let r;
        try { r = await C.T(action, data); }
        catch (e) { if (e.code === "NO_ACTION" && opt.fallback) r = await opt.fallback(); else throw e; }
        if (!gotState || opt.fallback) await refresh(true, true);
        return r;
      });
      queue = job.catch(() => {});
      job.then((r) => { pending--; if (!pending) redraw(); if (opt.done) opt.done(r); })
        .catch(async (e) => { pending--; C.err(e); await refresh(true, true); redraw(); });
      return job;
    },
    act: (btn, action, data, okMsg) => C.busy(btn, async () => {
      gotState = false;
      const r = await C.T(action, data);
      if (!gotState) await refresh(true); // (보통은 저장할 때 바뀐 자료가 같이 와서 다시 묻지 않아요)
      render();
      const m = typeof okMsg === "function" ? okMsg(r) : okMsg;
      if (m) C.toast(m, "ok");
      return r;
    }),
  };
  window.TeacherCtx = ctx;

  async function boot() {
    C.onAuthLost = () => { stopPoll(); dropCache(); D = null; login(); };
    try { await C.ready(); } catch (e) { return C.err(e); }
    C.modeBadge();
    if (C.tTok()) {
      const c = loadCache();
      if (c) { D = c; startHub(); refresh(false).then((ch) => { if (ch && canRedraw()) render(); }); return; }
      if (await refresh(true)) return startHub();
    }
    login();
  }

  async function login() {
    let b;
    try { b = await C.call("boot"); } catch (e) { C.frame({ title: "연결 오류" }).innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; return; }
    const el = C.frame({ icon: "lock", title: C.title2("선생님", "관리실"), ribbon: b.className ? esc(b.className) : "우리 반 학급 허브" });
    if (!b.hasTeacher) {
      el.innerHTML = '<div class="pcard paper" style="max-width:460px;margin:0 auto"><h2>🏫 처음 설정하기</h2><p class="muted small">선생님 비밀번호를 정하면 시작해요. 학생 정보는 선생님 구글 시트에만 저장돼요.</p>' +
        '<div class="field"><label>반 이름</label><input class="pinput" id="cn" maxlength="20" placeholder="예) 5학년 장미반"></div>' +
        '<div class="field"><label>선생님 비밀번호 (4자 이상)</label><input class="pinput" id="p1" type="password" autocomplete="new-password"></div>' +
        '<div class="field"><label>비밀번호 한 번 더</label><input class="pinput" id="p2" type="password" autocomplete="new-password"></div>' +
        '<div class="err" id="er"></div><button class="pbtn lg full" id="go">시작하기</button></div>';
      C.$("#go").onclick = (e) => C.busy(e.target, async () => {
        if (C.$("#p1").value !== C.$("#p2").value) return (C.$("#er").textContent = "비밀번호 두 개가 달라요.");
        try {
          const r = await C.call("teacherSetup", { pw: C.$("#p1").value, className: C.$("#cn").value });
          C.setTTok(r.token);
          await refresh(true);
          startHub();
          C.toast("🎉 준비 완료! '학생 계정'에서 계정을 만들어 주세요.", "ok");
        } catch (x) { C.$("#er").textContent = x.message; }
      });
      return;
    }
    el.innerHTML = '<div class="pcard paper center" style="max-width:420px;margin:0 auto">' + PX.svg("lock").replace("<svg", '<svg style="width:64px;height:64px"') +
      '<h2>선생님 비밀번호</h2><input class="pinput big-pin" id="pw" type="password" autocomplete="current-password"><div class="err" id="er"></div><button class="pbtn lg full" id="go">들어가기</button></div>';
    const go2 = () => C.busy(C.$("#go"), async () => {
      try {
        const r = await C.call("teacherLogin", { pw: C.$("#pw").value });
        C.setTTok(r.token);
        await refresh(true);
        startHub();
      } catch (x) { C.$("#er").textContent = x.message; C.$("#pw").value = ""; }
    });
    C.$("#go").onclick = go2;
    C.$("#pw").onkeydown = (e) => { if (e.key === "Enter") go2(); };
    C.$("#pw").focus();
  }

  async function refresh(force, mine) {
    if (pending && !mine) return false; // 저장 중에는 예전 자료로 덮어쓰지 않게
    try {
      const r = await C.T("tState", { since: force || !D ? -1 : D.version, tv: D && D.tv ? D.tv : null });
      return merge(r);
    } catch (e) { if (e.code !== "AUTH_T") C.err(e); return false; }
  }

  function startHub() {
    C.checkServer();
    // 화면을 옮길 때마다 바로 그리고, 새 소식이 있으면 한 번 더 그려요
    window.onhashchange = async () => { render(); if ((await refresh(false)) && canRedraw()) render(); };
    render();
    // 다른 탭에 있다가 돌아오면 바로 새로 불러와요
    document.onvisibilitychange = async () => { if (!document.hidden && D && (await refresh(false)) && canRedraw()) render(); };
    stopPoll();
    poll = setInterval(async () => {
      if (document.hidden || !D) return;
      if ((await refresh(false)) && canRedraw()) { const y = window.scrollY; render(); window.scrollTo(0, y); }
    }, 5000); // (바뀐 게 없으면 숫자 하나만 확인 → 가벼워요)
  }
  function stopPoll() { if (poll) clearInterval(poll); poll = null; }
  function canRedraw() {
    const a = document.activeElement;
    const typing = a && (/TEXTAREA|SELECT/.test(a.tagName) || (a.tagName === "INPUT" && !/checkbox|radio|button|submit/.test(a.type)));
    return !dirty && !typing && !document.querySelector(".modal-ov, .board-tv");
  }
  function redraw() { if (canRedraw()) { const y = window.scrollY; render(); window.scrollTo(0, y); } }
  function go(id) { location.hash = id ? "#" + id : ""; }

  function render() {
    if (!D) return;
    const id = location.hash.replace("#", "");
    const mod = id && Hub.get(id);
    const actions = '<a class="pbtn sm white" href="student.html" target="_blank">🧒 학생 화면</a><button class="pbtn sm white" id="tRef" title="새로고침">🔄</button><button class="pbtn sm white" id="tOut">🔒 잠그기</button>';
    const bottom = mod ? '<button class="pbtn" data-home>' + PX.svg("house") + "홈</button>" + '<button class="pbtn navy" data-home>' + PX.svg("clip") + "관리 목록</button>" : "";
    const el = mod && mod.teacher
      ? C.frame({ icon: Hub.val(mod.teacher.icon, ctx) || mod.icon, title: C.title2(Hub.val(mod.teacher.title, ctx) || mod.title), ribbon: esc(Hub.val(mod.teacher.desc, ctx) || ""), actions, bottom })
      : C.frame({ icon: "star", title: C.title2("선생님", "관리실"), ribbon: esc(D.settings.className || "우리 반") + " 학급 허브 · 버튼을 눌러 관리해요", actions });
    dirty = false;
    el.oninput = el.onchange = (e) => { if (e.target.matches("input:not([type=checkbox]), textarea, select")) dirty = true; };
    C.$("#tOut").onclick = () => { if (window.PresentFlush) window.PresentFlush(); C.setTTok(""); dropCache(); dropNames(); stopPoll(); D = null; location.hash = ""; login(); };
    C.$("#tRef").onclick = (e) => C.busy(e.target, async () => { await refresh(true); render(); C.toast("🔄 새로 불러왔어요"); });
    C.$$("[data-home]").forEach((b) => (b.onclick = () => go("")));
    if (mod && mod.teacher) { mod.teacher.render(el, ctx); window.scrollTo(0, 0); return; }
    home(el);
  }

  function home(el) {
    const st = ctx.students();
    const today = C.dayStr(Date.now());
    const given = D.ledger.filter((l) => l.kind === "give" && C.dayStr(l.at) === today).reduce((s, l) => s + l.amount, 0);
    const openEv = D.events.filter((e) => e.status === "open").length;
    const ds = D.dataStats;
    el.innerHTML =
      (ds.level !== "ok" ? '<div class="pcard ' + (ds.level === "danger" ? "pink" : "lemon") + ' mb"><b>⚠️ 기록이 ' + C.num(ds.total) + "줄 쌓였어요.</b> " +
        (ds.level === "danger" ? "앱이 많이 느려질 수 있어요." : "조금씩 느려질 수 있어요.") + ' <a href="#settings">설정 → 데이터 관리</a>에서 백업 후 정리해 주세요.</div>' : "") +
      '<div class="cards mb" style="grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr))">' +
      stat("card", "학생", st.length + "명") + stat("coin", "오늘 준 " + esc(ctx.pt()), C.num(given)) + stat("gift", "진행 중 이벤트", openEv + "개") +
      stat("letter", "음악 승인 대기", D.music.filter((m) => m.status === "pending").length + "곡") + "</div>" +
      Hub.tiles("teacher", ctx) +
      '<div class="row center mt"><a class="pbtn yellow" href="play.html" target="_blank">' + PX.svg("tv") + "음악 편지 뽑기 화면 (교실 TV)</a></div>";
  }
  function stat(icon, label, val) {
    return '<div class="pcard paper row" style="padding:14px 18px">' + PX.svg(icon).replace("<svg", '<svg style="width:40px;height:40px"') + '<div><div class="small muted">' + label + '</div><div class="B" style="font-size:24px">' + val + "</div></div></div>";
  }

  document.addEventListener("DOMContentLoaded", boot);
})();

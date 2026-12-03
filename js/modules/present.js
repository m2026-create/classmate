/* =====================================================================
   🎤 발표 관리 (선생님) — '오늘의 발표 친구' 프로그램을 학급 허브로 옮김
   · 발표 뽑기 : 남녀 번갈아(또는 완전 랜덤) · 한 바퀴 안에서는 안 한 친구만 · 다 돌면 자동으로 다음 바퀴
   · 자발 발표 : 명단에서 친구를 누르면 발표 1번 (− 로 취소)
   · 발표할 때마다 발표 포인트가 쌓이고 [발표 포인트 지급하기]로 한꺼번에 지급 (뽑기 + 자발 합산)
   · 마감하면 마감~마감 사이 발표 횟수를 기록으로 남겨요
   · 명단·성별은 '학생 계정'의 명단을 그대로 써요 (학생 이름은 선생님 시트에만)
   · 이 컴퓨터에 먼저 저장 → 잠시 뒤 선생님 시트에도 저장 (빠르게)
   ===================================================================== */
(function () {
  const esc = C.esc, LK = "hub.present";
  let P = null, tab = "draw", saveT = null, loading = null, undoSnap = null, lastWin = null;

  const blank = () => ({ __at: 0, settings: { mode: "alternate", start: "M", pt: 1 }, rest: [], cur: fresh(), records: [], unpaid: {}, payLog: [] });
  const fresh = () => ({ startedAt: Date.now(), round: 1, done: [], last: null, picks: [] });
  const fix = (x) => {
    const b = blank(); x = x && typeof x === "object" ? x : {};
    x.settings = Object.assign(b.settings, x.settings || {}); x.rest = x.rest || []; x.cur = Object.assign(fresh(), x.cur || {});
    x.records = x.records || []; x.unpaid = x.unpaid || {}; x.payLog = x.payLog || []; x.__at = x.__at || 0;
    return x;
  };
  const lget = () => { try { return JSON.parse(localStorage.getItem(LK) || "null"); } catch (e) { return null; } };
  const lset = () => { try { localStorage.setItem(LK, JSON.stringify(P)); } catch (e) {} };

  // ---------- 저장 : 이 컴퓨터 → 1.5초 뒤 시트 ----------
  function touch() {
    P.__at = Date.now(); lset();
    clearTimeout(saveT); saveT = setTimeout(push, 1500);
  }
  async function push() {
    saveT = null;
    try { const r = await C.T("presentSave", { data: P }); if (r && r.stale && r.data) { P = fix(r.data); lset(); redraw(); C.toast("다른 컴퓨터에서 바꾼 발표 기록으로 맞췄어요"); } }
    catch (e) { saveT = setTimeout(push, 8000); }
  }
  function flushNow() {
    if (!saveT) return;
    clearTimeout(saveT); saveT = null;
    try {
      const req = JSON.stringify({ action: "presentSave", token: C.tTok(), data: { data: P } });
      if (C.demo && window.DEMO_API) window.DEMO_API(JSON.parse(req));
      else if (navigator.sendBeacon) navigator.sendBeacon(window.APP_CONFIG.API_URL, new Blob([req], { type: "text/plain;charset=utf-8" }));
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) flushNow(); });
  window.addEventListener("pagehide", flushNow);
  window.PresentFlush = flushNow;

  async function load() {
    if (P) return P;
    const loc = lget();
    if (loc) { P = fix(loc); C.T("presentLoad").then((r) => { if (r && r.data && (r.data.__at || 0) > (P.__at || 0)) { P = fix(r.data); lset(); redraw(); } }).catch(() => {}); return P; }
    const r = await C.T("presentLoad");
    P = fix(r && r.data); lset();
    return P;
  }

  // ---------- 명단 (학생 계정) ----------
  let CTX = null, EL = null;
  const studs = () => CTX.students();
  const actives = () => studs().filter((s) => P.rest.indexOf(s.id) < 0);
  const remaining = () => actives().filter((s) => P.cur.done.indexOf(s.id) < 0);
  const countIn = (sid, t) => P.cur.picks.filter((p) => p.sid === sid && (!t || p.t === t)).length;
  const gCls = (g) => (g === "M" ? "m" : g === "F" ? "f" : "x");
  const gTxt = (g) => (g === "M" ? "👦 남학생" : g === "F" ? "👧 여학생" : "🙂 성별 미정");
  const nm = (sid) => { const s = CTX.stu(sid); return s ? s.num + " " + (s.name || "") : "(지운 학생)"; };
  const unpaidOf = (sid) => { const u = P.unpaid[sid] || {}; return (u.d || 0) + (u.s || 0); };
  const pendingTotal = () => Object.keys(P.unpaid).filter((id) => CTX.stu(id)).reduce((a, id) => a + unpaidOf(id), 0);
  const addUnpaid = (sid, t, n) => { const u = (P.unpaid[sid] = P.unpaid[sid] || { d: 0, s: 0 }); u[t] = Math.max(0, (u[t] || 0) + n); if (!u.d && !u.s) delete P.unpaid[sid]; };
  const timeStr = (t) => C.fmt(t).split(" ")[1];
  const dateKo = (t) => { const d = new Date(t + 9 * 3600e3); return d.getUTCMonth() + 1 + "월 " + d.getUTCDate() + "일"; };

  // ---------- 뽑기 ----------
  function nextGender() { if (P.settings.mode !== "alternate") return null; return P.cur.last ? (P.cur.last === "M" ? "F" : "M") : P.settings.start; }
  function pickFrom(pool) { // 이번 기간에 발표를 적게 한 친구 먼저 (자발 발표 포함) → 같으면 무작위
    let best = Infinity, tie = [];
    pool.forEach((s) => { const c = countIn(s.id); if (c < best) { best = c; tie = [s]; } else if (c === best) tie.push(s); });
    return tie[Math.floor(Math.random() * tie.length)];
  }
  function newRound() { P.cur.round++; P.cur.done = []; P.cur.last = null; }
  function draw() {
    const act = actives();
    if (!act.length) return C.toast("발표할 친구가 없어요. 쉬는 친구를 풀어 주세요.");
    let remain = remaining();
    if (!remain.length) { newRound(); remain = actives(); }
    undoSnap = JSON.stringify({ cur: P.cur, unpaid: P.unpaid });
    const want = nextGender(); let pool = remain, fb = false;
    if (want) {
      pool = remain.filter((s) => s.gender === want);
      if (!pool.length) { pool = remain.filter((s) => !s.gender); fb = !!pool.length; }
      if (!pool.length) { pool = remain; fb = true; }
    }
    const s = pickFrom(pool); if (!s) return;
    P.cur.done.push(s.id); P.cur.last = s.gender || want || P.cur.last;
    P.cur.picks.push({ at: Date.now(), sid: s.id, t: "d", round: P.cur.round });
    addUnpaid(s.id, "d", 1);
    const finished = remaining().length === 0;
    if (finished) newRound();
    lastWin = { sid: s.id, finished, fb };
    touch(); redraw();
    if (finished) { confetti(40); setTimeout(() => C.toast("🎉 모두 한 번씩 발표했어요! " + P.cur.round + "바퀴째 시작해요", "ok"), 400); }
  }
  function undo() {
    if (!undoSnap) return;
    const x = JSON.parse(undoSnap); P.cur = x.cur; P.unpaid = x.unpaid; undoSnap = null; lastWin = { undone: true };
    touch(); redraw();
  }
  // 자발 발표
  function selfPlus(sid) {
    P.cur.picks.push({ at: Date.now(), sid, t: "s", round: P.cur.round }); addUnpaid(sid, "s", 1); touch();
  }
  function selfMinus(sid) {
    for (let i = P.cur.picks.length - 1; i >= 0; i--) if (P.cur.picks[i].sid === sid && P.cur.picks[i].t === "s") { P.cur.picks.splice(i, 1); addUnpaid(sid, "s", -1); touch(); return true; }
    return false;
  }

  // ---------- 화면 ----------
  function redraw() { if (EL && EL.isConnected && CTX) render(EL, CTX, true); }
  function confetti(n) {
    const box = document.createElement("div"); box.className = "pz-confetti";
    for (let i = 0; i < n; i++) { const c = document.createElement("i"); c.style.left = Math.random() * 100 + "vw"; c.style.background = ["#ff8fab", "#ffd23f", "#6cc35f", "#4ba3f0", "#b48cff"][i % 5]; c.style.animationDelay = Math.random() * 0.4 + "s"; box.appendChild(c); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }

  async function render(el, ctx, again) {
    EL = el; CTX = ctx;
    if (!P) {
      el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
      try { await (loading = loading || load()); } catch (e) { loading = null; return C.err(e); }
    }
    const pt = esc(ctx.pt()), pend = pendingTotal(), pendN = Object.keys(P.unpaid).filter((id) => ctx.stu(id) && unpaidOf(id)).length;
    const TABS = [["draw", "🎤 발표 뽑기"], ["self", "🙋 자발 발표"], ["log", "📒 발표 기록"], ["set", "⚙️ 설정"]];
    let body = "";
    if (tab === "draw") body = drawTab(); else if (tab === "self") body = selfTab(); else if (tab === "log") body = logTab(); else body = setTab();
    el.innerHTML =
      '<div class="pcard lemon pz-pay row"><span class="grow">💰 쌓인 발표 포인트 <b>' + C.num(pend * P.settings.pt) + " " + pt + "</b> <span class=\"small\">(" + pendN + "명 · 발표 " + pend + "번 × " + P.settings.pt + ")</span></span>" +
      '<button class="pbtn green md" id="pzPay"' + (pend ? "" : " disabled") + ">💰 발표 포인트 지급하기</button></div>" +
      '<div class="pz-tabs">' + TABS.map(([k, l]) => '<button class="pbtn ' + (tab === k ? "" : "white") + ' md" data-pt="' + k + '">' + l + "</button>").join("") + "</div>" + body;
    bind(el, ctx);
  }

  function drawTab() {
    const act = actives(), done = P.cur.done.length, tot = act.length, pct = tot ? Math.round((done / tot) * 100) : 0;
    let box = '<div class="pz-ready"><b>누구를 시켜 볼까요?</b><br>아래 커다란 버튼을 눌러 주세요! <span class="small">(스페이스바로도 뽑아요)</span></div>';
    if (lastWin && lastWin.undone) box = '<div class="pz-ready"><b>방금 뽑기를 취소했어요</b><br>다시 뽑아 주세요!</div>';
    else if (lastWin && CTX.stu(lastWin.sid)) {
      const s = CTX.stu(lastWin.sid);
      box = '<div class="pz-win ' + gCls(s.gender) + '"><div class="pz-name">' + esc(s.name || s.num + "번") + '</div><span class="tag">' + gTxt(s.gender) + " · " + s.num + "번</span>" +
        '<div class="small mt">이번 기간 <b>' + countIn(s.id) + "번째</b> 발표 · 발표 포인트 +" + P.settings.pt + " 쌓임" + (lastWin.finished ? " · 🎉 모두 한 바퀴 돌았어요!" : "") + (lastWin.fb ? " · 한쪽 성별이 다 끝나서 남은 친구 중에서 뽑았어요" : "") + "</div></div>";
    }
    const g = nextGender();
    const next = !act.length ? "" : P.settings.mode === "alternate" ? '다음 차례는 <b class="pz-' + gCls(g) + '">' + gTxt(g) + "</b> 이에요" : "<b>🎲 완전 랜덤</b>으로 뽑아요";
    const pk = P.cur.picks;
    return '<div class="pcard paper center pz-stage"><div class="pz-box" id="pzBox">' + box + "</div>" +
      '<button class="pz-big" id="pzDraw"' + (act.length ? "" : " disabled") + ">" + PX.svg("mic").replace("<svg", '<svg style="width:44px;height:44px"') + "<span>발표 뽑기!</span></button>" +
      '<p class="pz-next">' + next + '</p><button class="pbtn sm white" id="pzUndo"' + (undoSnap ? "" : " disabled") + ">↩ 방금 뽑기 취소</button></div>" +
      '<div class="pcard paper mt"><div class="row"><h3 class="grow" style="margin:0">🌀 ' + P.cur.round + '바퀴째</h3><span class="small">' + (tot ? "남은 친구 " + (tot - done) + "명" : "학생 계정에서 명단을 만들어 주세요") + "</span></div>" +
      '<div class="pbar mt"><i style="width:' + pct + '%"></i></div><div class="small center">' + done + " / " + tot + "</div>" +
      '<div class="pz-wait mt">' + act.map((s) => '<span class="pz-chip ' + (P.cur.done.indexOf(s.id) >= 0 ? "done" : gCls(s.gender)) + '">' + esc(s.name || s.num + "번") + "</span>").join("") + "</div>" +
      '<p class="small">모두 한 번씩 발표하면 <b>자동으로 새 바퀴</b>가 시작돼요. 발표 횟수는 [마감]을 누를 때까지 계속 쌓여요.</p></div>' +
      '<div class="pcard paper mt"><div class="row"><h3 class="grow" style="margin:0">📌 마감하기</h3><span class="small">' + (pk.length ? dateKo(P.cur.startedAt) + "부터 · 발표 " + pk.length + "번 (뽑기 " + pk.filter((p) => p.t === "d").length + " · 자발 " + pk.filter((p) => p.t === "s").length + ")" : "아직 발표 기록이 없어요") + "</span></div>" +
      '<div class="row mt"><button class="pbtn pink md" id="pzClose">🏁 발표 마감하고 기록 남기기</button><span class="small">마감하면 순서가 처음부터 다시 시작되고, 마감~마감 사이 발표 횟수가 [발표 기록]에 남아요. (쌓인 포인트는 그대로)</span></div>' +
      (pk.length ? '<div class="pz-wait mt"><span class="small">최근 →</span>' + pk.slice(-14).reverse().map((p) => '<span class="pz-chip r">' + (p.t === "s" ? "🙋" : "🎤") + " " + esc((CTX.stu(p.sid) || {}).name || "?") + " <small>" + timeStr(p.at) + "</small></span>").join("") + "</div>" : "") + "</div>";
  }

  function selfTab() {
    const st = studs();
    return '<div class="pcard paper"><div class="row"><h3 class="grow" style="margin:0">🙋 스스로 발표한 친구를 눌러요</h3><span class="small">누를 때마다 발표 1번 · 발표 포인트 +' + P.settings.pt + " 쌓임 · <b>−</b> 로 취소</span></div>" +
      '<div class="pick-grid pz-self mt" id="pzSelf">' + st.map((s) => {
        const d = countIn(s.id, "d"), sf = countIn(s.id, "s"), u = unpaidOf(s.id), rest = P.rest.indexOf(s.id) >= 0;
        return '<div class="pick pz-s ' + gCls(s.gender) + (rest ? " rest" : "") + '" data-id="' + esc(s.id) + '"><div class="n">' + s.num + "번" + (rest ? " 💤" : "") + '</div><div class="p">' + esc(s.name || "") + "</div>" +
          '<div class="pz-cnt">🙋 <b>' + sf + "</b> · 🎤 " + d + "</div>" + (u ? '<div class="pz-u">+' + u * P.settings.pt + "</div>" : "") +
          (sf ? '<button class="pz-minus" data-minus="' + esc(s.id) + '" title="자발 발표 1번 취소">−</button>' : "") + "</div>";
      }).join("") + "</div>" +
      '<p class="small mt">이번 기간 기준이에요 (🙋 자발 · 🎤 뽑기). 💤 쉬는 친구도 스스로 발표하면 눌러 줄 수 있어요.</p></div>';
  }

  function counts(picks) {
    const m = {};
    picks.forEach((p) => { const x = (m[p.sid] = m[p.sid] || { sid: p.sid, d: 0, s: 0 }); x[p.t === "s" ? "s" : "d"]++; });
    return m;
  }
  function bars(list) {
    const max = Math.max(1, ...list.map((c) => c.d + c.s));
    return '<div class="pz-bars">' + list.slice().sort((a, b) => b.d + b.s - (a.d + a.s) || ((CTX.stu(a.sid) || {}).num || 0) - ((CTX.stu(b.sid) || {}).num || 0)).map((c) => {
      const s = CTX.stu(c.sid), name = s ? s.num + " " + (s.name || "") : c.name || "(지운 학생)";
      return '<div class="pz-bar"><span class="pz-bn ' + gCls(s ? s.gender : c.gender) + '">' + esc(name) + (s && P.rest.indexOf(s.id) >= 0 ? " 💤" : "") + '</span><span class="pz-bt"><i class="d" style="width:' + (c.d / max) * 100 + '%"></i><i class="s" style="width:' + (c.s / max) * 100 + '%"></i></span><b>' + (c.d + c.s) + '</b><span class="small">🎤' + c.d + " 🙋" + c.s + "</span></div>";
    }).join("") + "</div>";
  }
  function logTab() {
    const cm = counts(P.cur.picks), live = studs().map((s) => cm[s.id] || { sid: s.id, d: 0, s: 0 });
    const recs = P.records.slice().reverse();
    return '<div class="pcard paper"><div class="row"><h3 class="grow" style="margin:0">📊 지금 진행 중</h3><span class="small">' + dateKo(P.cur.startedAt) + "부터 · 발표 " + P.cur.picks.length + "번 · " + P.cur.round + "바퀴째</span></div>" + bars(live) +
      '<p class="small">🟨 뽑기 · 🟩 자발</p></div>' +
      '<div class="pcard paper mt"><div class="row"><h3 class="grow" style="margin:0">📒 마감한 기록</h3><button class="pbtn sm white" id="pzCsv">📊 전체 기록 CSV</button></div>' +
      (recs.length ? recs.map((r) => '<details class="pz-rec"><summary><b>' + esc(r.label) + '</b> <span class="small">' + dateKo(r.from) + " ~ " + dateKo(r.to) + " · 발표 " + r.total + "번 · " + r.rounds + "바퀴</span></summary>" + bars(r.counts) +
        '<div class="row end"><button class="pbtn sm white" data-rcsv="' + esc(r.id) + '">CSV</button><button class="pbtn sm white" data-rdel="' + esc(r.id) + '">기록 지우기</button></div></details>').join("") : '<div class="empty">아직 마감한 기록이 없어요.</div>') + "</div>" +
      (P.payLog.length ? '<div class="pcard paper mt"><h3>💰 발표 포인트 지급 기록</h3><table class="ptable"><thead><tr><th>날짜</th><th class="num">학생</th><th class="num">발표</th><th class="num">' + esc(CTX.pt()) + "</th></tr></thead><tbody>" +
        P.payLog.slice().reverse().map((l) => "<tr><td>" + C.fmt(l.at) + '</td><td class="num">' + l.n + '명</td><td class="num">' + l.count + '번</td><td class="num">' + C.num(l.total) + "</td></tr>").join("") + "</tbody></table></div>" : "");
  }

  function setTab() {
    const S = P.settings;
    return '<div class="pcard paper"><h3>💰 발표 포인트</h3><div class="row"><span>발표 1번에</span><input class="pinput sm" type="number" min="1" max="100" id="pzPt" value="' + S.pt + '" style="width:80px"><span>' + esc(CTX.pt()) + '</span><button class="pbtn sm" id="pzPtSave">저장</button></div>' +
      '<p class="small">뽑기 발표와 자발 발표 모두 1번마다 쌓이고, 위의 [발표 포인트 지급하기]를 누르면 한꺼번에 지급해요.</p></div>' +
      '<div class="pcard paper mt"><h3>🎯 발표 순서 정하기</h3><div class="pz-modes">' +
      '<button class="pz-mode ' + (S.mode === "alternate" ? "on" : "") + '" data-mode="alternate"><b>👦↔️👧 남녀 번갈아 (기본)</b><small>남 → 여 → 남 → 여 순서로 돌아가요. 한쪽이 다 끝나면 남은 친구들로 이어서 뽑아요.</small></button>' +
      '<button class="pz-mode ' + (S.mode === "random" ? "on" : "") + '" data-mode="random"><b>🎲 완전 랜덤</b><small>성별 상관없이 아직 발표 안 한 친구 중에서 무작위로 뽑아요.</small></button></div>' +
      '<div class="row mt"><span>번갈아 할 때 누구부터?</span><select class="pinput sm" id="pzStart"><option value="M"' + (S.start === "M" ? " selected" : "") + '>남학생 먼저</option><option value="F"' + (S.start === "F" ? " selected" : "") + ">여학생 먼저</option></select></div>" +
      '<p class="small">성별은 \'학생 계정\'의 성별을 써요. 성별이 없는 친구는 남은 순서에 섞여요.</p></div>' +
      '<div class="pcard paper mt"><h3>💤 발표 쉬어가는 친구 <span class="small">이름을 눌러서 빼고 넣어요</span></h3><div class="pick-grid" id="pzRest">' +
      studs().map((s) => '<div class="pick ' + (P.rest.indexOf(s.id) >= 0 ? "on" : "") + '" data-id="' + esc(s.id) + '"><div class="n">' + s.num + "번" + (P.rest.indexOf(s.id) >= 0 ? " 💤" : "") + '</div><div class="p">' + esc(s.name || "") + "</div></div>").join("") + "</div>" +
      '<p class="small">발표를 어려워하는 친구는 빼 두면 뽑기에 나오지 않아요. 명단에서 지우는 게 아니라 <b>잠시 쉬는 것</b>이라 다시 누르면 바로 돌아와요.</p></div>' +
      '<div class="pcard paper mt"><h3>💾 자료</h3><div class="row"><button class="pbtn sm white" id="pzExp">💾 발표 자료 내려받기</button><button class="pbtn sm white" id="pzImp">📂 자료 불러오기 (예전 발표 관리 파일도 돼요)</button><input type="file" id="pzFile" accept=".json,application/json" hidden><button class="pbtn sm white" id="pzWipe">처음부터 (기록 지우기)</button></div>' +
      '<p class="small">발표 기록은 선생님 시트에 자동으로 저장돼요. 예전 \'발표 관리\' 프로그램의 데이터 파일(발표관리_데이터.json)을 불러오면 이름이 같은 학생의 기록을 이어받아요.</p></div>';
  }

  // ---------- 동작 ----------
  function bind(el, ctx) {
    el.onclick = async (e) => {
      const tb = e.target.closest("[data-pt]"); if (tb) { tab = tb.dataset.pt; return render(el, ctx); }
      const mi = e.target.closest("[data-minus]"); if (mi) { e.stopPropagation(); if (selfMinus(mi.dataset.minus)) { C.toast("자발 발표 1번을 취소했어요"); redraw(); } return; }
      const sp = e.target.closest("#pzSelf .pz-s");
      if (sp) { selfPlus(sp.dataset.id); const pop = document.createElement("span"); pop.className = "pop-num"; pop.textContent = "+1"; sp.appendChild(pop); setTimeout(redraw, 350); return; }
      const rs = e.target.closest("#pzRest .pick"); if (rs) { const id = rs.dataset.id, i = P.rest.indexOf(id); if (i >= 0) P.rest.splice(i, 1); else P.rest.push(id); touch(); return redraw(); }
      const md = e.target.closest("[data-mode]"); if (md) { P.settings.mode = md.dataset.mode; touch(); return redraw(); }
      const rd = e.target.closest("[data-rdel]"); if (rd) { if (await C.confirm("이 마감 기록을 지울까요?", "지우기", true)) { P.records = P.records.filter((r) => r.id !== rd.dataset.rdel); touch(); redraw(); } return; }
      const rc = e.target.closest("[data-rcsv]"); if (rc) { const r = P.records.find((x) => x.id === rc.dataset.rcsv); if (r) C.download("발표기록_" + r.label + ".csv", C.csv(csvRows([r]))); return; }
    };
    const on = (id, f) => { const x = C.$("#" + id); if (x) x.onclick = f; };
    on("pzDraw", () => { const b = C.$("#pzBox"); if (b) b.classList.add("spin"); setTimeout(draw, 260); });
    on("pzUndo", undo);
    on("pzClose", closeWin);
    on("pzPay", () => pay(ctx));
    on("pzCsv", () => C.download("발표기록_전체_" + C.today() + ".csv", C.csv(csvRows(P.records))));
    on("pzPtSave", () => { P.settings.pt = Math.max(1, Math.min(100, parseInt(C.$("#pzPt").value, 10) || 1)); touch(); C.toast("발표 1번에 " + P.settings.pt + " " + ctx.pt(), "ok"); redraw(); });
    if (C.$("#pzStart")) C.$("#pzStart").onchange = (e) => { P.settings.start = e.target.value; touch(); };
    on("pzExp", () => C.download("발표관리_" + C.today() + ".json", JSON.stringify(P, null, 1)));
    on("pzImp", () => C.$("#pzFile").click());
    if (C.$("#pzFile")) C.$("#pzFile").onchange = (e) => { const f = e.target.files[0]; if (f) f.text().then(importText).catch(() => C.toast("파일을 읽지 못했어요", "error")); };
    on("pzWipe", async () => {
      if (pendingTotal() && !(await C.confirm("아직 지급하지 않은 발표 포인트가 있어요. 그래도 지울까요?", "지우기", true))) return;
      if (!(await C.confirm("진행 중인 바퀴·발표 기록·마감 기록을 모두 지울까요? (설정과 쉬는 친구는 그대로)", "모두 지우기", true))) return;
      P.cur = fresh(); P.records = []; P.unpaid = {}; undoSnap = null; lastWin = null; touch(); redraw();
    });
  }
  // 스페이스바로 뽑기
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || tab !== "draw" || !EL || !EL.isConnected || location.hash.indexOf("present") < 0) return;
    if (/INPUT|TEXTAREA|SELECT|BUTTON/.test((document.activeElement || {}).tagName || "") || document.querySelector(".modal-ov")) return;
    e.preventDefault(); draw();
  });

  async function closeWin() {
    const pk = P.cur.picks;
    if (!pk.length) return C.toast("아직 발표한 기록이 없어요. 한 명이라도 발표한 뒤에 마감해 주세요.");
    const def = C.today() + " 발표";
    const v = await C.form("🏁 발표 마감하기", "<p>" + dateKo(P.cur.startedAt) + "부터 지금까지 <b>" + pk.length + "번</b> 발표했어요. 마감하면 이 기간의 발표 횟수가 기록으로 남고, 순서는 처음부터 다시 시작돼요.</p>" +
      '<div class="field"><label>기록 이름</label><input class="pinput" name="label" maxlength="30" value="' + esc(def) + '"></div>', "🏁 마감하고 기록 남기기");
    if (!v) return;
    const cm = counts(pk), list = studs().map((s) => Object.assign({ sid: s.id, name: s.num + " " + (s.name || ""), gender: s.gender || "", d: 0, s: 0, rest: P.rest.indexOf(s.id) >= 0 }, cm[s.id] || {}));
    Object.keys(cm).forEach((sid) => { if (!list.some((x) => x.sid === sid)) list.push(Object.assign({ name: nm(sid) }, cm[sid])); });
    P.records.push({ id: "g" + Date.now().toString(36), from: P.cur.startedAt, to: Date.now(), label: (v.label || "").trim() || def, rounds: Math.max(0, P.cur.round - 1), total: pk.length, counts: list });
    P.cur = fresh(); undoSnap = null; lastWin = null;
    touch(); confetti(30); C.toast("📒 '" + ((v.label || "").trim() || def) + "' 기록을 남겼어요", "ok"); redraw();
  }

  async function pay(ctx) {
    const ids = Object.keys(P.unpaid).filter((id) => ctx.stu(id) && unpaidOf(id)).sort((a, b) => ctx.stu(a).num - ctx.stu(b).num);
    if (!ids.length) return C.toast("쌓인 발표 포인트가 없어요");
    const p = P.settings.pt, tot = ids.reduce((a, id) => a + unpaidOf(id) * p, 0);
    const ok = await C.modal('<h3>💰 발표 포인트 지급하기</h3><p class="small">발표 1번에 ' + p + " " + esc(ctx.pt()) + " · 뽑기 발표 + 자발 발표를 모두 합쳐요.</p>" +
      '<div class="scroll" style="max-height:50vh;overflow:auto"><table class="ptable"><thead><tr><th>학생</th><th class="num">🎤 뽑기</th><th class="num">🙋 자발</th><th class="num">합계</th><th class="num">' + esc(ctx.pt()) + "</th></tr></thead><tbody>" +
      ids.map((id) => { const u = P.unpaid[id]; return "<tr><td>" + esc(nm(id)) + '</td><td class="num">' + (u.d || 0) + '</td><td class="num">' + (u.s || 0) + '</td><td class="num">' + unpaidOf(id) + '</td><td class="num plus">+' + unpaidOf(id) * p + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      '<p><b>' + ids.length + "명 · 모두 " + C.num(tot) + " " + esc(ctx.pt()) + '</b></p><div class="row end"><button class="pbtn white md" data-close="no">취소</button><button class="pbtn green md" data-close="ok">💰 모두 지급하기</button></div>', { wide: true });
    if (!ok) return;
    clearTimeout(saveT); saveT = null;
    const btn = C.$("#pzPay");
    C.busy(btn, async () => {
      try {
        P.__at = Date.now();
        const r = await C.T("presentPay", { data: P });
        P = fix(r.data); lset();
        C.toast("💰 " + r.count + "명에게 발표 포인트 " + C.num(r.total) + " " + ctx.pt() + " 지급!", "ok");
        confetti(30);
        if (ctx.refresh) await ctx.refresh();
        redraw();
      } catch (x) { C.err(x); }
    });
  }

  function csvRows(recs) {
    const rows = [["기록", "시작", "마감", "번호", "이름", "성별", "뽑기 발표", "자발 발표", "합계"]];
    recs.forEach((r) => r.counts.forEach((c) => { const s = CTX.stu(c.sid); rows.push([r.label, C.dayStr(r.from), C.dayStr(r.to), s ? s.num : "", s ? s.name : c.name, (s ? s.gender : c.gender) === "M" ? "남" : (s ? s.gender : c.gender) === "F" ? "여" : "", c.d, c.s, c.d + c.s]); }));
    return rows;
  }

  // 자료 불러오기 : 이 프로그램 파일 또는 예전 '발표 관리' 파일(이름으로 학생 찾기)
  async function importText(txt) {
    let x; try { x = JSON.parse(txt); } catch (e) { return C.toast("JSON 파일이 아니에요", "error"); }
    const byName = {}; studs().forEach((s) => { if (s.name) byName[s.name.replace(/\s/g, "")] = s; });
    if (x && x.settings && x.cur && x.records) {
      if (!(await C.confirm("이 파일의 발표 자료로 모두 바꿀까요?", "바꾸기", true))) return;
      P = fix(x); P.__at = Date.now(); touch(); return redraw();
    }
    if (!(x && (x.records || x.current))) return C.toast("발표 관리 데이터 파일이 아니에요", "error");
    const find = (key, name) => byName[String(name || key || "").replace(/\s/g, "")];
    let miss = new Set(), recs = 0, picks = 0;
    (x.records || []).forEach((r) => {
      const list = (r.counts || []).map((c) => { const s = find(c.key, c.name); if (!s) { if (c.count) miss.add(c.name); return null; } return { sid: s.id, name: s.num + " " + s.name, gender: s.gender || "", d: c.count || 0, s: 0 }; }).filter(Boolean);
      P.records.push({ id: r.id || "g" + Math.random().toString(36).slice(2), from: Date.parse(r.from) || Date.now(), to: Date.parse(r.to) || Date.now(), label: r.label || "예전 기록", rounds: r.rounds || 0, total: r.total || list.reduce((a, c) => a + c.d, 0), counts: list });
      recs++;
    });
    const useCur = x.current && (x.current.picks || []).length && (await C.confirm("예전 프로그램에서 마감하지 않은 발표 " + x.current.picks.length + "번도 지금 진행 중인 기록에 넣을까요?\n(포인트는 쌓지 않아요)", "넣기"));
    if (useCur) x.current.picks.forEach((p) => { const s = find(p.key, p.name); if (!s) { miss.add(p.name); return; } P.cur.picks.push({ at: Date.parse(p.at) || Date.now(), sid: s.id, t: "d", round: p.round || 1 }); picks++; });
    if (x.settings) { P.settings.mode = x.settings.mode === "random" ? "random" : "alternate"; P.settings.start = x.settings.startGender === "f" ? "F" : "M"; }
    P.records.sort((a, b) => a.from - b.from);
    touch(); redraw();
    C.alert("📂 예전 발표 기록을 가져왔어요.\n마감 기록 " + recs + "개" + (picks ? " · 진행 중 발표 " + picks + "번" : "") + (miss.size ? "\n\n이름이 같은 학생이 없어 뺀 친구: " + Array.from(miss).slice(0, 20).join(", ") : ""));
  }

  Hub.register({ id: "present", order: 22, icon: "mic", color: "peach", title: "발표 관리",
    teacher: { title: "발표 관리", desc: "발표 뽑기 · 자발 발표 · 발표 포인트", render } });
  window.__present = { get: () => P, reset: () => { P = null; loading = null; } }; // (테스트용)
})();

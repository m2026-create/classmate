/* =====================================================================
   🪑 자리 바꾸기
   선생님 : 자리바꾸기 프로그램 열기(seat.html) · 학생 화면 게시 관리 · 자리 선택권 · 자리 고르기 마감
   학생   : 자리 배치 보기 (학생이 바라보는 방향 기본 / 선생님 방향) · 내 자리 표시 · 선택권으로 자리 고르기
   ===================================================================== */
(function () {
  const esc = C.esc;

  /* ---------- 자리표 그리기 (원래 프로그램과 같은 방향 규칙) ---------- */
  const norm = (grid) => { const c = Math.max(1, ...grid.map((r) => r.length)); return grid.map((r) => r.padEnd(c, ".")); };
  function geometry(grid, kind, teacher) {
    const g = norm(grid), R = g.length, C = g[0].length;
    const colSeats = Array.from({ length: C }, (_, c) => g.filter((row) => row[c] === "S" || row[c] === "X").length);
    const rowSeats = g.map((row) => (row.match(/[SX]/g) || []).length);
    if (kind === "bus") {
      const map = (r, c) => (teacher ? { dr: c, dc: R - 1 - r } : { dr: C - 1 - c, dc: r });
      const rowT = Array.from({ length: C }, (_, dr) => (colSeats[teacher ? dr : C - 1 - dr] < R / 2 ? ".45fr" : "1fr"));
      const colT = Array.from({ length: R }, (_, dc) => (rowSeats[teacher ? R - 1 - dc : dc] ? "1fr" : ".4fr"));
      return { g, R, C, map, rowT, colT };
    }
    const map = (r, c) => (teacher ? { dr: R - 1 - r, dc: C - 1 - c } : { dr: r, dc: c });
    const colT = Array.from({ length: C }, (_, dc) => (colSeats[teacher ? C - 1 - dc : dc] ? "1fr" : ".45fr"));
    const rowT = Array.from({ length: R }, (_, dr) => (rowSeats[teacher ? R - 1 - dr : dr] ? "1fr" : ".35fr"));
    return { g, R, C, map, rowT, colT };
  }
  // 내 자리 설명 : 앞에서 몇째 줄 · 왼쪽에서 몇 번째 (학생이 칠판을 바라볼 때)
  function where(grid, kind, groups, key) {
    const g = norm(grid), [r, c] = key.split("-").map(Number);
    if (kind === "lab" && groups && groups[key] != null) return (groups[key] + 1) + "모둠";
    const rows = []; g.forEach((row, i) => { if (/S|X/.test(row)) rows.push(i); });
    const front = rows.indexOf(r) + 1;
    const left = g[r].slice(0, c + 1).split("").filter((v) => v === "S" || v === "X").length;
    return kind === "bus" ? "앞에서 " + front + "째 줄 · " + (c < g[r].length / 2 ? "왼쪽" : "오른쪽") + "에서 " + (c < g[r].length / 2 ? left : g[r].slice(c).split("").filter((v) => v === "S" || v === "X").length) + "번째"
      : "앞에서 " + front + "째 줄 · 왼쪽에서 " + left + "번째";
  }
  /* opts : { teacher, seats:{key:{num,name,me}|{lock}}, pickable:(key,c)=>bool, colGender, mineKey } */
  function seatMap(L, opts) {
    const teacher = !!opts.teacher, geo = geometry(L.grid, L.kind, teacher), bus = L.kind === "bus";
    const cells = [];
    if (L.kind === "lab" && L.tables) L.tables.forEach((t, i) => {
      const r0 = teacher ? geo.R - (t.y + t.h) : t.y, c0 = teacher ? geo.C - (t.x + t.w) : t.x;
      cells.push('<div class="sm-table" style="grid-row:' + (r0 + 1) + " / span " + t.h + ";grid-column:" + (c0 + 1) + " / span " + t.w + '"><span>' + (i + 1) + "모둠</span></div>");
    });
    for (let r = 0; r < geo.R; r++) for (let c = 0; c < geo.C; c++) {
      const v = geo.g[r][c]; if (v !== "S" && v !== "X") continue;
      const key = r + "-" + c, p = geo.map(r, c), pos = "grid-row:" + (p.dr + 1) + ";grid-column:" + (p.dc + 1);
      if (v === "X") { cells.push('<div class="sm-seat blk" style="' + pos + '" title="빈자리">✕</div>'); continue; }
      const s = (opts.seats || {})[key], cg = (opts.colGender || {})[c] || "";
      const can = !s && opts.pickable && opts.pickable(key, c);
      const cls = ["sm-seat", s ? (s.lock ? "lock" : "full") : "free", s && s.me ? "me" : "", key === opts.mineKey ? "me" : "", can ? "can" : "", cg === "남" ? "cb" : cg === "여" ? "cg" : ""].join(" ");
      cells.push('<div class="' + cls + '" data-key="' + key + '" style="' + pos + '">' +
        (s && s.lock ? "🔒" : s ? '<span class="n">' + s.num + '</span><span class="nm">' + esc(s.name || "") + "</span>" + (s.me ? '<span class="star">⭐ 나</span>' : "") : can ? "＋" : "") + "</div>");
    }
    const front = bus ? '<div class="sm-front bus">' + (teacher ? "버스 앞쪽 ▶" : "◀ 버스 앞쪽 (운전석)") + "</div>" : '<div class="sm-front">칠&nbsp;&nbsp;판</div>';
    const grid = '<div class="sm-grid' + (bus ? " bus" : "") + '" style="grid-template-columns:' + geo.colT.map((x) => "minmax(0," + x + ")").join(" ") + ";grid-template-rows:" + geo.rowT.map((x) => "minmax(40px," + x + ")").join(" ") + '">' + cells.join("") + "</div>";
    return '<div class="smap' + (teacher && !bus ? " teacher" : "") + '">' + (teacher && !bus ? grid + front : front + grid) + "</div>";
  }
  window.SeatMap = { seatMap, where }; // 테스트·다른 화면에서도 쓰게

  /* =================== 선생님 =================== */
  function teacher(el, ctx) {
    const D = ctx.D, seat = D.seat || { tickets: {} }, st = ctx.students(), tk = seat.tickets || {};
    const pk = seat.pick, pub = seat.pub;
    const picked = pk ? Object.keys(pk.picks || {}) : [];
    el.innerHTML =
      '<div class="pcard lemon mb row"><div class="grow"><h2 style="margin:0">🪑 자리바꾸기 프로그램</h2><p class="small" style="margin:6px 0 0">교실 · 버스 · 교과실 자리 정하기, 친구 관계, 짝꿍 지정, 자리 미리 지정, ✕ 빈자리, 줄마다 남/여, 배치 기록 (선생님만 볼 수 있어요)</p></div>' +
      '<a class="pbtn lg" href="seat.html" id="openSeat">자리 바꾸기 열기 ▶</a></div>' +
      '<div class="grid2 mb" style="gap:14px">' +
      '<div class="pcard sky"><h3>📢 학생 화면 게시</h3>' + (pub ? "<p><b>" + esc(pub.title) + '</b><br><span class="small">' + C.fmt(pub.at) + ' 게시</span></p><button class="pbtn sm red" id="unpub">학생 화면에서 내리기</button>'
        : '<p class="small">아직 게시한 자리표가 없어요. 자리바꾸기에서 결과를 만든 뒤 <b>📢 학생 화면에 게시</b>를 눌러요.</p>') + "</div>" +
      '<div class="pcard pink"><h3>🙋 학생 자리 고르기</h3>' + (pk && pk.open ? '<p><span class="tag ok">진행 중</span> ' + esc(pk.title || "") + " · " + picked.length + '명이 골랐어요</p><div class="row">' +
          picked.map((k) => '<span class="tag">' + esc(ctx.sName(pk.picks[k])) + "</span>").join("") + '</div><div class="row mt"><button class="pbtn sm yellow" id="pickClose">마감하기</button></div>'
        : '<p class="small">' + (pk ? "마감됐어요. (" + picked.length + "명 골랐어요) " : "") + "자리바꾸기의 <b>자리 배치 창</b>에서 <b>🙋 학생 자리 고르기</b>를 누르면 선택권이 있는 학생이 자기 화면에서 자리를 골라요.</p>") + "</div></div>" +
      '<div class="sec-title">' + PX.svg("card") + "자리 선택권 🎟</div>" +
      '<div class="pcard paper"><p class="small">선택권이 있는 학생만 자기 자리를 고를 수 있어요. 자리를 하나 고르면 1장을 써요. (마감 전에 취소하면 돌려받아요)</p>' +
      '<div class="row mb"><button class="pbtn sm white" data-tk="all">모두 고르기</button><button class="pbtn sm white" data-tk="none">해제</button>' +
      '<button class="pbtn sm green" data-tk="+1">🎟 고른 학생 +1장</button><button class="pbtn sm white" data-tk="-1">−1장</button><button class="pbtn sm white" data-tk="0">0장으로</button><span class="small" id="tkSel"></span></div>' +
      '<div class="pick-grid" id="tkGrid">' + st.map((s) => '<div class="pick" data-id="' + esc(s.id) + '">' + PX.svg(s.avatar === "girl" ? "girl" : "boy") + '<div class="n">' + s.num + " " + esc(s.name || "") + '</div><div class="p">' + (tk[s.id] ? "🎟 " + tk[s.id] + "장" : "-") + "</div></div>").join("") + "</div></div>";
    const sel = () => C.$$("#tkGrid .pick.on").map((p) => p.dataset.id);
    const upd = () => (C.$("#tkSel").textContent = sel().length ? sel().length + "명 고름" : "");
    C.$("#tkGrid").onclick = (e) => { const p = e.target.closest(".pick"); if (p) { p.classList.toggle("on"); upd(); } };
    el.querySelector(".pcard.paper").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tk]"); if (!b) return;
      const a = b.dataset.tk;
      if (a === "all" || a === "none") { C.$$("#tkGrid .pick").forEach((p) => p.classList.toggle("on", a === "all")); return upd(); }
      if (!sel().length) return C.toast("먼저 학생을 골라 주세요.");
      ctx.act(b, "ticketsSet", a === "0" ? { sids: sel(), n: 0 } : { sids: sel(), delta: +a }, a === "0" ? "선택권을 0장으로 했어요" : a === "+1" ? "🎟 선택권을 1장씩 줬어요" : "1장씩 뺐어요");
    });
    if (C.$("#unpub")) C.$("#unpub").onclick = async (e) => { const b = e.target; if (await C.confirm("학생 화면에서 자리표를 내릴까요?", "내리기", true)) ctx.act(b, "seatUnpublish", {}, "내렸어요"); };
    if (C.$("#pickClose")) C.$("#pickClose").onclick = async (e) => { const b = e.target; if (await C.confirm("학생 자리 고르기를 마감할까요?\n고른 자리는 자리 배치 창에 고정돼 있어요.", "마감")) ctx.act(b, "seatPickClose", {}, "마감했어요"); };
  }

  /* =================== 학생 : 자리 배치 보기 =================== */
  let view = "student"; // 기본 : 학생이 바라보는 방향
  async function student(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let d;
    try { d = await C.S("seatBoard"); } catch (e) { return C.err(e); }
    const teacherV = view === "teacher";
    const toggle = '<div class="row center mb" style="justify-content:center"><span class="seg-px"><button data-v="student" class="' + (teacherV ? "" : "on") + '">🧒 학생이 보는 방향</button><button data-v="teacher" class="' + (teacherV ? "on" : "") + '">🧑‍🏫 선생님이 보는 방향</button></span></div>';
    let html = "";
    // 🙋 자리 고르기
    if (d.pick) {
      const p = d.pick, g = d.gender === "M" ? "남" : d.gender === "F" ? "여" : "";
      const can = !p.mine && d.tickets > 0;
      html += '<div class="pcard pink mb" id="pickBox"><div class="row"><h2 class="grow" style="margin:0">🙋 자리 고르기 시간!</h2><span class="tag">🎟 선택권 ' + d.tickets + "장</span></div>" +
        (p.mine ? '<p>내가 고른 자리: <b>' + esc(where(p.grid, p.kind, p.groups, p.mine)) + '</b> ⭐</p><button class="pbtn sm white" id="unpick">다시 고르기 (선택권 돌려받기)</button>'
          : can ? "<p>앉고 싶은 자리(＋)를 눌러요. 한 자리를 고르면 선택권 1장을 써요." + (Object.keys(p.colGender).length ? " <b>" + (g ? g + "학생 줄" : "내 성별 줄") + "</b>에서만 고를 수 있어요." : "") + "</p>"
          : '<p class="small">자리 선택권이 있는 친구만 자리를 고를 수 있어요. 나머지 자리는 선생님이 정해요.</p>') +
        seatMap(p, { teacher: teacherV, seats: Object.assign({}, p.taken, p.mine ? {} : {}), mineKey: p.mine, colGender: p.colGender,
          pickable: can ? (key, c) => { const w = p.colGender[c]; return !w || !g || w === g; } : null }) + "</div>";
    }
    // 📋 게시된 자리표
    if (d.pub) {
      const P = d.pub, mine = Object.keys(P.seats).find((k) => P.seats[k].me);
      html += '<div class="pcard paper"><div class="row"><h2 class="grow" style="margin:0">' + esc(P.title || "우리 반 자리") + '</h2><span class="small">' + C.fmt(P.at) + "</span></div>" +
        (mine ? '<div class="pcard lemon mt mb center" id="myWhere" style="padding:12px">⭐ 내 자리 : <b>' + esc(where(P.grid, P.kind, P.groups, mine)) + "</b></div>" : '<p class="small">이번 자리표에는 내 자리가 없어요.</p>') +
        seatMap(P, { teacher: teacherV, seats: P.seats }) + "</div>";
    } else if (!d.pick) html += '<div class="empty" id="noSeat">' + PX.svg("house") + "아직 게시된 자리표가 없어요.</div>";
    el.innerHTML = toggle + html;
    el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; student(el, ctx); }));
    if (C.$("#unpick")) C.$("#unpick").onclick = (e) => C.busy(e.target, async () => { try { const r = await C.S("seatUnpick"); C.toast(r.message, "ok"); await ctx.reload(); student(el, ctx); } catch (x) { C.err(x); } });
    const box = C.$("#pickBox");
    if (box) box.onclick = async (e) => {
      const s = e.target.closest(".sm-seat.can"); if (!s) return;
      const key = s.dataset.key;
      if (!(await C.confirm("이 자리로 할까요?\n" + where(d.pick.grid, d.pick.kind, d.pick.groups, key) + "\n(선택권 1장을 써요)", "이 자리로!"))) return;
      try { const r = await C.S("seatPick", { key }); C.toast(r.message, "ok"); } catch (x) { C.toast(x.message, "bad"); }
      await ctx.reload(); student(el, ctx);
    };
  }

  Hub.register({
    id: "seat", order: 29, icon: "house", color: "mint", title: "자리 바꾸기",
    teacher: { title: "자리 바꾸기", desc: "자리 배치 · 학생 화면 게시 · 자리 선택권", badge: (ctx) => (ctx.D.seat && ctx.D.seat.pick && ctx.D.seat.pick.open ? Object.keys(ctx.D.seat.pick.picks || {}).length || "!" : 0), render: teacher },
  });
  Hub.register({
    id: "seatview", order: 29, icon: "house", color: "mint", title: "자리 배치 보기",
    student: { order: 7, live: true, desc: (ctx) => (ctx.me.seat && ctx.me.seat.open ? "🙋 자리 고르기 시간!" : "우리 반 자리와 내 자리"),
      badge: (ctx) => (ctx.me.seat && ctx.me.seat.open && ctx.me.seat.tickets > 0 && !ctx.me.seat.picked ? "!" : 0), render: student },
  });
})();

/* =====================================================================
   🎁 이벤트 : 반 친구들이 포인트를 모아 목표 달성!
   실패(마감까지 못 채움)·취소하면 낸 포인트를 학생마다 돌려줘요.
   ===================================================================== */
(function () {
  // (선생님 화면 파일이 예전 것이어도 버튼이 동작하게)
  const fast = (ctx, a, d, p, m, o) => (ctx.fast ? ctx.fast(a, d, p, m, o) : ctx.act(null, a, d, m));
  const esc = C.esc;
  const ST = { open: ["진행 중", "ok"], success: ["🎉 성공", "ok"], failed: ["실패 · 환불됨", "bad"], canceled: ["취소 · 환불됨", "gray"] };
  const COLORS = ["pink", "mint", "sky", "lemon", "peach", "teal"];
  let tvTimer = null;

  function period(e) {
    return (e.startAt ? C.dayStr(e.startAt) : "") + (e.endAt ? " ~ " + C.dayStr(e.endAt) + " (" + C.dday(e.endAt) + ")" : e.startAt ? " ~" : "기한 없음");
  }

  function teacher(el, ctx) {
    const evs = ctx.D.events.slice().sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || b.createdAt - a.createdAt);
    const pt = esc(ctx.pt());
    el.innerHTML = '<div class="row mb"><button class="pbtn green" id="add">' + PX.svg("gift") + " 새 이벤트 만들기</button><span class=\"small muted\">학생들이 " + pt + "를 모아 목표를 채우는 이벤트예요.</span></div>" +
      '<div class="cards">' + (evs.map((e, i) => '<div class="pcard ev-card ' + COLORS[i % COLORS.length] + '" data-id="' + esc(e.id) + '"><div class="row"><h3 class="grow" style="margin:0">' + esc(e.title) + '</h3><span class="tag ' + ST[e.status][1] + '">' + ST[e.status][0] + "</span></div>" +
        '<div class="meta">' + period(e) + (e.perMax ? " · 1인 최대 " + e.perMax : "") + " · 참여 " + e.people + "명</div>" +
        (e.reward ? '<div class="reward">🎁 ' + esc(e.reward) + "</div>" : "") + (e.desc ? '<div class="small mb">' + esc(e.desc) + "</div>" : "") +
        C.pbar(e.total, e.goal) +
        // 성공한 이벤트 : 선생님이 승인하면 학생 화면 양옆에 게시 (기본 7일)
        (e.status === "success" ? '<div class="row mt">' + (e.postUntil > Date.now()
          ? '<span class="tag ok">📢 학생 화면에 게시 중 (~' + C.fmt(e.postUntil).split(" ")[0] + ')</span><button class="pbtn sm red" data-a="unpost">게시 삭제</button>'
          : '<button class="pbtn sm green" data-a="post">📢 성공 게시 승인</button><span class="small">학생 화면 양옆에 일주일 동안 보여요</span>') + "</div>" : "") +
        '<div class="row mt">' +
        '<button class="pbtn sm" data-a="tv">' + PX.svg("tv") + "현황판</button><button class=\"pbtn sm white\" data-a=\"who\">누가 냈나</button>" +
        (e.status === "open" ? '<button class="pbtn sm white" data-a="edit">고치기</button><button class="pbtn sm yellow" data-a="failed">실패 처리</button><button class="pbtn sm red" data-a="canceled">취소</button>' : "") +
        (e.status !== "open" || !e.total ? '<button class="pbtn sm white" data-a="del">삭제</button>' : "") + "</div></div>").join("") ||
        '<div class="empty" style="grid-column:1/-1">' + PX.svg("gift") + "아직 이벤트가 없어요.</div>") + "</div>";
    C.$("#add").onclick = () => edit(ctx, null);
    el.onclick = async (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const ev = ctx.D.events.find((x) => x.id === b.closest("[data-id]").dataset.id);
      const a = b.dataset.a;
      if (a === "tv") return tv(ctx, ev.id);
      if (a === "who") return who(ctx, ev);
      if (a === "edit") return edit(ctx, ev);
      const find = (D) => D.events.find((x) => x.id === ev.id) || {};
      if (a === "post") return fast(ctx, "eventPost", { id: ev.id, on: true, days: 7 }, (D) => { const x = find(D); x.postedAt = Date.now(); x.postUntil = Date.now() + 7 * 864e5; }, "📢 학생 화면에 일주일 동안 게시해요");
      if (a === "unpost") { if (await C.confirm("성공 이벤트 게시를 내릴까요? 학생 화면에서 바로 사라져요.", "게시 삭제", true)) fast(ctx, "eventPost", { id: ev.id, on: false }, (D) => { find(D).postUntil = Date.now() - 1; }, "게시를 내렸어요"); return; }
      if (a === "del") { if (await C.confirm("'" + esc(ev.title) + "' 이벤트를 목록에서 지울까요?", "삭제", true)) ctx.act(b, "eventDelete", { id: ev.id }, "지웠어요"); return; }
      if (a === "failed" || a === "canceled") {
        const word = a === "failed" ? "실패 처리" : "취소";
        if (await C.confirm("'" + esc(ev.title) + "'을(를) " + word + "할까요?\n지금까지 모인 " + C.num(ev.total) + " " + pt + "를 낸 학생마다 그대로 돌려줘요. (" + ev.people + "명)", word, true))
          ctx.act(b, "eventClose", { id: ev.id, as: a }, (r) => "↩️ " + r.refunds + "건, " + C.num(r.points) + " " + ctx.pt() + " 돌려줬어요");
      }
    };
  }

  async function edit(ctx, ev) {
    ev = ev || { goal: 300, perMax: 0 };
    const v = await C.form(ev.id ? "이벤트 고치기" : "새 이벤트",
      '<div class="field"><label>이름</label><input class="pinput" name="title" maxlength="30" value="' + esc(ev.title || "") + '" placeholder="예) 금요일 영화 시간 모으기"></div>' +
      '<div class="field"><label>성공하면 받는 보상</label><input class="pinput" name="reward" maxlength="60" value="' + esc(ev.reward || "") + '" placeholder="예) 금요일 6교시 영화 보기"></div>' +
      '<div class="field"><label>설명</label><input class="pinput" name="desc" maxlength="120" value="' + esc(ev.desc || "") + '"></div>' +
      '<div class="grid2" style="gap:10px"><div class="field"><label>목표 ' + esc(ctx.pt()) + '</label><input class="pinput" name="goal" type="number" min="1" value="' + ev.goal + '"></div>' +
      '<div class="field"><label>1인 최대 (0 = 제한 없음)</label><input class="pinput" name="perMax" type="number" min="0" value="' + (ev.perMax || 0) + '"></div>' +
      '<div class="field"><label>시작일</label><input class="pinput" name="from" type="date" value="' + (ev.startAt ? C.dayStr(ev.startAt) : C.today()) + '"></div>' +
      '<div class="field"><label>마감일 (지나면 자동 실패·환불)</label><input class="pinput" name="to" type="date" value="' + (ev.endAt ? C.dayStr(ev.endAt) : "") + '"></div></div>', ev.id ? "저장" : "만들기", true);
    if (!v) return;
    ctx.act(null, "eventSave", { event: { id: ev.id, title: v.title, reward: v.reward, desc: v.desc, goal: v.goal, perMax: v.perMax, startAt: C.dayStart(v.from), endAt: C.dayEnd(v.to) } }, ev.id ? "저장했어요" : "🎁 이벤트를 만들었어요!");
  }

  function who(ctx, ev) {
    const per = {};
    ctx.D.contribs.filter((c) => c.eventId === ev.id).forEach((c) => { const p = (per[c.sid] = per[c.sid] || { amt: 0, n: 0, refunded: 0 }); if (c.refunded) p.refunded += c.amount; else { p.amt += c.amount; p.n++; } });
    const rows = ctx.all().map((s) => ({ s, p: per[s.id] })).filter((x) => x.p).sort((a, b) => b.p.amt - a.p.amt);
    C.modal("<h3>" + esc(ev.title) + " · 참여한 친구</h3>" + C.pbar(ev.total, ev.goal) +
      '<div class="scroll mt"><table class="ptable"><thead><tr><th>번호</th><th>이름</th><th class="num">낸 ' + esc(ctx.pt()) + '</th><th class="num">돌려받음</th></tr></thead><tbody>' +
      (rows.map((x) => "<tr><td>" + x.s.num + "</td><td>" + esc(x.s.name || "") + '</td><td class="num"><b>' + C.num(x.p.amt) + '</b></td><td class="num">' + (x.p.refunded ? C.num(x.p.refunded) : "-") + "</td></tr>").join("") || '<tr><td colspan="4" class="muted center">아직 없어요</td></tr>') +
      '</tbody></table></div><div class="row end mt"><button class="pbtn" data-close="ok">닫기</button></div>', { wide: true });
  }

  // 교실 TV용 큰 현황판 (5초마다 새로고침)
  function tv(ctx, id) {
    const ov = document.createElement("div");
    ov.className = "board-tv";
    document.body.appendChild(ov);
    const draw = () => {
      const ev = ctx.D.events.find((x) => x.id === id);
      if (!ev) return close();
      const names = ctx.D.contribs.filter((c) => c.eventId === id && !c.refunded).map((c) => c.sid).filter((v, i, a) => a.indexOf(v) === i);
      ov.innerHTML = '<div class="stage"><div class="title-wrap"><div class="title">' + PX.svg(ev.status === "success" ? "trophy" : "gift").replace("<svg", '<svg style="width:52px;height:52px"') + "<h1>" + esc(ev.title) + '</h1></div></div><div class="board"><div class="board-in">' +
        '<div class="ribbon">' + (ev.reward ? "🎁 " + esc(ev.reward) : "우리 반 함께 모으기") + " · " + esc(period(ev)) + "</div>" +
        '<div class="tv-num">' + C.num(ev.total) + " / " + C.num(ev.goal) + "</div>" + C.pbar(ev.total, ev.goal, true) +
        '<p class="center" style="font-size:30px;margin:16px 0;line-height:1.4">' + (ev.status === "success" ? "🎉 목표 달성! 우리 반 최고!" : ev.status === "open" ? "앞으로 <b>" + C.num(Math.max(0, ev.goal - ev.total)) + "</b> 남았어요! 💪" : "이 이벤트는 끝났어요 (" + ST[ev.status][0] + ")") + "</p>" +
        '<div class="who-list" style="justify-content:center">' + names.map((sid) => { const s = ctx.stu(sid); return '<span class="nametag">💖 ' + esc(s ? s.name || s.num + "번" : "친구") + "</span>"; }).join("") + "</div>" +
        '<div class="bottom-bar"><button class="pbtn navy" id="tvClose">닫기</button></div></div></div></div>';
      ov.querySelector("#tvClose").onclick = close;
    };
    const close = () => { clearInterval(tvTimer); tvTimer = null; ov.remove(); ctx.render(); };
    draw();
    clearInterval(tvTimer);
    tvTimer = setInterval(async () => { if (await ctx.refresh(false)) draw(); }, 5000);
  }

  function student(el, ctx) {
    const pt = esc(ctx.pt()), evs = ctx.me.events;
    el.innerHTML = '<div class="cards">' + (evs.map((e, i) => {
      const open = e.status === "open", started = !e.startAt || e.startAt <= Date.now();
      const left = Math.max(0, e.goal - e.total), canMax = Math.min(left, ctx.me.balance, e.perMax ? Math.max(0, e.perMax - e.mine) : Infinity);
      return '<div class="pcard ev-card ' + COLORS[i % COLORS.length] + '" data-id="' + esc(e.id) + '"><div class="row"><h3 class="grow" style="margin:0">' + esc(e.title) + '</h3><span class="tag ' + ST[e.status][1] + '">' + ST[e.status][0] + "</span></div>" +
        '<div class="meta">' + esc(period(e)) + " · 참여 " + e.people + "명" + (e.perMax ? " · 1인 최대 " + e.perMax : "") + "</div>" +
        (e.reward ? '<div class="reward">🎁 ' + esc(e.reward) + "</div>" : "") + (e.desc ? '<div class="small mb">' + esc(e.desc) + "</div>" : "") + C.pbar(e.total, e.goal) +
        '<div class="mt">내가 낸 ' + pt + ": <b>" + C.num(e.mine) + "</b>" + (!open && e.status !== "success" && e.mine === 0 ? "" : "") + "</div>" +
        (open && started && canMax > 0 ? '<div class="row mt"><input class="pinput sm" type="number" min="1" max="' + canMax + '" value="' + Math.min(5, canMax) + '" style="width:90px" data-amt><span class="small">/ 최대 ' + canMax + '</span><button class="pbtn sm pink" data-give>💖 보내기</button></div>' : "") +
        (open && !started ? '<div class="small mt">아직 시작 전이에요.</div>' : "") +
        (open && started && canMax <= 0 ? '<div class="small mt">' + (ctx.me.balance <= 0 ? "보낼 " + pt + "가 없어요." : "더 보낼 수 없어요.") + "</div>" : "") +
        (e.status === "failed" || e.status === "canceled" ? '<div class="small mt">↩️ 낸 ' + pt + "는 모두 돌려받았어요.</div>" : "") + "</div>";
    }).join("") || '<div class="empty" style="grid-column:1/-1">' + PX.svg("gift") + "지금 진행 중인 이벤트가 없어요.</div>") + "</div>";
    el.onclick = async (e) => {
      const b = e.target.closest("[data-give]");
      if (!b) return;
      const card = b.closest("[data-id]"), ev = evs.find((x) => x.id === card.dataset.id), amt = Number(card.querySelector("[data-amt]").value);
      if (!(amt >= 1)) return C.toast("1 이상 적어 주세요", "error");
      if (!(await C.confirm("'" + esc(ev.title) + "'에 " + amt + " " + pt + "를 보낼까요?\n(실패하거나 취소되면 돌려받아요)", "보내기"))) return;
      ctx.act(b, "contribute", { eventId: ev.id, amount: amt }, (r) => C.toast(r.message, "ok"));
    };
  }

  Hub.register({
    id: "events", order: 30, icon: "gift", color: "pink", title: "이벤트",
    teacher: { title: "이벤트", desc: "목표 포인트 · 현황판 · 실패/취소 시 환불", render: teacher, badge: (ctx) => ctx.D.events.filter((e) => e.status === "open").length },
    student: { title: "이벤트", desc: "친구들과 포인트 모으기", order: 10, render: student, badge: (ctx) => ctx.me.events.filter((e) => e.status === "open").length },
  });
})();

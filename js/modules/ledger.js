/* =====================================================================
   📜 포인트 기록 (선생님: 반 전체 / 학생: 내 기록)
   ===================================================================== */
(function () {
  const esc = C.esc;
  const KIND = { give: "선생님 지급", take: "선생님 회수", undo: "되돌리기", event: "이벤트 참여", present: "발표", shop: "장터", refund: "환불", music: "음악 편지", role: "역할", carry: "이월" };
  let f = { sid: "", kind: "", from: "", to: "", view: "list" };

  function teacher(el, ctx) {
    const pt = esc(ctx.pt());
    const rows = ctx.D.ledger.filter((l) => (!f.sid || l.sid === f.sid) && (!f.kind || l.kind === f.kind) && (!f.from || C.dayStr(l.at) >= f.from) && (!f.to || C.dayStr(l.at) <= f.to))
      .sort((a, b) => b.at - a.at);
    const sum = {};
    rows.forEach((l) => { const s = (sum[l.sid] = sum[l.sid] || { got: 0, used: 0, n: 0 }); s.n++; if (l.amount >= 0) s.got += l.amount; else s.used -= l.amount; });
    el.innerHTML =
      '<div class="pcard paper no-print"><div class="row">' +
      '<select class="pinput sm" id="fs"><option value="">모든 학생</option>' + ctx.all().map((s) => '<option value="' + esc(s.id) + '"' + (f.sid === s.id ? " selected" : "") + ">" + s.num + " " + esc(s.name || "") + "</option>").join("") + "</select>" +
      '<select class="pinput sm" id="fk"><option value="">모든 종류</option>' + Object.keys(KIND).map((k) => '<option value="' + k + '"' + (f.kind === k ? " selected" : "") + ">" + KIND[k] + "</option>").join("") + "</select>" +
      '<input class="pinput sm" type="date" id="ff" value="' + f.from + '"> ~ <input class="pinput sm" type="date" id="ft" value="' + f.to + '">' +
      '<button class="chip ' + (f.view === "list" ? "on" : "") + '" data-v="list">기록 보기</button><button class="chip ' + (f.view === "sum" ? "on" : "") + '" data-v="sum">학생별 합계</button>' +
      '<button class="pbtn sm" id="csv">⬇️ CSV(엑셀) 내려받기</button></div><div class="small muted mt">' + rows.length + "개 기록</div></div>" +
      '<div class="scroll mt">' + (f.view === "sum"
        ? '<table class="ptable"><thead><tr><th>번호</th><th>이름</th><th class="num">받은 ' + pt + '</th><th class="num">쓴·뺀 ' + pt + '</th><th class="num">지금 잔액</th><th class="num">기록 수</th></tr></thead><tbody>' +
          ctx.all().map((s) => { const x = sum[s.id] || { got: 0, used: 0, n: 0 }; return '<tr data-who="' + esc(s.id) + '" style="cursor:pointer"><td>' + s.num + "</td><td>" + esc(s.name || "") + ' <span class="small muted">기록 보기 →</span></td><td class="num plus">' + C.num(x.got) + '</td><td class="num minus">' + C.num(x.used) + '</td><td class="num"><b>' + C.num(ctx.bal(s.id)) + '</b></td><td class="num">' + x.n + "</td></tr>"; }).join("") + "</tbody></table>"
        : '<table class="ptable"><thead><tr><th>시간</th><th>학생</th><th>종류</th><th>내용</th><th class="num">' + pt + "</th><th></th></tr></thead><tbody>" +
          (rows.slice(0, 500).map((l) => "<tr" + (l.undone ? ' class="off"' : "") + '><td class="small">' + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + '</td><td><span class="tag">' + (KIND[l.kind] || l.kind) + "</span></td><td>" + esc(l.reason) +
            '</td><td class="num ' + (l.amount >= 0 ? "plus" : "minus") + '">' + (l.amount > 0 ? "+" : "") + l.amount + "</td><td>" +
            ((l.kind === "give" || l.kind === "take") && !l.undone ? '<button class="pbtn sm white" data-undo="' + esc(l.id) + '">되돌리기</button>' : l.undone ? '<span class="tag gray">되돌림</span>' : "") + "</td></tr>").join("") ||
            '<tr><td colspan="6" class="muted center">기록이 없어요</td></tr>') + "</tbody></table>" + (rows.length > 500 ? '<p class="small muted">최근 500개만 보여요. CSV에는 모두 들어가요.</p>' : "")) + "</div>";
    const upd = () => { f = Object.assign(f, { sid: C.$("#fs").value, kind: C.$("#fk").value, from: C.$("#ff").value, to: C.$("#ft").value }); teacher(el, ctx); };
    ["#fs", "#fk", "#ff", "#ft"].forEach((q) => (C.$(q).onchange = upd));
    C.$("#csv").onclick = () => {
      const data = [["시간", "번호", "이름", "종류", "내용", ctx.pt()]].concat(rows.map((l) => { const s = ctx.stu(l.sid); return [C.dayStr(l.at) + " " + C.fmt(l.at).split(" ")[1], s ? s.num : "", s ? s.name : "(삭제됨)", KIND[l.kind] || l.kind, l.reason + (l.undone ? " (되돌림)" : ""), l.amount]; }));
      C.download("포인트기록_" + C.today() + ".csv", C.csv(data));
    };
    el.onclick = async (e) => {
      const v = e.target.closest("[data-v]"); if (v) { f.view = v.dataset.v; teacher(el, ctx); return; }
      const w = e.target.closest("[data-who]"); if (w) { f.sid = w.dataset.who; f.view = "list"; teacher(el, ctx); return; } // 학생 한 명의 지급·회수 내역
      const u = e.target.closest("[data-undo]");
      if (u && (await C.confirm("이 기록을 되돌릴까요?", "되돌리기"))) ctx.act(u, "ledgerUndo", { id: u.dataset.undo }, "되돌렸어요");
    };
  }

  async function student(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let list;
    try { list = await C.S("myLedger"); } catch (e) { return C.err(e); }
    const pt = esc(ctx.pt());
    const got = list.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0), used = -list.filter((l) => l.amount < 0).reduce((s, l) => s + l.amount, 0);
    el.innerHTML = '<div class="cards mb" style="grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr))">' +
      '<div class="pcard lemon center"><div class="small">지금 내 ' + pt + '</div><div class="big-stat">' + C.num(ctx.me.balance) + "</div></div>" +
      '<div class="pcard mint center"><div class="small">지금까지 받은 ' + pt + '</div><div class="big-stat">' + C.num(got) + "</div></div>" +
      '<div class="pcard pink center"><div class="small">쓴 ' + pt + '</div><div class="big-stat">' + C.num(used) + "</div></div></div>" +
      '<div class="scroll"><table class="ptable"><thead><tr><th>날짜</th><th>내용</th><th class="num">' + pt + "</th></tr></thead><tbody>" +
      (list.map((l) => '<tr><td class="small">' + C.fmt(l.at) + "</td><td>" + esc(l.reason) + (l.undone ? ' <span class="tag gray">되돌림</span>' : "") + '</td><td class="num ' + (l.amount >= 0 ? "plus" : "minus") + '">' + (l.amount > 0 ? "+" : "") + l.amount + "</td></tr>").join("") ||
        '<tr><td colspan="3"><div class="empty">' + PX.svg("coin") + "아직 기록이 없어요</div></td></tr>") + "</tbody></table></div>";
  }

  Hub.register({
    id: "ledger", order: 50, icon: "clip", color: "peach", title: "포인트 기록",
    teacher: { title: "포인트 기록", desc: "누가 언제 얼마나 · 학생별 합계 · 내려받기", render: teacher },
    student: { title: "내 포인트 기록", desc: "받고 쓴 기록", order: 30, live: true, render: student },
  });
})();

/* =====================================================================
   💰 포인트 지급 · 회수 (선생님)
   ===================================================================== */
(function () {
  // (선생님 화면 파일이 예전 것이어도 버튼이 동작하게)
  const fast = (ctx, a, d, p, m, o) => (ctx.fast ? ctx.fast(a, d, p, m, o) : ctx.act(null, a, d, m));
  const esc = C.esc;
  const sel = new Set();
  const REASONS = ["발표", "숙제", "도움 주기", "봉사", "칭찬", "규칙 지키기", "약속 안 지킴"];

  function teacher(el, ctx) {
    const st = ctx.students(), pt = esc(ctx.pt());
    const recent = ctx.D.ledger.filter((l) => l.kind === "give" || l.kind === "take").sort((a, b) => b.at - a.at).slice(0, 15);
    el.innerHTML =
      '<div class="pcard paper"><div class="row"><b class="grow">친구들을 눌러서 골라요</b><button class="pbtn sm white" id="all">모두</button><button class="pbtn sm white" id="none">해제</button><span class="small" id="cnt"></span></div>' +
      '<div class="pick-grid mt" id="grid">' + (st.map((s) => '<div class="pick ' + (sel.has(s.id) ? "on" : "") + '" data-id="' + esc(s.id) + '">' + PX.svg(s.avatar === "girl" ? "girl" : "boy") +
        '<div class="n">' + s.num + " " + esc(s.name || "") + '</div><div class="p">' + PX.svg("coin").replace("<svg", '<svg style="width:14px;height:14px;display:inline;margin:0;vertical-align:-2px"') + " " + C.num(ctx.bal(s.id)) + "</div></div>").join("") ||
        '<div class="empty" style="grid-column:1/-1">먼저 학생 계정을 만들어 주세요.</div>') + "</div></div>" +
      '<div class="pcard lemon mt"><div class="row"><b>' + pt + '</b><input class="pinput sm" id="amt" type="number" min="1" max="10000" value="1" style="width:90px">' +
      [1, 2, 3, 5, 10].map((n) => '<button class="chip" data-q="' + n + '">' + n + "</button>").join("") + "</div>" +
      '<div class="row mt"><b>이유</b><input class="pinput sm grow" id="why" maxlength="40" value="발표" style="min-width:160px">' + REASONS.map((r) => '<button class="chip" data-r="' + esc(r) + '">' + esc(r) + "</button>").join("") + "</div>" +
      '<div class="row mt"><button class="pbtn green lg grow" id="give">' + PX.svg("coin") + " 지급하기</button><button class=\"pbtn red lg grow\" id=\"take\">회수하기</button></div>" +
      '<div class="row mt"><button class="pbtn white grow" id="takeAll">🧺 가진 ' + pt + ' 모두 회수</button><span class="small">고른 친구만 (아무도 안 고르면 반 전체)</span></div></div>' +
      '<div class="sec-title">' + PX.svg("clip") + "방금 주고받은 기록 <a class=\"small\" href=\"#ledger\" style=\"margin-left:auto\">전체 기록 보기 →</a></div>" +
      '<div class="scroll"><table class="ptable"><thead><tr><th>시간</th><th>학생</th><th>이유</th><th class="num">' + pt + "</th><th></th></tr></thead><tbody>" +
      (recent.map((l) => "<tr" + (l.undone ? ' class="off"' : "") + '><td class="small">' + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + "</td><td>" + esc(l.reason) + '</td><td class="num ' + (l.amount > 0 ? "plus" : "minus") + '">' + (l.amount > 0 ? "+" : "") + l.amount + "</td><td>" +
        (l.undone ? '<span class="tag gray">되돌림</span>' : '<button class="pbtn sm white" data-undo="' + esc(l.id) + '">되돌리기</button>') + "</td></tr>").join("") || '<tr><td colspan="5" class="muted center">아직 기록이 없어요</td></tr>') + "</tbody></table></div>";
    const cnt = () => (C.$("#cnt").textContent = sel.size ? sel.size + "명 골랐어요" : "");
    cnt();
    C.$("#all").onclick = () => { st.forEach((s) => sel.add(s.id)); C.$$(".pick", el).forEach((p) => p.classList.add("on")); cnt(); };
    C.$("#none").onclick = () => { sel.clear(); C.$$(".pick", el).forEach((p) => p.classList.remove("on")); cnt(); };
    // ⚡ 화면에 먼저 보여 주고, 서버 저장은 뒤에서 (저장이 실패하면 알려 주고 원래대로 돌려요)
    const run = (btn, action) => {
      if (!sel.size) return C.toast("먼저 친구를 골라 주세요");
      const amount = Math.floor(Number(C.$("#amt").value)), ids = Array.from(sel), take = action === "pointsTake";
      if (!(amount >= 1)) return C.toast("1 이상으로 적어 주세요");
      let n = 0;
      ids.forEach((id) => {
        if (take && ctx.bal(id) < amount) return;
        n++;
        ctx.D.balances[id] = ctx.bal(id) + (take ? -amount : amount);
        const card = C.$('.pick[data-id="' + id + '"]');
        if (!card) return;
        const pp = card.querySelector(".p"); if (pp) pp.lastChild.textContent = " " + C.num(ctx.bal(id));
        const pop = document.createElement("span"); pop.className = "pop-num" + (take ? " minus" : ""); pop.textContent = (take ? "-" : "+") + amount; card.appendChild(pop);
      });
      C.toast((take ? "↩️ " + n + "명에게서 " + amount + " 회수" : "🪙 " + n + "명에게 " + amount + " 지급!") + " (저장 중…)", "ok");
      ctx.send(action, { ids, amount, reason: C.$("#why").value }).then((r) => {
        if (r && r.short && r.short.length) C.toast("포인트가 모자라서 못 뺀 친구: " + r.short.join(", "), "error");
      }).catch(() => {});
    };
    C.$("#give").onclick = (e) => run(e.currentTarget, "pointsGive");
    C.$("#take").onclick = async (e) => { const b = e.currentTarget; if (await C.confirm("고른 " + sel.size + "명에게서 " + C.$("#amt").value + " " + pt + "를 회수할까요?", "회수", true)) run(b, "pointsTake"); };
    // 🧺 가진 포인트 모두 회수 : 고른 친구 또는 반 전체
    C.$("#takeAll").onclick = async () => {
      const all = !sel.size, ids = all ? st.map((s) => s.id) : Array.from(sel);
      const have = ids.filter((id) => ctx.bal(id) > 0), total = have.reduce((a, id) => a + ctx.bal(id), 0);
      if (!have.length) return C.toast(all ? "가진 " + ctx.pt() + "가 있는 친구가 없어요" : "고른 친구들은 가진 " + ctx.pt() + "가 없어요");
      const who = all ? "반 전체 " + have.length + "명" : "고른 친구 " + have.length + "명";
      if (!(await C.confirm(who + "이 가진 " + ctx.pt() + "를 모두 회수할까요?\n(모두 " + C.num(total) + " " + ctx.pt() + " · 0이 돼요 · 기록에 남아 되돌릴 수 있어요)", "모두 회수", true))) return;
      const reason = "가진 " + ctx.pt() + " 모두 회수";
      fast(ctx, "pointsTakeAll", all ? { all: true, reason } : { ids: have, reason },
        (D) => have.forEach((id) => (D.balances[id] = 0)), "🧺 " + have.length + "명에게서 " + C.num(total) + " " + ctx.pt() + " 모두 회수! (저장 중…)");
    };
    el.onclick = async (e) => {
      const p = e.target.closest(".pick[data-id]");
      if (p) { const id = p.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); p.classList.toggle("on"); cnt(); return; }
      const q = e.target.closest("[data-q]"); if (q) { C.$("#amt").value = q.dataset.q; return; }
      const r = e.target.closest("[data-r]"); if (r) { C.$("#why").value = r.dataset.r; return; }
      const u = e.target.closest("[data-undo]");
      if (u && (await C.confirm("이 기록을 되돌릴까요? (반대로 주고받은 기록이 하나 더 남아요)", "되돌리기"))) {
        try { await ctx.act(u, "ledgerUndo", { id: u.dataset.undo }, "되돌렸어요"); } catch (x) { C.err(x); }
      }
    };
  }

  Hub.register({ id: "points", order: 20, icon: "coin", color: "lemon", title: "포인트", teacher: { title: "포인트 지급·회수", desc: "친구를 골라 포인트를 주거나 회수해요", render: teacher } });
})();

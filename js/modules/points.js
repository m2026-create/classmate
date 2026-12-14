/* =====================================================================
   💰 포인트 지급 · 회수 (선생님)
   ===================================================================== */
(function () {
  // (선생님 화면 파일이 예전 것이어도 버튼이 동작하게)
  const fast = (ctx, a, d, p, m, o) => (ctx.fast ? ctx.fast(a, d, p, m, o) : ctx.act(null, a, d, m));
  const esc = C.esc;
  const sel = new Set();
  const REASONS_DEF = ["발표", "숙제", "도움 주기", "봉사", "칭찬", "규칙 지키기", "약속 안 지킴"];
  const reasons = (ctx) => { const r = ctx.D && ctx.D.settings && ctx.D.settings.ptReasons; return Array.isArray(r) ? r : REASONS_DEF; };
  // ✏️ 자주 쓰는 문구 바꾸기 : 한 줄에 하나씩
  async function editReasons(ctx) {
    const cur = reasons(ctx);
    const v = await C.form("✏️ 자주 쓰는 문구", '<p class="small">한 줄에 하나씩 적어요 (최대 20개 · 한 문구 20자까지). 지급·회수할 때 눌러서 바로 넣을 수 있어요.</p>' +
      '<textarea class="pinput" name="t" rows="9" style="width:100%">' + esc(cur.join("\n")) + "</textarea>", "저장");
    if (!v) return;
    const list = v.t.split("\n").map((x) => x.trim().slice(0, 20)).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 20);
    if (!list.length) return C.toast("문구를 하나 이상 적어 주세요", "error");
    fast(ctx, "settingsSave", { ptReasons: list }, (D) => { D.settings.ptReasons = list; }, "✏️ 자주 쓰는 문구를 저장했어요");
  }

  function teacher(el, ctx) {
    const st = ctx.students(), pt = esc(ctx.pt()), REASONS = reasons(ctx);
    const recent = ctx.D.ledger.filter((l) => l.kind === "give" || l.kind === "take").sort((a, b) => b.at - a.at).slice(0, 15);
    el.innerHTML =
      '<div class="pcard paper"><div class="row"><b class="grow">친구들을 눌러서 골라요</b><button class="pbtn sm white" id="all">모두</button><button class="pbtn sm white" id="none">해제</button><span class="small" id="cnt"></span></div>' +
      '<div class="pick-grid mt" id="grid">' + (st.map((s) => '<div class="pick ' + (sel.has(s.id) ? "on" : "") + '" data-id="' + esc(s.id) + '">' + PX.svg(s.avatar === "girl" ? "girl" : "boy") +
        '<div class="n">' + s.num + " " + esc(s.name || "") + '</div><div class="p">' + PX.svg("coin").replace("<svg", '<svg style="width:14px;height:14px;display:inline;margin:0;vertical-align:-2px"') + " " + C.num(ctx.bal(s.id)) + "</div></div>").join("") ||
        '<div class="empty" style="grid-column:1/-1">먼저 학생 계정을 만들어 주세요.</div>') + "</div></div>" +
      '<div class="pcard lemon mt"><div class="row"><b>' + pt + '</b><input class="pinput sm" id="amt" type="number" min="1" max="10000" value="1" style="width:90px">' +
      [1, 2, 3, 5, 10].map((n) => '<button class="chip" data-q="' + n + '">' + n + "</button>").join("") + "</div>" +
      '<div class="row mt"><b>이유</b><input class="pinput sm grow" id="why" maxlength="40" value="발표" style="min-width:160px">' + REASONS.map((r) => '<button class="chip" data-r="' + esc(r) + '">' + esc(r) + "</button>").join("") + '<button class="pbtn sm white" id="editR" title="자주 쓰는 문구 바꾸기">✏️ 문구 편집</button></div>' +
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
      // 지급한 친구는 선택을 풀어 줘요 (다음 친구를 바로 고를 수 있게 · 회수는 그대로 둬요)
      if (!take) { sel.clear(); C.$$(".pick.on", el).forEach((p) => p.classList.remove("on")); cnt(); }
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
      if (e.target.closest("#editR")) return editReasons(ctx);
      const u = e.target.closest("[data-undo]");
      if (u && (await C.confirm("이 기록을 되돌릴까요? (반대로 주고받은 기록이 하나 더 남아요)", "되돌리기"))) {
        try { await ctx.act(u, "ledgerUndo", { id: u.dataset.undo }, "되돌렸어요"); } catch (x) { C.err(x); }
      }
    };
  }

  /* ===================================================================
     🙋 포인트 신청 : 학생이 신청 → 선생님이 고른 것만 / 모두 승인 · 거절
     기록은 일주일 동안 보이고, 승인한 것은 [되돌리기]로 회수할 수 있어요
     =================================================================== */
  const RQ = { pending: ["⏳ 기다리는 중", "warn"], ok: ["✅ 승인", "ok"], no: ["🙅 거절", "gray"], undone: ["↩️ 되돌림", "gray"] };
  const rsel = new Set();
  let rqTab = "pending";
  function reqTeacher(el, ctx) {
    const D = ctx.D, st = D.settings, pt = esc(ctx.pt()), all = (D.ptReqs || []).slice();
    const pend = all.filter((r) => r.status === "pending"), done = all.filter((r) => r.status !== "pending").sort((a, b) => (b.doneAt || b.at) - (a.doneAt || a.at));
    [...rsel].forEach((id) => { if (!pend.some((r) => r.id === id)) rsel.delete(id); });
    const undoneL = (r) => { const l = (D.ledger || []).find((x) => x.id === r.ledgerId); return l && l.undone; };
    const what = (r) => (r.kind === "present" ? "🎤 " : "📝 ") + esc(r.reason);
    el.innerHTML =
      '<div class="pcard lemon"><div class="row"><b class="grow">⚙️ 신청 받기</b><label class="check" style="margin:0"><input type="checkbox" id="rqOn" ' + (st.reqOn !== false ? "checked" : "") + "> 학생 신청 받기</label></div>" +
      '<div class="row mt"><span>🎤 발표 1번당</span><input class="pinput sm" id="rqPP" type="number" min="1" max="100" value="' + (st.reqPresentPt || 1) + '" style="width:72px"><span>' + pt + '</span><span style="margin-left:12px">📝 다른 사유 최대</span>' +
      '<input class="pinput sm" id="rqMax" type="number" min="1" max="1000" value="' + (st.reqMax || 10) + '" style="width:80px"><span>' + pt + '</span><button class="pbtn sm" id="rqSave">저장</button></div></div>' +
      '<div class="row mt">' + [["pending", "⏳ 신청 목록 " + pend.length], ["done", "📜 일주일 기록 " + done.length]].map((t) => '<button class="chip ' + (rqTab === t[0] ? "on" : "") + '" data-rt="' + t[0] + '">' + t[1] + "</button>").join("") + "</div>" +
      (rqTab === "pending"
        ? (pend.length
          ? '<div class="pcard sky mt row"><label class="check" style="margin:0"><input type="checkbox" id="rqAll" ' + (rsel.size && rsel.size === pend.length ? "checked" : "") + '> 모두 고르기</label><b class="grow" id="rqN"></b>' +
            '<button class="pbtn sm green" data-dec="sel">✅ 고른 것 승인</button><button class="pbtn sm white" data-dec="selno">🙅 고른 것 거절</button><button class="pbtn sm yellow" data-dec="all">✅ 모두 승인</button></div>' +
            '<div class="scroll mt"><table class="ptable"><thead><tr><th></th><th>시간</th><th>학생</th><th>신청 내용</th><th class="num">' + pt + "</th><th></th></tr></thead><tbody>" +
            pend.sort((a, b) => a.at - b.at).map((r) => '<tr data-id="' + esc(r.id) + '"><td><input type="checkbox" class="rqp" ' + (rsel.has(r.id) ? "checked" : "") + '></td><td class="small">' + C.fmt(r.at) + "</td><td><b>" + esc(ctx.sName(r.sid)) + "</b></td><td>" + what(r) +
              '</td><td class="num plus">+' + r.amount + '</td><td><button class="pbtn sm green" data-one="ok">승인</button><button class="pbtn sm white" data-one="no">거절</button></td></tr>').join("") + "</tbody></table></div>"
          : '<div class="empty mt">' + PX.svg("letter") + "기다리는 신청이 없어요.</div>")
        : (done.length
          ? '<p class="small mt">승인·거절한 신청이 일주일 동안 남아요. 승인한 것을 [되돌리기] 하면 준 ' + pt + "를 회수해요.</p>" +
            '<div class="scroll"><table class="ptable"><thead><tr><th>확인한 때</th><th>학생</th><th>신청 내용</th><th class="num">' + pt + "</th><th>결과</th><th></th></tr></thead><tbody>" +
            done.map((r) => { const s = r.status === "ok" && undoneL(r) ? "undone" : r.status;
              return '<tr data-id="' + esc(r.id) + '"' + (s === "undone" || s === "no" ? ' class="off"' : "") + '><td class="small">' + C.fmt(r.doneAt || r.at) + "</td><td>" + esc(ctx.sName(r.sid)) + "</td><td>" + what(r) + '</td><td class="num">' + (s === "ok" ? "+" : "") + r.amount +
                '</td><td><span class="tag ' + RQ[s][1] + '">' + RQ[s][0] + "</span></td><td>" + (s === "ok" ? '<button class="pbtn sm white" data-undo-rq>↩️ 되돌리기</button>' : s === "no" ? '<button class="pbtn sm white" data-undo-rq>다시 대기로</button>' : "") + "</td></tr>"; }).join("") + "</tbody></table></div>"
          : '<div class="empty mt">일주일 안에 확인한 신청이 없어요.</div>'));
    const upd = () => { const n = C.$("#rqN"); if (n) n.textContent = rsel.size ? rsel.size + "개 골랐어요" : "신청을 골라요"; };
    upd();
    C.$("#rqSave").onclick = () => fast(ctx, "settingsSave", { reqOn: C.$("#rqOn").checked, reqPresentPt: C.$("#rqPP").value, reqMax: C.$("#rqMax").value },
      (D) => { D.settings.reqOn = C.$("#rqOn").checked; D.settings.reqPresentPt = Math.max(1, +C.$("#rqPP").value || 1); D.settings.reqMax = Math.max(1, +C.$("#rqMax").value || 10); }, "저장했어요");
    const decide = (ids, ok, all) => {
      const list = all ? pend : pend.filter((r) => ids.indexOf(r.id) >= 0);
      if (!list.length) return C.toast("먼저 신청을 골라 주세요");
      const now = Date.now(), tot = list.reduce((a, r) => a + r.amount, 0);
      fast(ctx, "ptReqDecide", all ? { all: true, ok: true } : { ids: list.map((r) => r.id), ok },
        (D) => list.forEach((r) => { const x = D.ptReqs.find((y) => y.id === r.id); if (x) { x.status = ok ? "ok" : "no"; x.doneAt = now; } if (ok) D.balances[r.sid] = (D.balances[r.sid] || 0) + r.amount; }),
        ok ? "✅ " + list.length + "개 승인! 모두 " + C.num(tot) + " " + ctx.pt() + " 지급 (저장 중…)" : "🙅 " + list.length + "개 거절했어요");
      list.forEach((r) => rsel.delete(r.id));
    };
    el.onclick = async (e) => {
      const t = e.target;
      const tb = t.closest("[data-rt]"); if (tb) { rqTab = tb.dataset.rt; return reqTeacher(el, ctx); }
      if (t.id === "rqAll") { pend.forEach((r) => (t.checked ? rsel.add(r.id) : rsel.delete(r.id))); C.$$(".rqp", el).forEach((c) => (c.checked = t.checked)); return upd(); }
      if (t.classList.contains("rqp")) { const id = t.closest("[data-id]").dataset.id; t.checked ? rsel.add(id) : rsel.delete(id); const a = C.$("#rqAll"); if (a) a.checked = rsel.size === pend.length; return upd(); }
      const row = t.closest("tr[data-id]");
      if (row && !t.closest("button") && rqTab === "pending") { const c = row.querySelector(".rqp"); c.checked = !c.checked; const id = row.dataset.id; c.checked ? rsel.add(id) : rsel.delete(id); return upd(); }
      const d = t.closest("[data-dec]");
      if (d) {
        const k = d.dataset.dec;
        if (k === "all") { if (await C.confirm("기다리는 신청 " + pend.length + "개를 모두 승인할까요?<br>(모두 " + C.num(pend.reduce((a, r) => a + r.amount, 0)) + " " + pt + ")", "모두 승인")) decide([], true, true); return; }
        if (!rsel.size) return C.toast("먼저 신청을 골라 주세요");
        if (k === "selno" && !(await C.confirm("고른 신청 " + rsel.size + "개를 거절할까요?", "거절", true))) return;
        return decide([...rsel], k === "sel");
      }
      const one = t.closest("[data-one]"); if (one) return decide([row.dataset.id], one.dataset.one === "ok");
      if (t.closest("[data-undo-rq]")) {
        const r = all.find((x) => x.id === row.dataset.id); if (!r) return;
        if (r.status === "no") return fast(ctx, "ptReqUndo", { id: r.id }, (D) => { const x = D.ptReqs.find((y) => y.id === r.id); if (x) { x.status = "pending"; x.doneAt = 0; } }, "다시 신청 목록으로 돌렸어요");
        const b = ctx.bal(r.sid);
        if (!(await C.confirm("'" + esc(ctx.sName(r.sid)) + " · " + esc(r.reason) + "' 승인을 되돌릴까요?<br>준 " + r.amount + " " + pt + "를 회수해요." + (b < r.amount ? "<br><b>⚠️ 지금 " + b + " " + pt + "뿐이라 마이너스가 돼요.</b>" : ""), "되돌리기", true))) return;
        fast(ctx, "ptReqUndo", { id: r.id }, (D) => { const x = D.ptReqs.find((y) => y.id === r.id); if (x) { x.status = "undone"; x.doneAt = Date.now(); } D.balances[r.sid] = (D.balances[r.sid] || 0) - r.amount; }, "↩️ 되돌렸어요 · " + r.amount + " " + ctx.pt() + " 회수");
      }
    };
  }

  let rqKind = "present";
  function reqStudent(el, ctx) {
    const me = ctx.me, st = me.settings || {}, pt = esc(ctx.pt()), list = me.ptReqs || [], on = st.reqOn !== false, pp = st.reqPresentPt || 1, mx = st.reqMax || 10;
    const pend = list.filter((r) => r.status === "pending").length;
    el.innerHTML = (on
      ? '<div class="pcard lemon"><div class="row">' + [["present", "🎤 발표 포인트"], ["etc", "📝 다른 사유"]].map((k) => '<button class="pbtn ' + (rqKind === k[0] ? "" : "white") + '" data-k="' + k[0] + '">' + k[1] + "</button>").join("") + "</div>" +
        (rqKind === "present"
          ? '<div class="row mt"><b>오늘 발표한 횟수</b><input class="pinput" id="rqC" type="number" min="1" max="30" value="1" style="width:90px"><span>번</span><span class="small" id="rqEx"></span></div>'
          : '<div class="field mt"><label>사유</label><input class="pinput" id="rqW" maxlength="40" placeholder="예) 친구 청소를 도와줬어요"></div>' +
            '<div class="row"><b>' + pt + '</b><input class="pinput" id="rqA" type="number" min="1" max="' + mx + '" value="1" style="width:90px"><span class="small">(1~' + mx + ")</span></div>") +
        '<div class="row mt"><button class="pbtn green lg grow" id="rqGo">🙋 신청하기</button></div><p class="small">선생님이 확인하고 승인하면 ' + pt + "가 들어와요." + (pend >= 5 ? " (기다리는 신청이 5개라 지금은 더 신청할 수 없어요)" : "") + "</p></div>"
      : '<div class="pcard lemon center">지금은 포인트 신청을 받지 않아요.</div>') +
      '<div class="sec-title">' + PX.svg("clip") + "내 신청 (일주일)</div>" +
      (list.length ? list.map((r) => '<div class="pcard paper mb row" data-id="' + esc(r.id) + '"><span class="grow">' + (r.kind === "present" ? "🎤 " : "📝 ") + esc(r.reason) + ' <b>' + r.amount + " " + pt + '</b> <span class="small muted">' + C.fmt(r.at) + "</span></span>" +
        '<span class="tag ' + RQ[r.status][1] + '">' + (r.sending ? "보내는 중…" : RQ[r.status][0]) + "</span>" + (r.status === "pending" && !r.sending ? '<button class="pbtn sm white" data-cancel>취소</button>' : "") + "</div>").join("")
        : '<div class="empty">아직 신청한 적이 없어요.</div>');
    const ex = () => { const c = C.$("#rqC"); if (c) C.$("#rqEx").textContent = "→ " + Math.max(0, Math.floor(+c.value || 0)) * pp + " " + ctx.pt() + " (1번에 " + pp + ")"; };
    if (C.$("#rqC")) { C.$("#rqC").oninput = ex; ex(); }
    el.onclick = async (e) => {
      const k = e.target.closest("[data-k]"); if (k) { rqKind = k.dataset.k; return reqStudent(el, ctx); }
      const c = e.target.closest("[data-cancel]");
      if (c) {
        const id = c.closest("[data-id]").dataset.id;
        if (!(await C.confirm("이 신청을 취소할까요?", "취소하기"))) return;
        return ctx.fast ? ctx.fast("ptReqCancel", { id }, (M) => { M.ptReqs = (M.ptReqs || []).filter((r) => r.id !== id); }, "신청을 취소했어요") : ctx.act(c, "ptReqCancel", { id }, "신청을 취소했어요");
      }
      if (!e.target.closest("#rqGo")) return;
      let d;
      if (rqKind === "present") {
        const n = Math.floor(+C.$("#rqC").value);
        if (!(n >= 1 && n <= 30)) return C.toast("발표 횟수는 1~30번으로 적어 주세요", "error");
        d = { kind: "present", count: n, reason: "발표 " + n + "번", amount: n * pp };
      } else {
        const w = C.$("#rqW").value.trim(), a = Math.floor(+C.$("#rqA").value);
        if (w.length < 2) return C.toast("사유를 2글자 이상 적어 주세요", "error");
        if (!(a >= 1 && a <= mx)) return C.toast("1~" + mx + " 사이로 적어 주세요", "error");
        d = { kind: "etc", reason: w, amount: a };
      }
      if (pend >= 5) return C.toast("기다리는 신청이 5개 있어요. 선생님이 확인한 뒤에 더 신청해요.", "error");
      if (!(await C.confirm("🙋 " + esc(d.reason) + " · " + d.amount + " " + pt + "<br>이렇게 신청할까요?", "신청하기"))) return;
      const tmp = { id: "tmp" + Date.now(), kind: d.kind, count: d.count || 0, reason: d.reason, amount: d.amount, status: "pending", at: Date.now(), sending: true };
      const msg = "🙋 신청했어요! 선생님이 확인하면 들어와요.";
      if (!ctx.fast) return ctx.act(e.target, "ptReqAdd", d, (r) => r.message);
      ctx.fast("ptReqAdd", d, (M) => { M.ptReqs = [tmp].concat(M.ptReqs || []); }, msg);
    };
  }
  Hub.register({ id: "ptreq", order: 21, icon: "coin", color: "mint", title: "포인트 신청",
    teacher: { title: "포인트 신청", desc: "학생이 신청한 발표·다른 사유 포인트 승인", render: reqTeacher, badge: (ctx) => (ctx.D.ptReqs || []).filter((r) => r.status === "pending").length },
    student: { title: "포인트 신청", desc: "발표·착한 일 포인트를 신청해요", order: 15, live: true, render: reqStudent, badge: (ctx) => (ctx.me.ptReqs || []).filter((r) => r.status === "pending").length } });

  /* ===================================================================
     👑 학급 회장 : 선생님이 정한 학생이 '발표 포인트'만 줄 수 있어요
     - 친구를 누를 때마다 발표 1번 체크 → [최종 지급] → 명단·횟수 확인창 → 지급
     - 1번당 포인트는 선생님이 정한 값만 (서버에서 계산)
     =================================================================== */
  const coin = () => PX.svg("coin").replace("<svg", '<svg style="width:14px;height:14px;display:inline;margin:0;vertical-align:-2px"');
  function presTeacher(el, ctx) {
    const D = ctx.D, st = D.settings, pt = esc(ctx.pt()), pres = new Set(st.presidents || []);
    const log = (D.ledger || []).filter((l) => String(l.reason || "").indexOf("👑 회장 발표 체크") === 0).sort((a, b) => b.at - a.at).slice(0, 60);
    el.innerHTML =
      '<div class="pcard lemon"><div class="row"><b class="grow">👑 학급 회장 권한 : 발표 포인트 주기만 할 수 있어요</b><label class="check" style="margin:0"><input type="checkbox" id="prOn" ' + (st.presOn !== false ? "checked" : "") + '> 회장 발표 포인트 켜기</label></div>' +
      '<div class="row mt"><span>🎤 발표 1번당</span><input class="pinput sm" id="prPt" type="number" min="1" max="100" value="' + (st.reqPresentPt || 1) + '" style="width:72px"><span>' + pt + '</span><span class="small">(학생 \'포인트 신청\'의 발표 포인트와 같은 값이에요)</span><button class="pbtn sm" id="prSave">저장</button></div></div>' +
      '<div class="pcard paper mt"><div class="row"><b class="grow">회장을 눌러서 정해요 (최대 5명 · 다시 누르면 해제)</b><span class="small">' + (pres.size ? "👑 " + [...pres].map((id) => esc(ctx.sName(id))).join(", ") : "아직 회장이 없어요") + "</span></div>" +
      '<div class="pick-grid mt">' + ctx.students().map((s) => '<div class="pick ' + (pres.has(s.id) ? "on" : "") + '" data-pres="' + esc(s.id) + '">' + (pres.has(s.id) ? '<div class="crown">👑</div>' : PX.svg(s.avatar === "girl" ? "girl" : "boy")) +
        '<div class="n">' + s.num + " " + esc(s.name || "") + "</div></div>").join("") + "</div></div>" +
      '<div class="sec-title">' + PX.svg("clip") + "회장이 준 발표 " + pt + " 기록</div>" +
      (log.length ? '<div class="scroll"><table class="ptable"><thead><tr><th>시간</th><th>받은 학생</th><th>내용</th><th class="num">' + pt + "</th><th></th></tr></thead><tbody>" +
        log.map((l) => "<tr" + (l.undone ? ' class="off"' : "") + '><td class="small">' + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + "</td><td>" + esc(l.reason.replace("👑 회장 발표 체크: ", "")) + '</td><td class="num plus">+' + l.amount + "</td><td>" +
          (l.undone ? '<span class="tag gray">되돌림</span>' : '<button class="pbtn sm white" data-lundo="' + esc(l.id) + '">되돌리기</button>') + "</td></tr>").join("") + "</tbody></table></div>"
        : '<div class="empty">아직 회장이 준 기록이 없어요.</div>');
    el.onclick = async (e) => {
      const p = e.target.closest("[data-pres]");
      if (p) {
        const id = p.dataset.pres, next = new Set(pres);
        if (next.has(id)) next.delete(id); else { if (next.size >= 5) return C.toast("회장은 5명까지 정할 수 있어요", "error"); next.add(id); }
        const list = [...next];
        return fast(ctx, "settingsSave", { presidents: list }, (D) => { D.settings.presidents = list; }, next.has(id) ? "👑 " + ctx.sName(id) + " 학생을 회장으로 정했어요" : ctx.sName(id) + " 학생의 회장을 해제했어요");
      }
      if (e.target.id === "prSave") {
        const on = C.$("#prOn").checked, v = Math.max(1, Math.min(100, Math.floor(+C.$("#prPt").value || 1)));
        return fast(ctx, "settingsSave", { presOn: on, reqPresentPt: v }, (D) => { D.settings.presOn = on; D.settings.reqPresentPt = v; }, "저장했어요");
      }
      const u = e.target.closest("[data-lundo]");
      if (u && (await C.confirm("이 기록을 되돌릴까요? (준 " + pt + "를 회수해요)", "되돌리기", true))) ctx.act(u, "ledgerUndo", { id: u.dataset.lundo }, "되돌렸어요");
    };
  }

  function presStudent(el, ctx) {
    const P = ctx.me.pres;
    if (!P) { el.innerHTML = '<div class="empty">학급 회장만 쓸 수 있어요.</div>'; return; }
    const key = "hub.pres." + ctx.me.me.id, pt = esc(ctx.pt());
    let cnt = {}; try { cnt = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) {}
    const save = () => { try { localStorage.setItem(key, JSON.stringify(cnt)); } catch (e) {} };
    const ros = P.roster || [], byId = {}; ros.forEach((s) => (byId[s.id] = s));
    Object.keys(cnt).forEach((k) => { if (!byId[k] || !(cnt[k] > 0)) delete cnt[k]; });
    const sum = () => { const ids = Object.keys(cnt).filter((k) => cnt[k] > 0); return { ids, n: ids.reduce((a, k) => a + cnt[k], 0) }; };
    const draw = () => {
      const t = sum();
      el.innerHTML = (P.on
        ? '<div class="pcard lemon"><div class="row"><b class="grow">👑 학급 회장 · 발표한 친구를 누르면 발표 1번이 체크돼요</b><span class="tag">🎤 1번에 ' + P.pt + " " + pt + "</span></div>" +
          '<p class="small">잘못 눌렀으면 카드의 <b>－</b>를 눌러요. 다 체크했으면 아래 <b>💰 최종 지급</b>을 눌러요.</p></div>' +
          '<div class="pick-grid mt">' + ros.map((s) => { const c = cnt[s.id] || 0;
            return '<div class="pick pres-pick ' + (c ? "on" : "") + '" data-sid="' + esc(s.id) + '">' + PX.svg(s.av || "boy") + '<div class="n">' + s.num + " " + esc(s.name) + "</div>" +
              (c ? '<div class="pres-cnt">🎤 ' + c + '번</div><button class="pres-minus" data-minus title="1번 빼기">－</button>' : '<div class="p small muted">눌러서 체크</div>') + "</div>"; }).join("") + "</div>" +
          '<div class="pcard sky mt row"><b class="grow">' + (t.ids.length ? t.ids.length + "명 · 발표 " + t.n + "번 → 모두 " + t.n * P.pt + " " + pt : "아직 체크한 친구가 없어요") + '</b>' +
          '<button class="pbtn sm white" id="presClear"' + (t.ids.length ? "" : " disabled") + '>모두 지우기</button><button class="pbtn green lg" id="presPay"' + (t.ids.length ? "" : " disabled") + ">💰 최종 지급</button></div>"
        : '<div class="pcard lemon center">선생님이 지금은 회장 발표 포인트를 꺼 두었어요.</div>') +
        '<div class="sec-title">' + PX.svg("clip") + "내가 준 발표 " + pt + " 기록</div>" +
        ((P.log || []).length ? '<div class="scroll"><table class="ptable"><thead><tr><th>시간</th><th>친구</th><th>발표</th><th class="num">' + pt + "</th></tr></thead><tbody>" +
          P.log.map((l) => { const s = byId[l.sid]; return "<tr" + (l.undone ? ' class="off"' : "") + '><td class="small">' + C.fmt(l.at) + "</td><td>" + (s ? s.num + " " + esc(s.name) : "") + "</td><td>" + esc((l.reason.match(/발표 \d+번/) || [""])[0]) + (l.undone ? ' <span class="tag gray">되돌림</span>' : "") + '</td><td class="num plus">+' + l.amount + "</td></tr>"; }).join("") + "</tbody></table></div>"
          : '<div class="empty">아직 준 기록이 없어요.</div>');
    };
    draw();
    el.onclick = async (e) => {
      const card = e.target.closest("[data-sid]");
      if (card) {
        const id = card.dataset.sid;
        if (e.target.closest("[data-minus]")) cnt[id] = Math.max(0, (cnt[id] || 0) - 1);
        else { if ((cnt[id] || 0) >= 10) return C.toast("한 친구에게 한 번에 10번까지만 체크할 수 있어요", "error"); cnt[id] = (cnt[id] || 0) + 1; }
        if (!cnt[id]) delete cnt[id];
        save(); return draw();
      }
      if (e.target.closest("#presClear")) { if (await C.confirm("체크한 것을 모두 지울까요?", "지우기")) { cnt = {}; save(); draw(); } return; }
      const b = e.target.closest("#presPay");
      if (!b) return;
      const t = sum(); if (!t.ids.length) return;
      const rows = t.ids.map((k) => byId[k]).sort((a, c) => a.num - c.num);
      const ok = await C.modal('<h3>💰 최종 확인</h3><p>아래 친구들에게 발표 ' + pt + "를 줄까요? 한 번 더 확인해요!</p>" +
        '<div class="scroll" style="max-height:46vh"><table class="ptable"><thead><tr><th>번호</th><th>이름</th><th class="num">발표</th><th class="num">' + pt + "</th></tr></thead><tbody>" +
        rows.map((s) => "<tr><td>" + s.num + "</td><td><b>" + esc(s.name) + '</b></td><td class="num">' + cnt[s.id] + '번</td><td class="num plus">+' + cnt[s.id] * P.pt + "</td></tr>").join("") +
        '</tbody></table></div><p class="mt"><b>모두 ' + rows.length + "명 · 발표 " + t.n + "번 · " + t.n * P.pt + " " + pt + "</b> (1번에 " + P.pt + ")</p>" +
        '<div class="row end"><button class="pbtn white" data-close="no">다시 확인할래요</button><button class="pbtn green" data-close="ok">💰 지급하기</button></div>', { wide: true });
      if (!ok) return;
      const counts = {}; t.ids.forEach((k) => (counts[k] = cnt[k]));
      const keep = cnt; cnt = {}; save();
      const r = await ctx.act(b, "presPay", { counts }, (r) => C.toast(r.message, "ok"));
      if (!r) { cnt = keep; save(); draw(); } // 실패하면 체크한 것을 그대로 되살려요
    };
  }
  Hub.register({ id: "president", order: 21.5, icon: "trophy", color: "lemon", title: "학급 회장",
    teacher: { title: "학급 회장", desc: "회장 정하기 · 회장은 발표 포인트만 줄 수 있어요", render: presTeacher, badge: (ctx) => (ctx.D.settings.presidents || []).length },
    student: { title: "회장 · 발표 포인트", desc: "발표한 친구 체크하고 지급", order: 1, visible: (ctx) => !!ctx.me.pres, render: presStudent } });

  Hub.register({ id: "points", order: 20, icon: "coin", color: "lemon", title: "포인트", teacher: { title: "포인트 지급·회수", desc: "친구를 골라 포인트를 주거나 회수해요", render: teacher } });
})();

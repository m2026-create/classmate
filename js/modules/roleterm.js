/* =====================================================================
   🏅 역할 배정 (선생님) : 역할별 포인트 · 기간 · 평가지표 · 지원 받기 · 배정 · 역할 완료(포인트 지급)
   🙋 학생 : 역할 지원하기(1~3지망) · 우리 반 역할(명단) · 메시지
   ===================================================================== */
(function () {
  const esc = C.esc;
  const COLORS = ["lemon", "sky", "mint", "peach", "pink", "teal"];
  const ratio = (r) => {
    const m = r.male >= 0 ? r.male : null, f = r.female >= 0 ? r.female : null;
    if (m == null && f == null) return "성별 상관없음";
    return [m != null ? "남 " + m : "", f != null ? "여 " + f : ""].filter(String).join(" · ");
  };
  const weekdays = (from, to) => { let n = 0; for (let t = from, d = C.dayStr(from), end = C.dayStr(to), g = 0; d <= end && g < 400; g++) { const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w && w < 6) n++; t += 864e5; d = C.dayStr(t); } return n; };
  const nl2br = (t) => esc(t || "").replace(/\n/g, "<br>");

  /* =================== 선생님 =================== */
  function teacher(el, ctx) {
    const D = ctx.D, pt = esc(ctx.pt());
    const roles = D.roles.filter((r) => r.active).sort((a, b) => a.order - b.order);
    const cur = D.terms.filter((t) => t.status === "apply" || t.status === "active").sort((a, b) => b.createdAt - a.createdAt)[0];
    const st = ctx.students();
    const asg = D.assigns;
    let top = "";
    if (D.phase === "apply" && cur) {
      const apps = D.apps.filter((a) => a.termId === cur.id && ctx.stu(a.sid));
      const by = (rid, k) => apps.filter((a) => a["c" + k] === rid);
      const not = st.filter((s) => !apps.some((a) => a.sid === s.id));
      top = '<div class="pcard lemon"><div class="row"><h2 class="grow" style="margin:0">📢 역할 지원 받는 중 · ' + esc(cur.title) + '</h2><span class="tag ok">' + apps.length + " / " + st.length + "명 지원</span></div>" +
        '<div class="scroll mt"><table class="ptable"><thead><tr><th>역할</th><th>자리 (성비)</th><th class="num">1지망</th><th class="num">2지망</th><th class="num">3지망</th><th>1지망 학생</th></tr></thead><tbody>' +
        roles.map((r) => '<tr><td style="white-space:nowrap"><b>' + esc(r.name) + '</b></td><td style="white-space:nowrap">' + r.slots + "명 · " + ratio(r) + '</td><td class="num' + (by(r.id, 1).length > r.slots ? " minus" : "") + '">' + by(r.id, 1).length + '</td><td class="num">' + by(r.id, 2).length + '</td><td class="num">' + by(r.id, 3).length + '</td><td class="small">' +
          by(r.id, 1).map((a) => esc(ctx.sName(a.sid))).join(", ") + "</td></tr>").join("") + "</tbody></table></div>" +
        '<p class="small">1지망이 자리보다 많으면 빨간 숫자예요 → 추첨으로 정하고, 떨어진 학생은 2·3지망으로 가요.</p>' +
        (not.length ? '<div class="row mt"><span class="small">아직 지원 안 한 학생</span>' + not.map((s) => '<span class="tag gray">' + s.num + " " + esc(s.name || "") + "</span>").join("") + '</div><p class="small">지원하지 않은 학생은 남은 자리에 골고루 들어가요.</p>' : "") +
        '<div class="row mt"><button class="pbtn green lg" id="assign">🎲 배정하기 (지원 마감)</button><button class="pbtn white md" id="cancel">지원 받기 취소</button></div></div>';
    } else if (asg.length) {
      const t = cur;
      const days = t && t.assignedAt ? weekdays(t.assignedAt, Date.now()) : 0;
      const dday = t && t.endDate ? C.dday(C.dayEnd(t.endDate)) : "";
      top = '<div class="pcard mint"><div class="row"><h2 class="grow" style="margin:0">✅ 역할 하는 중' + (t ? " · " + esc(t.title) : "") + "</h2>" +
        (t ? '<span class="tag">' + esc(t.startDate || "") + " ~ " + esc(t.endDate || "끝 날짜 없음") + "</span>" + (dday ? ' <span class="tag warn">' + dday + "</span>" : "") + ' <span class="tag">평일 ' + days + "일째</span>" : "") + "</div>" +
        '<div class="cards mt">' + roles.map((r, i) => '<div class="pcard ' + COLORS[i % 6] + '" style="padding:14px"><b>' + esc(r.name) + '</b><div class="row mt">' +
          (asg.filter((a) => a.roleId === r.id).map((a) => '<span class="tag">' + esc(ctx.sName(a.sid)) + "</span>").join("") || '<span class="muted small">없음</span>') + "</div></div>").join("") + "</div>" +
        '<div class="row mt"><button class="pbtn green lg" id="finish">🏁 역할 완료하기 (포인트 지급)</button><button class="pbtn lg" id="start2">🚀 새 역할배정 시작하기</button>' + (t ? '<button class="pbtn white md" id="edT">기간 고치기</button>' : "") + "</div>" +
        '<p class="small">\'역할 완료하기\'나 \'새 역할배정 시작하기\'를 누르면 이번 역할의 기본 포인트와 평가 포인트를 학생마다 지급하고, 학생 메시지로 알려요.</p></div>';
    } else {
      top = '<div class="pcard sky"><h2>🚀 역할배정 시작하기</h2><p>시작하면 모든 학생 화면에 <b>역할 지원하기</b> 버튼이 생겨요. 학생들이 1·2·3지망을 고르면 <b>배정하기</b>를 눌러 주세요.</p>' +
        '<div class="grid2" style="gap:10px"><div class="field"><label>이름</label><input class="pinput" id="tt" maxlength="30" placeholder="예) 12월 1인 1역할"></div><div></div>' +
        '<div class="field"><label>시작 날짜</label><input class="pinput" type="date" id="ts" value="' + C.today() + '"></div><div class="field"><label>끝 날짜 (역할 기간)</label><input class="pinput" type="date" id="te"></div></div>' +
        '<button class="pbtn lg" id="start">🚀 역할배정 시작하기</button></div>';
    }
    // 역할별 포인트
    const pts = '<div class="sec-title">' + PX.svg("coin") + "역할별 포인트 · 포인트 규칙</div>" +
      '<div class="pcard paper"><div class="scroll"><table class="ptable" id="ptab"><thead><tr><th>역할</th><th>기본 ' + pt + '<div class="small">기간이 끝날 때</div></th><th>완료 ' + pt + '<div class="small">\'오늘 역할 완료하기\' 1번마다</div></th><th style="min-width:320px">포인트 규칙 (역할 맡은 학생 화면에 보여요)</th></tr></thead><tbody>' +
      roles.map((r) => '<tr data-id="' + esc(r.id) + '"><td><b>' + esc(r.name) + '</b></td><td><input class="pinput sm" type="number" min="0" max="999" name="basePt" value="' + (r.basePt || 0) + '" style="width:84px"></td>' +
        '<td><input class="pinput sm" type="number" min="0" max="99" name="dailyPt" value="' + (r.dailyPt || 0) + '" style="width:84px"></td><td><textarea class="pinput sm" name="rule" maxlength="300" style="min-height:104px;width:100%;line-height:1.6">' + esc(r.rule || "") + "</textarea></td></tr>").join("") +
      '</tbody></table></div><div class="row mt"><button class="pbtn" id="savePts">저장</button><span class="small">완료 ' + pt + "는 학생이 누르면 바로 들어가요. 0이면 주지 않아요.</span></div></div>";
    // 평가지표
    const cr = D.criteria;
    const crit = '<div class="sec-title">' + PX.svg("star") + "역할 수행 평가지표</div>" +
      '<div class="pcard paper"><p class="small">역할 기간이 끝날 때 선생님이 학생마다 점수를 매겨요. 점수만큼 ' + pt + '를 더 줘요.</p><div id="crit">' +
      (cr.length ? cr : [{ name: "", max: 5 }]).map((c) => '<div class="row mb crow"><input class="pinput sm grow" name="cn" maxlength="30" value="' + esc(c.name) + '" placeholder="예) 빠짐없이 역할을 했어요"><span class="small">최대</span><input class="pinput sm" name="cm" type="number" min="1" max="100" value="' + c.max + '" style="width:80px"><button class="pbtn sm white" data-delc>빼기</button></div>').join("") +
      '</div><div class="row"><button class="pbtn sm white" id="addC">➕ 지표 더하기</button><button class="pbtn sm" id="saveC">저장</button></div></div>';
    // 수행 평가
    let ev = "";
    if (asg.length && cur && cur.status === "active") {
      const days = cur.assignedAt ? weekdays(cur.assignedAt, Date.now()) : 0;
      ev = '<div class="sec-title">' + PX.svg("trophy") + "수행 평가 (이번 역할 기간)</div><div class=\"pcard paper\">" + (cr.length ? "" : '<p class="small">위에서 평가지표를 먼저 만들어 주세요.</p>') +
        '<div class="scroll"><table class="ptable" id="evtab"><thead><tr><th>학생</th><th>역할</th><th>완료한 날<div class="small">평일 ' + days + "일 중</div></th>" + cr.map((c) => "<th>" + esc(c.name) + '<div class="small">최대 ' + c.max + "</div></th>").join("") + '<th class="num">평가 합계</th></tr></thead><tbody>' +
        asg.slice().sort((a, b) => (ctx.stu(a.sid) || {}).num - (ctx.stu(b.sid) || {}).num).map((a) => {
          const r = D.roles.find((x) => x.id === a.roleId) || {};
          const done = new Set(D.roleLogs.filter((l) => l.kind === "done" && l.termId === cur.id && l.sid === a.sid).map((l) => l.date)).size;
          const e = D.evals.find((x) => x.termId === cur.id && x.sid === a.sid);
          const sc = e ? JSON.parse(e.scores || "[]") : [];
          return '<tr data-sid="' + esc(a.sid) + '" data-rid="' + esc(a.roleId) + '"><td>' + esc(ctx.sName(a.sid)) + "</td><td>" + esc(r.name || "") + "</td><td>" + done + "일" + (days ? ' <span class="small muted">(' + Math.min(100, Math.round((done * 100) / days)) + "%)</span>" : "") + "</td>" +
            cr.map((c, i) => '<td><input class="pinput sm sc" type="number" min="0" max="' + c.max + '" value="' + (sc[i] != null ? sc[i] : "") + '" style="width:70px"></td>').join("") + '<td class="num"><b class="sum">0</b></td></tr>';
        }).join("") + "</tbody></table></div>" + (cr.length ? '<div class="row mt"><button class="pbtn" id="saveE">평가 저장</button><span class="small">저장한 점수는 \'역할 완료하기\' 때 함께 지급돼요.</span></div>' : "") + "</div>";
    }
    // 지난 기간
    const past = D.terms.filter((t) => t.status === "done").sort((a, b) => b.closedAt - a.closedAt);
    const hist = past.length ? '<div class="sec-title">' + PX.svg("clip") + "지난 역할 기간</div>" + '<div class="pcard paper"><table class="ptable"><thead><tr><th>이름</th><th>기간</th><th class="num">인원</th><th class="num">지급한 ' + pt + "</th><th></th></tr></thead><tbody>" +
      past.map((t) => { const res = JSON.parse(t.result || "{}"), mem = res.members || []; return "<tr><td>" + esc(t.title) + '</td><td class="small">' + esc(t.startDate || "") + " ~ " + C.dayStr(t.closedAt) + '</td><td class="num">' + mem.length + '</td><td class="num">' + C.num(mem.reduce((s, m) => s + m.base + m.eval, 0)) + '</td><td><button class="pbtn sm white" data-past="' + esc(t.id) + '">자세히</button></td></tr>'; }).join("") + "</tbody></table></div>" : "";

    el.innerHTML = top + pts + crit + ev + hist;

    // --- 동작
    const sumRow = (tr) => { let s = 0; C.$$(".sc", tr).forEach((x, i) => (s += Math.max(0, Math.min(cr[i].max, +x.value || 0)))); tr.querySelector(".sum").textContent = s; };
    C.$$("#evtab tbody tr").forEach(sumRow);
    if (C.$("#evtab")) C.$("#evtab").oninput = (e) => { const tr = e.target.closest("tr"); if (tr) sumRow(tr); };
    if (C.$("#saveE")) C.$("#saveE").onclick = (e) => ctx.act(e.target, "evalSave", { termId: cur.id, list: C.$$("#evtab tbody tr").map((tr) => ({ sid: tr.dataset.sid, roleId: tr.dataset.rid, scores: C.$$(".sc", tr).map((x, i) => Math.max(0, Math.min(cr[i].max, +x.value || 0))) })) }, "⭐ 평가를 저장했어요");
    C.$("#savePts").onclick = (e) => ctx.act(e.target, "rolePoints", { list: C.$$("#ptab tbody tr").map((tr) => ({ id: tr.dataset.id, basePt: tr.querySelector("[name=basePt]").value, dailyPt: tr.querySelector("[name=dailyPt]").value, rule: tr.querySelector("[name=rule]").value })) }, "💰 역할별 포인트를 저장했어요");
    C.$("#addC").onclick = () => { const d = document.createElement("div"); d.className = "row mb crow"; d.innerHTML = '<input class="pinput sm grow" name="cn" maxlength="30" placeholder="예) 친구들에게 친절했어요"><span class="small">최대</span><input class="pinput sm" name="cm" type="number" min="1" max="100" value="5" style="width:80px"><button class="pbtn sm white" data-delc>빼기</button>'; C.$("#crit").appendChild(d); d.querySelector("input").focus(); };
    C.$("#crit").onclick = (e) => { if (e.target.closest("[data-delc]")) e.target.closest(".crow").remove(); };
    C.$("#saveC").onclick = (e) => ctx.act(e.target, "criteriaSave", { criteria: C.$$("#crit .crow").map((r) => ({ name: r.querySelector("[name=cn]").value, max: r.querySelector("[name=cm]").value })) }, "📏 평가지표를 저장했어요");
    const startNew = async (btn, base) => {
      const v = base === undefined ? { title: C.$("#tt").value, startDate: C.$("#ts").value, endDate: C.$("#te").value }
        : await C.form("🚀 새 역할배정 시작하기", '<div class="field"><label>이름</label><input class="pinput" name="title" maxlength="30" placeholder="예) 1월 1인 1역할"></div><div class="grid2" style="gap:10px"><div class="field"><label>시작 날짜</label><input class="pinput" type="date" name="startDate" value="' + C.today() + '"></div><div class="field"><label>끝 날짜</label><input class="pinput" type="date" name="endDate"></div></div>', "지원 받기 시작");
      if (!v) return;
      ctx.act(btn, "termStart", Object.assign(v, { base: base || {} }), (r) => (r.paid.length ? "💰 " + r.paid.length + "명에게 역할 포인트 지급 · " : "") + "📢 역할 지원 받기 시작!");
    };
    if (C.$("#start")) C.$("#start").onclick = (e) => startNew(e.target);
    if (C.$("#start2")) C.$("#start2").onclick = async (e) => { const b = e.target, base = await payout(ctx, cur, "새 역할배정 시작하기", "지급하고 다음으로"); if (base) startNew(b, base); };
    if (C.$("#finish")) C.$("#finish").onclick = async (e) => { const b = e.target, base = await payout(ctx, cur, "역할 완료하기", "지급하고 끝내기"); if (base) ctx.act(b, "termFinish", { base }, (r) => "🏁 역할 완료! " + r.paid.length + "명에게 포인트를 지급했어요"); };
    if (C.$("#assign")) C.$("#assign").onclick = async (e) => {
      const b = e.target;
      if (!(await C.confirm("지원을 마감하고 1·2·3지망 순서로 배정할까요?\n자리보다 지원자가 많으면 추첨해요.", "배정하기"))) return;
      ctx.act(b, "termAssign", {}, (r) => {
        setTimeout(() => C.alert("🎲 배정 완료!\n1지망 " + r.byChoice[1] + "명 · 2지망 " + r.byChoice[2] + "명 · 3지망 " + r.byChoice[3] + "명 · 남은 자리 " + r.byChoice[0] + "명" +
          (r.none.length ? "\n자리가 모자라 역할이 없는 학생 " + r.none.length + "명" : "") + (r.short.length ? "\n성비를 못 맞춘 자리: " + r.short.join(", ") : "")), 300);
        return "📋 " + r.assigned + "명 배정!";
      });
    };
    if (C.$("#cancel")) C.$("#cancel").onclick = async (e) => { const b = e.target; if (await C.confirm("역할 지원 받기를 취소할까요? (받은 지원도 지워져요)", "취소하기", true)) ctx.act(b, "termCancel", {}, "취소했어요"); };
    if (C.$("#edT")) C.$("#edT").onclick = async () => {
      const v = await C.form("역할 기간 고치기", '<div class="field"><label>이름</label><input class="pinput" name="title" maxlength="30" value="' + esc(cur.title) + '"></div><div class="grid2" style="gap:10px"><div class="field"><label>시작 날짜</label><input class="pinput" type="date" name="startDate" value="' + esc(cur.startDate || "") + '"></div><div class="field"><label>끝 날짜</label><input class="pinput" type="date" name="endDate" value="' + esc(cur.endDate || "") + '"></div></div>');
      if (v) ctx.act(null, "termUpdate", v, "고쳤어요");
    };
    el.onclick = (e) => {
      const p = e.target.closest("[data-past]");
      if (!p) return;
      const t = D.terms.find((x) => x.id === p.dataset.past), res = JSON.parse(t.result || "{}");
      C.modal("<h3>" + esc(t.title) + '</h3><p class="small">' + esc(t.startDate || "") + " ~ " + C.dayStr(t.closedAt) + " · 평일 " + (res.days || 0) + '일</p><div class="scroll"><table class="ptable"><thead><tr><th>학생</th><th>역할</th><th class="num">완료한 날</th><th class="num">기본</th><th class="num">평가</th></tr></thead><tbody>' +
        (res.members || []).sort((a, b) => a.num - b.num).map((m) => "<tr><td>" + m.num + " " + esc(m.name || "") + "</td><td>" + esc(m.role) + '</td><td class="num">' + m.done + '</td><td class="num plus">+' + m.base + '</td><td class="num plus">+' + m.eval + "</td></tr>").join("") +
        '</tbody></table></div><div class="row end mt"><button class="pbtn md" data-close="ok">닫기</button></div>', { wide: true });
    };
  }

  // 지급 미리보기 : 학생마다 기본 포인트를 고칠 수 있어요 (빼려면 0)
  async function payout(ctx, t, title, ok) {
    await ctx.refresh();
    const D = ctx.D, cr = D.criteria, pt = esc(ctx.pt());
    const rows = D.assigns.slice().sort((a, b) => (ctx.stu(a.sid) || {}).num - (ctx.stu(b.sid) || {}).num).map((a) => {
      const r = D.roles.find((x) => x.id === a.roleId) || {};
      const e = t && D.evals.find((x) => x.termId === t.id && x.sid === a.sid), sc = e ? JSON.parse(e.scores || "[]") : [];
      const evPt = cr.reduce((s, c, i) => s + Math.max(0, Math.min(c.max, sc[i] || 0)), 0);
      const done = t ? new Set(D.roleLogs.filter((l) => l.kind === "done" && l.termId === t.id && l.sid === a.sid).map((l) => l.date)).size : 0;
      return { a, r, evPt, done };
    });
    return C.modal("<h3>🏁 " + title + '</h3><p class="small">학생마다 지급할 기본 ' + pt + "를 확인해요. 역할을 하지 않은 학생은 0으로 바꿔요. 평가 " + pt + "는 '수행 평가'에서 저장한 점수예요.</p>" +
      '<div class="scroll" style="max-height:52vh;overflow:auto"><table class="ptable"><thead><tr><th>학생</th><th>역할</th><th class="num">완료한 날</th><th>기본 ' + pt + '</th><th class="num">평가 ' + pt + "</th></tr></thead><tbody>" +
      rows.map((x) => '<tr data-sid="' + esc(x.a.sid) + '"><td>' + esc(ctx.sName(x.a.sid)) + "</td><td>" + esc(x.r.name || "") + '</td><td class="num">' + x.done + '</td><td><input class="pinput sm bp" type="number" min="0" max="999" value="' + (x.r.basePt || 0) + '" style="width:84px"></td><td class="num">' + x.evPt + "</td></tr>").join("") +
      '</tbody></table></div><p class="small">지급한 뒤 배정은 비워지고, 학생들에게 메시지가 가요.</p><div class="row end mt"><button class="pbtn white md" data-close="no">취소</button><button class="pbtn green md" data-close="ok">' + ok + "</button></div>", {
      wide: true,
      collect: (ov) => { const o = {}; C.$$("tr[data-sid]", ov).forEach((tr) => (o[tr.dataset.sid] = tr.querySelector(".bp").value)); return o; },
    });
  }

  /* =================== 학생 : 역할 지원하기 =================== */
  async function apply(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let b;
    try { b = await C.S("roleBoard"); } catch (e) { return C.err(e); }
    if (b.phase !== "apply") { el.innerHTML = '<div class="empty">' + PX.svg("star") + "지금은 역할 지원 기간이 아니에요.</div>"; return; }
    const pt = esc(ctx.pt()), my = b.myApp || ["", "", ""];
    const opt = (sel) => '<option value="">— 고르기 —</option>' + b.roles.map((r) => '<option value="' + esc(r.id) + '"' + (sel === r.id ? " selected" : "") + ">" + esc(r.name) + "</option>").join("");
    el.innerHTML = (b.term ? '<div class="pcard lemon mb center"><h2 style="margin:0">📢 ' + esc(b.term.title) + "</h2>" + (b.term.startDate || b.term.endDate ? '<div class="small mt">역할 기간 ' + esc(b.term.startDate || "") + " ~ " + esc(b.term.endDate || "") + "</div>" : "") + "</div>" : "") +
      '<div class="cards">' + b.roles.map((r, i) => '<div class="pcard ' + COLORS[i % 6] + '"><div class="row">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:48px;height:48px"') + '<h3 class="grow" style="margin:0">' + esc(r.name) + "</h3></div>" +
        '<div class="mt">' + esc(r.desc || "") + '</div><div class="row mt"><span class="tag">👥 ' + r.slots + "명</span><span class=\"tag\">" + ratio(r) + "</span></div>" +
        (r.basePt || r.dailyPt ? '<div class="row mt">' + (r.basePt ? '<span class="tag ok">기본 ' + r.basePt + " " + pt + "</span>" : "") + (r.dailyPt ? '<span class="tag ok">하루 완료 +' + r.dailyPt + "</span>" : "") + "</div>" : "") +
        (r.rule ? '<div class="small mt" style="background:rgba(255,255,255,.6);padding:8px 10px">' + nl2br(r.rule) + "</div>" : "") + "</div>").join("") + "</div>" +
      '<div class="pcard paper mt" id="form"><h2>🙋 지원하기</h2>' + (b.myApp ? '<p><span class="tag ok">지원 완료</span> 바꾸고 싶으면 다시 골라 저장해요.</p>' : "<p>하고 싶은 역할을 순서대로 골라요.</p>") +
      '<div class="grid2" style="gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">' + [1, 2, 3].map((k) => '<div class="field"><label>' + k + '지망</label><select class="pinput" id="c' + k + '">' + opt(my[k - 1]) + "</select></div>").join("") + "</div>" +
      '<div class="err" id="ae"></div><button class="pbtn lg full" id="send">' + (b.myApp ? "지원 바꾸기" : "지원하기 🚀") + "</button></div>";
    C.$("#send").onclick = (e) => C.busy(e.target, async () => {
      C.$("#ae").textContent = "";
      try {
        const r = await C.S("roleApply", { c1: C.$("#c1").value, c2: C.$("#c2").value, c3: C.$("#c3").value });
        C.toast("✅ " + r.message, "ok"); await ctx.reload(); apply(el, ctx);
      } catch (x) { C.$("#ae").textContent = x.message; }
    });
  }

  /* =================== 학생 : 우리 반 역할 =================== */
  async function board(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let b;
    try { b = await C.S("roleBoard"); } catch (e) { return C.err(e); }
    if (b.phase === "apply") {
      el.innerHTML = '<div class="empty">' + PX.svg("star") + "지금은 역할 지원 기간이에요.<br>" + (ctx.me.applied ? "배정이 끝나면 메시지로 알려 줄게요!" : '<a class="pbtn mt" href="#roleapply">역할 지원하러 가기</a>') + "</div>";
      return;
    }
    if (!Object.keys(b.members).length) { el.innerHTML = '<div class="empty" id="noRole">' + PX.svg("star") + "아직 역할배정이 안되어있어요.</div>"; return; }
    const mine = b.roles.filter((r) => b.mine.indexOf(r.id) >= 0);
    el.innerHTML = (mine.length ? '<div class="pcard lemon mb center"><div class="small">내 역할</div><h2 style="margin:4px 0">' + mine.map((r) => esc(r.name)).join(", ") + '</h2><a class="pbtn sm" href="#myrole">역할 관리 화면으로</a></div>'
      : '<div class="pcard paper mb center">이번에는 맡은 역할이 없어요.</div>') +
      (b.term ? '<p class="small center">' + esc(b.term.title) + (b.term.startDate ? " · " + esc(b.term.startDate) + " ~ " + esc(b.term.endDate || "") : "") + "</p>" : "") +
      '<div class="cards">' + b.roles.map((r, i) => '<div class="pcard ' + COLORS[i % 6] + '"><div class="row">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:40px;height:40px"') + '<h3 class="grow" style="margin:0">' + esc(r.name) + "</h3></div>" +
        '<div class="row mt">' + ((b.members[r.id] || []).map((m) => '<span class="tag"' + (m.me ? ' style="background:var(--lemon);box-shadow:inset 0 0 0 2px var(--lemon-d)"' : "") + ">" + m.num + " " + esc(m.name || "") + (m.me ? " ⭐" : "") + "</span>").join("") || '<span class="muted small">없음</span>') + "</div></div>").join("") + "</div>";
  }

  /* =================== 학생 : 메시지 =================== */
  async function inbox(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let list;
    try { list = await C.S("notesList"); if (ctx.me.notes.length) { await C.S("notesRead"); ctx.me.notes = []; } } catch (e) { return C.err(e); }
    el.innerHTML = list.length ? list.map((n) => '<div class="pcard ' + (n.read ? "paper" : "lemon") + ' mb row"><span class="grow">' + esc(n.text) + '</span><span class="small muted">' + C.fmt(n.at) + "</span></div>").join("")
      : '<div class="empty">' + PX.svg("letter") + "아직 메시지가 없어요.</div>";
  }

  Hub.register({ id: "roleterm", order: 26, icon: "trophy", color: "sky", title: "역할 배정",
    teacher: { title: "역할 배정", desc: "역할 포인트 · 지원 받기 · 배정 · 평가 · 역할 완료",
      badge: (ctx) => (ctx.D.phase === "apply" ? ctx.D.apps.filter((a) => ctx.stu(a.sid) && ctx.D.terms.some((t) => t.id === a.termId && t.status === "apply")).length : 0), render: teacher } });
  Hub.register({ id: "roleapply", order: 24, icon: "trophy", color: "pink", title: "역할 지원하기",
    student: { order: 3, visible: (ctx) => ctx.me.phase === "apply", desc: (ctx) => (ctx.me.applied ? "지원 완료 · 바꿀 수 있어요" : "1·2·3지망을 골라요"), badge: (ctx) => (ctx.me.applied ? 0 : "!"), render: apply } });
  Hub.register({ id: "rolelist", order: 27, icon: "clip", color: "teal", title: "우리 반 역할",
    student: { order: 6, desc: "누가 어떤 역할을 맡았는지 봐요", render: board } });
  Hub.register({ id: "inbox", order: 28, icon: "letter", color: "lemon", title: "메시지",
    student: { order: 2, desc: "선생님과 학급 허브의 알림", badge: (ctx) => ctx.me.notes.length, render: inbox } });
})();

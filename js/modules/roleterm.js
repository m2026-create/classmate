/* =====================================================================
   🏅 역할 배정 (선생님) : 역할별 포인트 · 기간 · 평가지표 · 지원 받기 · 배정 · 역할 완료(포인트 지급)
   🙋 학생 : 역할 지원하기(1~3지망) · 우리 반 역할(명단) · 메시지
   ===================================================================== */
(function () {
  // (선생님 화면 파일이 예전 것이어도 버튼이 동작하게)
  const fast = (ctx, a, d, p, m, o) => (ctx.fast ? ctx.fast(a, d, p, m, o) : ctx.act(null, a, d, m));
  const esc = C.esc;
  const COLORS = ["lemon", "sky", "mint", "peach", "pink", "teal"];
  const ratio = (r) => {
    const m = r.male >= 0 ? r.male : null, f = r.female >= 0 ? r.female : null;
    if (m == null && f == null) return "성별 상관없음";
    return [m != null ? "남 " + m : "", f != null ? "여 " + f : ""].filter(String).join(" · ");
  };
  const weekdays = (from, to) => { let n = 0; for (let t = from, d = C.dayStr(from), end = C.dayStr(to), g = 0; d <= end && g < 400; g++) { const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w && w < 6) n++; t += 864e5; d = C.dayStr(t); } return n; };
  const nl2br = (t) => esc(t || "").replace(/\n/g, "<br>");
  const MK = [["good", "👍", "잘했어요"], ["bad", "👎", "아쉬워요"], ["vbad", "⛔", "매우 못함"]];
  const markIcon = (m) => (m.veryBad ? "⛔" : "") + (m.score > 0 ? "👍".repeat(m.score) : m.score < 0 ? "👎".repeat(-m.score) : "");
  const markEffect = (m) => [m.veryBad ? "지원할 수 없어요" : "", m.score >= 2 ? "지원하면 꼭 돼요" : m.score === 1 ? "확률 2배" : m.score === -1 ? "확률 절반" : m.score <= -2 ? "이 역할은 안 돼요" : ""].filter(String).join(" · ");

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
      const fixedAll = [].concat(...roles.map((r) => r.fixed || []));
      const not = st.filter((s) => !apps.some((a) => a.sid === s.id) && fixedAll.indexOf(s.id) < 0);
      const cand = st.length - fixedAll.length;
      top = '<div class="pcard lemon"><div class="row"><h2 class="grow" style="margin:0">📢 역할 지원 받는 중 · ' + esc(cur.title) + '</h2><span class="tag ok">' + apps.filter((a) => fixedAll.indexOf(a.sid) < 0).length + " / " + cand + "명 지원</span>" + (fixedAll.length ? '<span class="tag">📌 고정 ' + fixedAll.length + "명</span>" : "") + "</div>" +
        '<div class="scroll mt"><table class="ptable"><thead><tr><th>역할</th><th>자리 (성비)</th><th class="num">1지망</th><th class="num">2지망</th><th class="num">3지망</th><th>1지망 학생</th></tr></thead><tbody>' +
        roles.map((r) => '<tr><td style="white-space:nowrap"><b>' + esc(r.name) + '</b></td><td style="white-space:nowrap">' + r.slots + "명 · " + ratio(r) + ((r.fixed || []).length ? '<div class="small">📌 고정 ' + r.fixed.length + " → 모집 " + Math.max(0, r.slots - r.fixed.length) + "명</div>" : "") + '</td><td class="num' + (by(r.id, 1).length > r.slots - (r.fixed || []).length ? " minus" : "") + '">' + by(r.id, 1).length + '</td><td class="num">' + by(r.id, 2).length + '</td><td class="num">' + by(r.id, 3).length + '</td><td class="small">' +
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
        '<p class="small">\'역할 완료하기\'나 \'새 역할배정 시작하기\'를 누르면 학생마다 👍·👎·⛔로 평가하고, 이번 역할의 기본 포인트를 지급해 학생 메시지로 알려요.</p></div>';
    } else {
      top = '<div class="pcard sky"><h2>🚀 역할배정 시작하기</h2><p>시작하면 모든 학생 화면에 <b>역할 지원하기</b> 버튼이 생겨요. 학생들이 1·2·3지망을 고르면 <b>배정하기</b>를 눌러 주세요.</p>' +
        '<div class="grid2" style="gap:10px"><div class="field"><label>이름</label><input class="pinput" id="tt" maxlength="30" placeholder="예) 12월 1인 1역할"></div><div></div>' +
        '<div class="field"><label>시작 날짜</label><input class="pinput" type="date" id="ts" value="' + C.today() + '"></div><div class="field"><label>끝 날짜 (역할 기간)</label><input class="pinput" type="date" id="te"></div></div>' +
        '<button class="pbtn lg" id="start">🚀 역할배정 시작하기</button></div>';
    }
    // 📌 고정 인원 : 지원 전에 미리 정해 두면, 인원·성비에서 고정 인원을 뺀 나머지만 지원으로 배정해요
    const gOf = (id) => (ctx.stu(id) || {}).gender;
    const fixCard = '<div class="sec-title">' + PX.svg("star") + "📌 고정 인원 (지원하기 전에 미리 정하기)</div>" +
      '<div class="pcard paper"><p class="small">미리 정한 학생은 지원하지 않아도 그 역할이 돼요. 역할 인원·성비에서 <b>고정 인원을 뺀 나머지</b>만 지원으로 배정해요.</p>' +
      '<div class="scroll"><table class="ptable" id="fxtab"><thead><tr><th>역할</th><th>인원 (성비)</th><th>📌 고정 학생</th><th>지원으로 뽑는 자리</th><th></th></tr></thead><tbody>' +
      roles.map((r) => {
        const fx = r.fixed || [], fm = fx.filter((id) => gOf(id) === "M").length, ff = fx.filter((id) => gOf(id) === "F").length;
        const open = Math.max(0, r.slots - fx.length), om = Math.max(0, (r.male || 0) - fm), of = Math.max(0, (r.female || 0) - ff);
        return '<tr data-id="' + esc(r.id) + '"><td><b>' + esc(r.name) + "</b></td><td>" + r.slots + "명 · " + ratio(r) + "</td><td>" + (fx.map((id) => '<span class="tag" style="background:var(--' + (gOf(id) === "F" ? "pink" : "sky") + ')">' + esc(ctx.sName(id)) + "</span>").join(" ") || '<span class="muted small">없음</span>') +
          "</td><td><b>" + open + "명</b>" + (r.male || r.female ? ' <span class="small">(남 ' + om + " · 여 " + of + ")</span>" : "") + '</td><td><button class="pbtn sm white" data-fx="' + esc(r.id) + '">📌 고르기</button></td></tr>';
      }).join("") + "</tbody></table></div><p class=\"small\">📌 정해 둔 고정 인원은 <b>다음 역할 배정</b>(배정하기 버튼)부터 적용돼요. 지금 맡고 있는 역할은 바뀌지 않아요.</p></div>";
    // 역할별 포인트
    const pts = '<div class="sec-title">' + PX.svg("coin") + "역할별 포인트 · 포인트 규칙</div>" +
      '<div class="pcard paper"><div class="scroll"><table class="ptable" id="ptab"><thead><tr><th>역할</th><th>기본 ' + pt + '<div class="small">기간이 끝날 때</div></th><th>✍️ 검사받기 성공<div class="small">하루 1번 · 선생님 서명하면 자동 지급</div></th><th>🏅 임무 완료 1번<div class="small">임무 완료! 포인트 받기 (켠 역할만)</div></th><th style="min-width:320px">포인트 규칙 (역할 맡은 학생 화면에 보여요)</th></tr></thead><tbody>' +
      roles.map((r) => '<tr data-id="' + esc(r.id) + '"><td><b>' + esc(r.name) + '</b></td><td><input class="pinput sm" type="number" min="0" max="999" name="basePt" value="' + (r.basePt || 0) + '" style="width:84px"></td>' +
        '<td><input class="pinput sm" type="number" min="0" max="99" name="dailyPt" value="' + (r.dailyPt || 0) + '" style="width:84px"></td>' +
        '<td>' + ((r.tools || []).indexOf("mission") >= 0 ? '<input class="pinput sm" type="number" min="0" max="99" name="missionPt" value="' + (r.missionPt || 0) + '" style="width:84px">' : '<span class="small muted">꺼짐 (역할 설정에서 켜요)</span>') + '</td><td><textarea class="pinput sm" name="rule" maxlength="300" style="min-height:104px;width:100%;line-height:1.6">' + esc(r.rule || "") + "</textarea></td></tr>").join("") +
      '</tbody></table></div><div class="row mt"><button class="pbtn" id="savePts">저장</button><span class="small">✍️·🏅 포인트는 선생님이 비밀번호로 확인하는 순간 자동으로 들어가요. 0이면 주지 않아요.</span></div></div>';
    // 학생별 역할 평가 (👍·👎·⛔) : 역할 완료할 때 매기고, 여기서 고치거나 ⛔를 풀어요
    const marks = D.marks.filter((m) => (m.score || m.veryBad) && ctx.stu(m.sid) && D.roles.some((r) => r.id === m.roleId));
    const ev = '<div class="sec-title">' + PX.svg("star") + "역할 평가 (👍 잘했어요 · 👎 아쉬워요 · ⛔ 매우 못함)</div>" +
      '<div class="pcard paper"><p class="small">평가는 <b>역할 완료하기</b>를 누를 때 학생마다 아이콘으로 매겨요. 다음 배정에서 <b>그 역할에 지원했을 때</b>만 영향을 줘요.<br>' +
      "👍 1개 : 뽑힐 확률 2배 · 👍👍 : 꼭 돼요 · 👎 1개 : 확률 절반 · 👎👎 : 그 역할은 안 돼요 (👍와 👎는 하나씩 서로 지워져요)<br>👍👍·👎👎로 혜택이나 불이익을 받으면 평가는 다시 0이 돼요. ⛔는 선생님이 풀기 전까지 그 역할에 지원할 수 없어요.</p>" +
      (marks.length ? '<div class="scroll"><table class="ptable" id="mtab"><thead><tr><th>학생</th><th>역할</th><th>평가</th><th>배정에 주는 영향</th><th></th></tr></thead><tbody>' +
        marks.sort((a, b) => (ctx.stu(a.sid).num - ctx.stu(b.sid).num)).map((m) => '<tr data-sid="' + esc(m.sid) + '" data-rid="' + esc(m.roleId) + '"><td>' + esc(ctx.sName(m.sid)) + "</td><td>" + esc((D.roles.find((r) => r.id === m.roleId) || {}).name || "") + '</td><td style="font-size:20px">' + markIcon(m) + '</td><td class="small">' + markEffect(m) + "</td><td style=\"white-space:nowrap\">" +
          (m.veryBad ? '<button class="pbtn sm yellow" data-mk="unblock">⛔ 풀기</button> ' : "") + (m.score ? '<button class="pbtn sm white" data-mk="zero">평가 0으로</button>' : "") + "</td></tr>").join("") + "</tbody></table></div>"
        : '<div class="empty">아직 평가가 없어요.</div>') + "</div>";
    // 지난 기간
    const past = D.terms.filter((t) => t.status === "done").sort((a, b) => b.closedAt - a.closedAt);
    const hist = past.length ? '<div class="sec-title">' + PX.svg("clip") + "지난 역할 기간</div>" + '<div class="pcard paper"><table class="ptable"><thead><tr><th>이름</th><th>기간</th><th class="num">인원</th><th class="num">지급한 ' + pt + "</th><th></th></tr></thead><tbody>" +
      past.map((t) => { const res = JSON.parse(t.result || "{}"), mem = res.members || []; return "<tr><td>" + esc(t.title) + '</td><td class="small">' + esc(t.startDate || "") + " ~ " + C.dayStr(t.closedAt) + '</td><td class="num">' + mem.length + '</td><td class="num">' + C.num(mem.reduce((s, m) => s + m.base, 0)) + '</td><td><button class="pbtn sm white" data-past="' + esc(t.id) + '">자세히</button></td></tr>'; }).join("") + "</tbody></table></div>" : "";

    el.innerHTML = top + fixCard + pts + ev + hist;
    if (C.$("#fxtab")) C.$("#fxtab").onclick = async (e) => {
      const b = e.target.closest("[data-fx]"); if (!b) return;
      const r = roles.find((x) => x.id === b.dataset.fx), mine = new Set(r.fixed || []);
      const other = {}; roles.forEach((x) => { if (x.id !== r.id) (x.fixed || []).forEach((id) => (other[id] = x.name)); });
      const v = await C.modal("<h3>📌 " + esc(r.name) + ' 고정 인원</h3><p class="small">최대 ' + r.slots + "명 · 다른 역할에 고정된 학생을 고르면 이 역할로 옮겨요.</p>" +
        '<div class="pick-grid" id="fxg" style="max-height:50vh;overflow:auto">' + st.map((s) => '<div class="pick ' + (mine.has(s.id) ? "on" : "") + '" data-id="' + esc(s.id) + '"><div class="n">' + s.num + '번</div><div class="p">' + esc(s.name || "") + "</div>" + (other[s.id] ? '<div class="small">📌 ' + esc(other[s.id]) + "</div>" : "") + "</div>").join("") + "</div>" +
        '<div class="row mt"><b id="fxn"></b><span class="grow"></span><button class="pbtn white md" data-close="no">취소</button><button class="pbtn md" data-close="ok">저장</button></div>', {
        collect: (ov) => C.$$("#fxg .pick.on", ov).map((p) => p.dataset.id),
        onOpen: (ov) => { const n = () => (ov.querySelector("#fxn").textContent = C.$$("#fxg .pick.on", ov).length + " / " + r.slots + "명"); ov.querySelector("#fxg").onclick = (ev2) => { const p = ev2.target.closest(".pick"); if (!p) return; if (!p.classList.contains("on") && C.$$("#fxg .pick.on", ov).length >= r.slots) return C.toast("최대 " + r.slots + "명이에요"); p.classList.toggle("on"); n(); }; n(); } });
      if (!v) return;
      fast(ctx, "roleFixSet", { roleId: r.id, sids: v }, (D) => { D.roles.forEach((x) => { if (x.id === r.id) x.fixed = v.slice(); else x.fixed = (x.fixed || []).filter((id) => v.indexOf(id) < 0); }); }, "📌 " + r.name + " 고정 인원 " + v.length + "명");
    };

    // --- 동작
    C.$("#savePts").onclick = (e) => ctx.act(e.target, "rolePoints", { list: C.$$("#ptab tbody tr").map((tr) => ({ id: tr.dataset.id, basePt: tr.querySelector("[name=basePt]").value, dailyPt: tr.querySelector("[name=dailyPt]").value, missionPt: tr.querySelector("[name=missionPt]") ? tr.querySelector("[name=missionPt]").value : null, rule: tr.querySelector("[name=rule]").value })) }, "💰 역할별 포인트를 저장했어요");
    if (C.$("#mtab")) C.$("#mtab").onclick = (e) => {
      const b = e.target.closest("[data-mk]"); if (!b) return;
      const tr = b.closest("tr"), data = { sid: tr.dataset.sid, roleId: tr.dataset.rid };
      if (b.dataset.mk === "unblock") data.veryBad = false; else data.score = 0;
      fast(ctx, "markSet", data, (D) => { const m = (D.marks || []).find((x) => x.sid === data.sid && x.roleId === data.roleId); if (m) { if (data.veryBad === false) m.veryBad = false; if (data.score === 0) m.score = 0; } },
        b.dataset.mk === "unblock" ? "⛔를 풀었어요. 이제 지원할 수 있어요" : "평가를 0으로 돌렸어요");
    };
    const startNew = async (btn, pay) => {
      const base = pay ? pay.base : undefined;
      const v = base === undefined ? { title: C.$("#tt").value, startDate: C.$("#ts").value, endDate: C.$("#te").value }
        : await C.form("🚀 새 역할배정 시작하기", '<div class="field"><label>이름</label><input class="pinput" name="title" maxlength="30" placeholder="예) 1월 1인 1역할"></div><div class="grid2" style="gap:10px"><div class="field"><label>시작 날짜</label><input class="pinput" type="date" name="startDate" value="' + C.today() + '"></div><div class="field"><label>끝 날짜</label><input class="pinput" type="date" name="endDate"></div></div>', "지원 받기 시작");
      if (!v) return;
      ctx.act(btn, "termStart", Object.assign(v, { base: base || {}, marks: pay ? pay.marks : {} }), (r) => (r.paid.length ? "💰 " + r.paid.length + "명에게 역할 포인트 지급 · " : "") + "📢 역할 지원 받기 시작!");
    };
    if (C.$("#start")) C.$("#start").onclick = (e) => startNew(e.target);
    if (C.$("#start2")) C.$("#start2").onclick = async (e) => { const b = e.target, pay = await payout(ctx, cur, "새 역할배정 시작하기", "평가·지급하고 다음으로"); if (pay) startNew(b, pay); };
    if (C.$("#finish")) C.$("#finish").onclick = async (e) => { const b = e.target, pay = await payout(ctx, cur, "역할 완료하기", "평가·지급하고 끝내기"); if (pay) ctx.act(b, "termFinish", pay, (r) => "🏁 역할 완료! " + r.paid.length + "명에게 포인트를 지급했어요"); };
    if (C.$("#assign")) C.$("#assign").onclick = async (e) => {
      const b = e.target;
      if (!(await C.confirm("지원을 마감하고 1·2·3지망 순서로 배정할까요?\n자리보다 지원자가 많으면 추첨해요.", "배정하기"))) return;
      ctx.act(b, "termAssign", {}, (r) => {
        setTimeout(() => C.alert("🎲 배정 완료!\n" + (r.byChoice.fix ? "📌 고정 " + r.byChoice.fix + "명 · " : "") + "1지망 " + r.byChoice[1] + "명 · 2지망 " + r.byChoice[2] + "명 · 3지망 " + r.byChoice[3] + "명 · 남은 자리 " + r.byChoice[0] + "명" +
          (r.none.length ? "\n자리가 모자라 역할이 없는 학생 " + r.none.length + "명" : "") + (r.short.length ? "\n성비를 못 맞춘 자리: " + r.short.join(", ") : "") +
          (r.sure ? "\n👍👍 평가로 꼭 된 학생 " + r.sure + "명" : "") + (r.stopped ? "\n👎👎 평가로 그 역할에서 빠진 학생 " + r.stopped + "명" : "")), 300);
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
      C.modal("<h3>" + esc(t.title) + '</h3><p class="small">' + esc(t.startDate || "") + " ~ " + C.dayStr(t.closedAt) + " · 평일 " + (res.days || 0) + '일</p><div class="scroll"><table class="ptable"><thead><tr><th>학생</th><th>역할</th><th class="num">완료한 날</th><th class="num">기본</th><th>평가</th></tr></thead><tbody>' +
        (res.members || []).sort((a, b) => a.num - b.num).map((m) => "<tr><td>" + m.num + " " + esc(m.name || "") + "</td><td>" + esc(m.role) + '</td><td class="num">' + m.done + '</td><td class="num plus">+' + m.base + '</td><td>' + ({ good: "👍", bad: "👎", vbad: "⛔" }[m.mark] || "") + "</td></tr>").join("") +
        '</tbody></table></div><div class="row end mt"><button class="pbtn md" data-close="ok">닫기</button></div>', { wide: true });
    };
  }

  // 역할 완료 : 학생마다 평가(👍·👎·⛔) + 기본 포인트 확인
  async function payout(ctx, t, title, ok) {
    await ctx.refresh();
    const D = ctx.D, pt = esc(ctx.pt());
    const rows = D.assigns.slice().sort((a, b) => (ctx.stu(a.sid) || {}).num - (ctx.stu(b.sid) || {}).num).map((a) => {
      const r = D.roles.find((x) => x.id === a.roleId) || {};
      const m = D.marks.find((x) => x.sid === a.sid && x.roleId === a.roleId) || {};
      const done = t ? new Set(D.roleLogs.filter((l) => l.kind === "done" && l.termId === t.id && l.sid === a.sid).map((l) => l.date)).size : 0;
      const signs = t ? new Set(D.roleLogs.filter((l) => l.kind === "sign" && l.termId === t.id && l.roleId === a.roleId).map((l) => l.date)).size : 0;
      const stamps = t ? D.roleLogs.filter((l) => l.kind === "stamp" && l.termId === t.id && l.sid === a.sid && l.roleId === a.roleId).length : 0;
      return { a, r, m, done, signs, stamps };
    });
    const btns = '<span class="mk-pick">' + MK.map((k) => '<button type="button" class="mkb" data-v="' + k[0] + '" title="' + k[2] + '">' + k[1] + "</button>").join("") + "</span>";
    return C.modal("<h3>🏁 " + title + '</h3><p class="small">학생마다 이번 역할을 평가해요. 아이콘을 다시 누르면 지워져요. 역할을 하지 않은 학생은 기본 ' + pt + "를 0으로 바꿔요.</p>" +
      '<div class="row small mb">' + MK.map((k) => "<span>" + k[1] + " " + k[2] + "</span>").join(" · ") + "</div>" +
      '<div class="scroll" style="max-height:56vh;overflow:auto"><table class="ptable"><thead><tr><th>학생</th><th>역할</th><th class="num">완료한 날</th><th class="num">✍️ 검사</th><th class="num">🏅 임무</th><th>지금까지</th><th>평가</th><th>기본 ' + pt + "</th></tr></thead><tbody>" +
      rows.map((x) => '<tr data-sid="' + esc(x.a.sid) + '"><td>' + esc(ctx.sName(x.a.sid)) + "</td><td>" + esc(x.r.name || "") + '</td><td class="num">' + x.done + '</td><td class="num">' + x.signs + '</td><td class="num">' + (x.stamps || "-") + '</td><td style="font-size:18px">' + (markIcon(x.m) || '<span class="muted small">-</span>') + "</td><td>" + btns +
        '</td><td><input class="pinput sm bp" type="number" min="0" max="999" value="' + (x.r.basePt || 0) + '" style="width:80px"></td></tr>').join("") +
      '</tbody></table></div><p class="small">평가는 다음 역할 배정에서 그 역할에 지원했을 때 확률에 반영돼요.</p><div class="row end mt"><button class="pbtn white md" data-close="no">취소</button><button class="pbtn green md" data-close="ok">' + ok + "</button></div>", {
      wide: true,
      onOpen: (ov) => ov.addEventListener("click", (e) => {
        const b = e.target.closest(".mkb"); if (!b) return;
        const on = b.classList.contains("on");
        C.$$(".mkb", b.parentNode).forEach((x) => x.classList.remove("on"));
        if (!on) b.classList.add("on");
      }),
      collect: (ov) => {
        const base = {}, marks = {};
        C.$$("tr[data-sid]", ov).forEach((tr) => { base[tr.dataset.sid] = tr.querySelector(".bp").value; const on = tr.querySelector(".mkb.on"); if (on) marks[tr.dataset.sid] = on.dataset.v; });
        return { base, marks };
      },
    });
  }

  /* =================== 학생 : 역할 지원하기 =================== */
  async function apply(el, ctx) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let b;
    try { b = await C.S("roleBoard"); } catch (e) { return C.err(e); }
    if (b.phase !== "apply") { el.innerHTML = '<div class="empty">' + PX.svg("star") + "지금은 역할 지원 기간이 아니에요.</div>"; return; }
    const pt = esc(ctx.pt()), my = b.myApp || ["", "", ""];
    if (b.fixedRole) { el.innerHTML = '<div class="pcard lemon center"><div class="small">📌 선생님이 미리 정한 내 역할</div><h2 style="margin:6px 0">' + esc(b.fixedRole) + '</h2><p>이번에는 지원하지 않아도 돼요. 배정이 끝나면 메시지로 알려 줄게요!</p></div>'; return; }
    const no = (id) => b.blocked.indexOf(id) >= 0;
    const opt = (sel) => '<option value="">— 고르기 —</option>' + b.roles.map((r) => '<option value="' + esc(r.id) + '"' + (sel === r.id && !no(r.id) ? " selected" : "") + (no(r.id) ? " disabled" : "") + ">" + esc(r.name) + (no(r.id) ? " (지원할 수 없어요)" : "") + "</option>").join("");
    el.innerHTML = (b.term ? '<div class="pcard lemon mb center"><h2 style="margin:0">📢 ' + esc(b.term.title) + "</h2>" + (b.term.startDate || b.term.endDate ? '<div class="small mt">역할 기간 ' + esc(b.term.startDate || "") + " ~ " + esc(b.term.endDate || "") + "</div>" : "") + "</div>" : "") +
      '<div class="cards">' + b.roles.map((r, i) => '<div class="pcard ' + COLORS[i % 6] + '" data-role="' + esc(r.id) + '"' + (no(r.id) ? ' style="opacity:.55"' : "") + '><div class="row">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:48px;height:48px"') + '<h3 class="grow" style="margin:0">' + esc(r.name) + "</h3></div>" +
        (no(r.id) ? '<div class="mt"><span class="tag gray">🔒 지금은 지원할 수 없어요</span></div>' : b.perks[r.id] ? '<div class="mt"><span class="tag" style="background:#fff3b0;box-shadow:inset 0 0 0 2px var(--lemon-d)">' + (b.perks[r.id] >= 2 ? "👍👍 지원하면 꼭 돼요!" : "👍 지원하면 뽑힐 확률이 높아요") + "</span></div>" : "") +
        '<div class="mt">' + esc(r.desc || "") + '</div><div class="row mt"><span class="tag">👥 ' + (r.fixedN ? "뽑는 자리 " + r.open + "명 (고정 " + r.fixedN + "명)" : r.slots + "명") + "</span><span class=\"tag\">" + (r.fixedN && (r.male || r.female) ? "남 " + r.maleOpen + " · 여 " + r.femaleOpen : ratio(r)) + "</span></div>" +
        (r.basePt || r.dailyPt ? '<div class="row mt">' + (r.basePt ? '<span class="tag ok">기본 ' + r.basePt + " " + pt + "</span>" : "") + (r.missionPt ? '<span class="tag ok">🏅 임무 +' + r.missionPt + "</span>" : "") + (r.dailyPt ? '<span class="tag ok">하루 완료 +' + r.dailyPt + "</span>" : "") + "</div>" : "") +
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
    // 오늘 온 메시지는 색을 다르게, 지난 메시지는 그대로
    el.innerHTML = list.length ? list.map((n) => { const today = C.dayStr(n.at) === C.today(); return '<div class="pcard ' + (today ? "pink note-today" : "paper") + ' mb row" data-today="' + (today ? 1 : 0) + '">' + (today ? '<span class="tag" style="background:#fff">오늘</span>' : "") + '<span class="grow">' + esc(n.text) + '</span><span class="small muted">' + C.fmt(n.at) + "</span></div>"; }).join("")
      : '<div class="empty">' + PX.svg("letter") + "아직 메시지가 없어요.</div>";
  }

  Hub.register({ id: "roleterm", order: 26, icon: "trophy", color: "sky", title: "역할 배정",
    teacher: { title: "역할 배정", desc: "역할 포인트 · 지원 받기 · 배정 · 평가 · 역할 완료",
      badge: (ctx) => (ctx.D.phase === "apply" ? ctx.D.apps.filter((a) => ctx.stu(a.sid) && ctx.D.terms.some((t) => t.id === a.termId && t.status === "apply")).length : 0), render: teacher } });
  Hub.register({ id: "roleapply", order: 24, icon: "trophy", color: "pink", title: "역할 지원하기",
    student: { order: 3, visible: (ctx) => ctx.me.phase === "apply", desc: (ctx) => (ctx.me.applied ? "지원 완료 · 바꿀 수 있어요" : "1·2·3지망을 골라요"), badge: (ctx) => (ctx.me.applied ? 0 : "!"), render: apply } });
  Hub.register({ id: "rolelist", order: 27, icon: "clip", color: "teal", title: "우리 반 역할",
    student: { order: 6, live: true, desc: "누가 어떤 역할을 맡았는지 봐요", render: board } });
  Hub.register({ id: "inbox", order: 28, icon: "letter", color: "lemon", title: "메시지",
    student: { order: 2, live: true, desc: "선생님과 학급 허브의 알림", badge: (ctx) => ctx.me.notes.length, render: inbox } });
})();

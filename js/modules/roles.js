/* =====================================================================
   🧑‍🔧 1인 1역할
   선생님 : 역할 이름·그림·관리 화면 종류·관리 인원·성비 설정 → 배정(직접/무작위) → 기록 보기
   학생   : 역할을 맡은 학생만 '내 역할' 버튼이 보이고, 들어갈 때 자기 비밀번호를 한 번 더 눌러요.
   관리 화면 종류 : check(명단 체크) · tasks(할 일 체크) · device(기기 대여·반납)
   ===================================================================== */
(function () {
  const esc = C.esc;
  const TOOL = { check: "✔ 명단 체크", tasks: "📋 할 일 체크", device: "📱 기기 대여·반납" };
  const ICONS = { bowl: "밥그릇", milk: "우유", flask: "과학", tablet: "태블릿", clip: "클립보드", star: "별", heart: "하트", gift: "선물", letter: "편지", house: "집", gear: "톱니", coin: "동전", tv: "TV", trophy: "트로피", card: "카드" };
  const COLORS = ["lemon", "sky", "mint", "peach", "pink", "teal"];
  const G = { M: "남", F: "여" };

  const ratioText = (r) => {
    const m = r.male >= 0 ? r.male : null, f = r.female >= 0 ? r.female : null;
    if (m == null && f == null) return "성별 상관없음";
    const rest = r.slots - (m || 0) - (f || 0);
    return (m != null ? "남 " + m : "") + (m != null && f != null ? " · " : "") + (f != null ? "여 " + f : "") + (rest > 0 ? " · 상관없음 " + rest : "");
  };
  const stuChip = (s) => '<span class="tag" style="box-shadow:inset 0 0 0 2px ' + (s.gender === "F" ? "var(--pink-d)" : s.gender === "M" ? "var(--sky-d, #6aa7d8)" : "#ccc") + ';background:' + (s.gender === "F" ? "#ffe3ec" : s.gender === "M" ? "#e1f0ff" : "#f3f3f3") + '">' + s.num + " " + esc(s.name || "") + "</span>";

  /* =================== 선생님 =================== */
  function teacher(el, ctx) {
    const D = ctx.D;
    const roles = D.roles.slice().sort((a, b) => a.order - b.order);
    const asg = D.assigns;
    const st = ctx.students();
    const assigned = new Set(asg.map((a) => a.sid));
    const free = st.filter((s) => !assigned.has(s.id));
    const act = roles.filter((r) => r.active);
    const slots = act.reduce((n, r) => n + r.slots, 0);
    el.innerHTML =
      (D.phase === "apply" ? '<div class="pcard lemon mb row"><span class="grow">📢 지금은 학생들의 역할 지원을 받는 중이에요. 배정은 <b>역할 배정</b> 화면에서 해요.</span><a class="pbtn sm" href="#roleterm">역할 배정으로</a></div>' : "") +
      '<div class="row mb"><button class="pbtn white md" id="daily">📅 날짜별 수행 기록</button><button class="pbtn white md" id="signs">✍️ 검사 기록</button><button class="pbtn white md" id="rand"' + (D.phase === "apply" ? " disabled" : "") + '>🎲 바로 무작위 배정</button><button class="pbtn white md" id="add">➕ 역할 만들기</button>' +
      (roles.length ? '<button class="pbtn white md" id="clr">배정 모두 비우기</button>' : '<button class="pbtn yellow md" id="seed">기본 역할 5개 넣기</button>') + "</div>" +
      '<div class="pcard paper mb"><div>역할 자리 <b>' + slots + "</b>개 · 학생 <b>" + st.length + "</b>명 (남 " + st.filter((s) => s.gender === "M").length + " · 여 " + st.filter((s) => s.gender === "F").length +
      (st.some((s) => !s.gender) ? " · 성별 미정 " + st.filter((s) => !s.gender).length : "") + ")" + (slots < st.length ? " · 역할 없는 학생 " + (st.length - slots) + "명" : "") + "</div>" +
      (free.length ? '<div class="row mt"><span class="small">역할 없는 학생</span>' + free.map(stuChip).join("") + "</div>" : "") +
      (st.some((s) => !s.gender) ? '<p class="small mt">성비에 맞추려면 학생 계정에서 성별을 먼저 정해 주세요.</p>' : "") + "</div>" +
      '<div class="cards">' + (roles.map((r, i) => {
        const mem = asg.filter((a) => a.roleId === r.id).map((a) => ctx.stu(a.sid)).filter(Boolean);
        const m = mem.filter((s) => s.gender === "M").length, f = mem.filter((s) => s.gender === "F").length;
        const okRatio = (r.male < 0 || m >= r.male) && (r.female < 0 || f >= r.female);
        return '<div class="pcard ' + COLORS[i % COLORS.length] + '" data-id="' + esc(r.id) + '"' + (r.active ? "" : ' style="opacity:.55"') + '><div class="row">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:48px;height:48px"') +
          '<div class="grow"><h3 style="margin:0">' + esc(r.name) + '</h3><span class="tag">' + TOOL[r.tool] + "</span>" + (r.active ? "" : ' <span class="tag gray">쉬는 중</span>') + "</div></div>" +
          '<div class="mt">' + esc(r.desc || "") + '</div><div class="mt small">관리 ' + r.slots + "명 · " + ratioText(r) + "</div>" +
          '<div class="row mt">' + (mem.map(stuChip).join("") || '<span class="muted">아직 없어요</span>') + "</div>" +
          '<div class="mt"><span class="tag ' + (mem.length === r.slots && okRatio ? "ok" : "warn") + '" style="box-shadow:inset 0 0 0 2px rgba(0,0,0,.18)">' + mem.length + "/" + r.slots + "명" + (okRatio ? "" : " · 성비 확인") + "</span></div>" +
          '<div class="row mt"><button class="pbtn sm" data-a="who">👥 사람 정하기</button><button class="pbtn sm white" data-a="edit">⚙️ 설정</button><button class="pbtn sm white" data-a="log">📋 기록</button></div></div>';
      }).join("") || '<div class="empty" style="grid-column:1/-1">' + PX.svg("star") + "아직 역할이 없어요.</div>") + "</div>";
    C.$("#add").onclick = () => edit(ctx, null);
    C.$("#daily").onclick = () => daily(ctx);
    C.$("#signs").onclick = () => signBoard(ctx);
    if (C.$("#seed")) C.$("#seed").onclick = (e) => ctx.act(e.target, "rolesSeed", {}, (r) => "역할 " + r.added + "개를 넣었어요");
    if (C.$("#clr")) C.$("#clr").onclick = async (e) => { const b = e.target; if (await C.confirm("모든 역할 배정을 비울까요?", "비우기", true)) ctx.act(b, "assignClear", {}, "비웠어요"); };
    C.$("#rand").onclick = async (e) => {
      const b = e.target;
      if (asg.length && !(await C.confirm("지금 배정을 모두 바꾸고, 성비와 인원에 맞춰 무작위로 다시 정할까요?\n(바로 전에 하던 역할은 되도록 피해요)", "무작위 배정"))) return;
      ctx.act(b, "assignRandom", {}, (r) => { if (r.short.length) setTimeout(() => C.alert("성별 인원이 모자라 못 채운 자리가 있어요:\n" + r.short.join(", ")), 300); return "🎲 " + r.assigned + "명 배정!"; });
    };
    el.onclick = async (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const r = D.roles.find((x) => x.id === b.closest("[data-id]").dataset.id);
      if (b.dataset.a === "who") pickPeople(ctx, r);
      else if (b.dataset.a === "edit") edit(ctx, r);
      else if (b.dataset.a === "log") logs(ctx, r);
    };
  }

  async function edit(ctx, r) {
    r = r || { name: "", icon: "star", tool: "check", label: "", items: [], devices: 28, slots: 2, male: -1, female: -1, desc: "", active: true };
    const v = await C.modal("<h3>" + (r.id ? "역할 설정" : "새 역할") + '</h3><div class="grid2" style="gap:10px">' +
      '<div class="field"><label>역할 이름</label><input class="pinput" name="name" maxlength="12" value="' + esc(r.name) + '" placeholder="예) 우유당번"></div>' +
      '<div class="field"><label>그림</label><select class="pinput" name="icon">' + Object.keys(ICONS).map((k) => '<option value="' + k + '"' + (r.icon === k ? " selected" : "") + ">" + ICONS[k] + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>관리 인원</label><input class="pinput" name="slots" type="number" min="1" max="10" value="' + r.slots + '"></div>' +
      '<div class="field"><label>관리 화면 종류</label><select class="pinput" name="tool">' + Object.keys(TOOL).map((k) => '<option value="' + k + '"' + (r.tool === k ? " selected" : "") + ">" + TOOL[k] + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>남학생 몇 명 (비우면 상관없음)</label><input class="pinput" name="male" type="number" min="0" max="10" value="' + (r.male >= 0 ? r.male : "") + '"></div>' +
      '<div class="field"><label>여학생 몇 명 (비우면 상관없음)</label><input class="pinput" name="female" type="number" min="0" max="10" value="' + (r.female >= 0 ? r.female : "") + '"></div></div>' +
      '<div class="field"><label>하는 일 (학생에게 보여요)</label><input class="pinput" name="desc" maxlength="60" value="' + esc(r.desc) + '"></div>' +
      '<div class="field" data-for="check tasks"><label>명단 체크 이름 (예: 우유, 과제, 배식 받은 친구)</label><input class="pinput" name="label" maxlength="10" value="' + esc(r.label || "") + '" placeholder="예) 우유, 과제"></div>' +
      '<div class="field" data-for="tasks"><label>할 일 목록 (한 줄에 하나씩)</label><textarea class="pinput" name="items" style="min-height:96px">' + esc((r.items || []).join("\n")) + "</textarea></div>" +
      '<div class="field"><label>✍️ 선생님께 검사받는 때 (학생 화면에 안내 · 비우면 아무 때나)</label><input class="pinput" name="signWhen" maxlength="12" value="' + esc(r.id ? r.signWhen || "" : "") + '" placeholder="예) 오후, 점심시간 끝나고"></div>' +
      '<div class="field" data-for="check tasks"><label>👥 명단 체크 대상 (누를 친구만 남겨요 · 모두 고르면 반 전체)</label><div class="row small"><button type="button" class="pbtn sm white" data-ro="1">모두</button><button type="button" class="pbtn sm white" data-ro="0">해제</button><span id="roN"></span></div>' +
      '<div class="pick-grid mt" id="roG" style="max-height:220px;overflow:auto">' + ctx.students().map((s) => '<div class="pick rpick ' + (!(r.roster || []).length || r.roster.indexOf(s.id) >= 0 ? "on" : "") + '" data-id="' + esc(s.id) + '"><div class="n">' + s.num + '번</div><div class="p">' + esc(s.name || "") + "</div></div>").join("") + "</div></div>" +
      '<div class="field" data-for="device"><label>기기 수 (1번부터)</label><input class="pinput" name="devices" type="number" min="1" max="60" value="' + (r.devices || 28) + '"></div>' +
      '<label class="check"><input type="checkbox" name="active" ' + (r.active !== false ? "checked" : "") + "> 사용하기</label>" +
      '<div class="row mt">' + (r.id ? '<button class="pbtn sm red" data-close="del">역할 삭제</button>' : "") + '<span class="grow"></span><button class="pbtn white md" data-close="no">취소</button><button class="pbtn md" data-close="ok">저장</button></div>', {
      wide: true,
      collect: (ov) => {
        const o = {}; C.$$("[name]", ov).forEach((x) => (o[x.name] = x.type === "checkbox" ? x.checked : x.value));
        const all = C.$$(".rpick", ov), on = all.filter((p) => p.classList.contains("on")).map((p) => p.dataset.id);
        o.roster = on.length === all.length ? [] : on; // (모두면 반 전체 → 새로 온 친구도 자동으로)
        return o;
      },
      onOpen: (ov, close) => {
        const roN = () => { const n = C.$$(".rpick.on", ov).length, a = C.$$(".rpick", ov).length; ov.querySelector("#roN").textContent = n === a ? "반 전체 " + a + "명" : n + " / " + a + "명"; };
        ov.querySelector("#roG").onclick = (e) => { const p = e.target.closest(".rpick"); if (p) { p.classList.toggle("on"); roN(); } };
        C.$$("[data-ro]", ov).forEach((b) => (b.onclick = () => { C.$$(".rpick", ov).forEach((p) => p.classList.toggle("on", b.dataset.ro === "1")); roN(); }));
        roN();
        const sync = () => { const t = ov.querySelector("[name=tool]").value; C.$$("[data-for]", ov).forEach((f) => (f.hidden = f.dataset.for.split(" ").indexOf(t) < 0)); };
        ov.querySelector("[name=tool]").onchange = sync; sync();
        const del = ov.querySelector('[data-close="del"]');
        if (del) del.onclick = async (e) => { e.stopPropagation(); close(null); if (await C.confirm("'" + esc(r.name) + "' 역할을 삭제할까요? (배정도 함께 지워져요. 기록은 남아요)", "삭제", true)) ctx.act(null, "roleDelete", { id: r.id }, "삭제했어요"); };
      },
    });
    if (!v) return;
    v.items = v.items.split("\n");
    ctx.act(null, "roleEdit", { role: Object.assign({ id: r.id }, v) }, "저장했어요");
  }

  async function pickPeople(ctx, r) {
    await ctx.refresh();
    const asg = ctx.D.assigns, cur = asg.filter((a) => a.roleId === r.id).map((a) => a.sid);
    const other = {};
    asg.forEach((a) => { if (a.roleId !== r.id) { const ro = ctx.D.roles.find((x) => x.id === a.roleId); other[a.sid] = ro ? ro.name : ""; } });
    const v = await C.modal("<h3>" + esc(r.name) + " · 관리 " + r.slots + "명 (" + ratioText(r) + ')</h3><p class="small">다른 역할이 있는 학생을 고르면 그 역할에서 빠져요. (1인 1역할)</p><div class="pick-grid">' +
      ctx.students().map((s) => '<div class="pick ' + (cur.indexOf(s.id) >= 0 ? "on" : "") + '" data-id="' + esc(s.id) + '">' + PX.svg(s.avatar === "girl" ? "girl" : "boy") + '<div class="n">' + s.num + " " + esc(s.name || "") + '</div><div class="p">' +
        (G[s.gender] || "-") + (other[s.id] ? " · " + esc(other[s.id]) : "") + "</div></div>").join("") +
      '</div><div class="row mt"><b class="grow" id="cnt"></b><button class="pbtn white md" data-close="no">취소</button><button class="pbtn md" data-close="ok">저장</button></div>', {
      wide: true,
      collect: (ov) => C.$$(".pick.on", ov).map((p) => p.dataset.id),
      onOpen: (ov) => {
        const upd = () => {
          const ids = C.$$(".pick.on", ov).map((p) => p.dataset.id), ss = ids.map(ctx.stu);
          const m = ss.filter((s) => s.gender === "M").length, f = ss.filter((s) => s.gender === "F").length;
          ov.querySelector("#cnt").textContent = ids.length + "/" + r.slots + "명 · 남 " + m + (r.male >= 0 ? "/" + r.male : "") + " · 여 " + f + (r.female >= 0 ? "/" + r.female : "");
        };
        upd();
        ov.addEventListener("click", (e) => { const p = e.target.closest(".pick"); if (p) { p.classList.toggle("on"); upd(); } });
      },
    });
    if (!v) return;
    if (v.length > r.slots && !(await C.confirm("관리 인원(" + r.slots + "명)보다 많아요. 그래도 저장할까요?", "저장"))) return;
    ctx.act(null, "assignSet", { roleId: r.id, sids: v }, "👥 배정했어요");
  }

  async function logs(ctx, r) {
    await ctx.refresh(); // 학생들이 방금 저장한 기록까지 보이게
    r = ctx.D.roles.find((x) => x.id === r.id) || r;
    const L = ctx.D.roleLogs.filter((l) => l.roleId === r.id && l.kind !== "done" && l.kind !== "sign").sort((a, b) => b.at - a.at);
    let body = "";
    if (r.tool === "check") {
      const byDate = {};
      L.forEach((l) => { if (!byDate[l.date]) byDate[l.date] = Object.assign({ by: l.sid, at: l.at }, JSON.parse(l.data || "{}")); });
      const dates = Object.keys(byDate).sort().slice(-14);
      const st = ctx.students();
      body = dates.length ? '<div class="scroll"><table class="ptable"><thead><tr><th>번호</th><th>이름</th>' + dates.map((d) => "<th>" + Number(d.slice(5, 7)) + "/" + Number(d.slice(8)) + "</th>").join("") + '<th class="num">비율</th></tr></thead><tbody>' +
        st.map((s) => { let o = 0, x = 0; const cells = dates.map((d) => { const v = byDate[d]; if ((v.checked || []).indexOf(s.id) >= 0) { o++; return '<td class="plus">O</td>'; } if ((v.unchecked || []).indexOf(s.id) >= 0) { x++; return '<td class="minus">X</td>'; } return "<td></td>"; }).join("");
          return "<tr><td>" + s.num + "</td><td>" + esc(s.name || "") + "</td>" + cells + '<td class="num">' + (o + x ? Math.round((o * 100) / (o + x)) + "%" : "-") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<p class="small">최근 14일 · 같은 날 여러 번 저장하면 마지막 기록을 써요.</p>' : '<div class="empty">아직 기록이 없어요.</div>';
    } else if (r.tool === "tasks") {
      body = L.length ? '<div class="scroll"><table class="ptable"><thead><tr><th>날짜</th><th>한 사람</th><th>한 일</th></tr></thead><tbody>' + L.slice(0, 40).map((l) => { const d = JSON.parse(l.data || "{}");
        return "<tr><td>" + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + "</td><td>" + (d.items || []).map((t, i) => '<span class="tag ' + ((d.done || []).indexOf(i) >= 0 ? "ok" : "gray") + '">' + ((d.done || []).indexOf(i) >= 0 ? "✔ " : "") + esc(t) + "</span>").join(" ") +
          (d.checked && d.checked.length ? '<div class="small mt">' + esc(d.label || "확인한 친구") + " " + d.checked.length + "명: " + d.checked.map((id) => esc(ctx.sName(id))).join(", ") + "</div>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>"
        : '<div class="empty">아직 기록이 없어요.</div>';
    } else {
      const devs = ctx.D.devices.filter((d) => d.roleId === r.id).sort((a, b) => a.no - b.no);
      body = '<h3>지금 상태 · 대여 ' + devs.filter((d) => d.holder).length + "/" + devs.length + '</h3><div class="row">' + devs.map((d) => '<span class="tag ' + (d.holder ? "warn" : "ok") + '">' + d.no + "번 " + (d.holder ? esc(ctx.sName(d.holder)) : "보관") + "</span>").join("") + "</div>" +
        '<h3 class="mt">최근 기록</h3><div class="scroll"><table class="ptable"><thead><tr><th>시간</th><th>관리자</th><th>내용</th></tr></thead><tbody>' + (L.slice(0, 40).map((l) => { const d = JSON.parse(l.data || "{}");
          return "<tr><td>" + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + "</td><td>" + d.no + "번 " + (d.action === "out" ? "대여 → " + esc(ctx.sName(d.to)) : "반납 ← " + esc(ctx.sName(d.from))) + "</td></tr>"; }).join("") || '<tr><td colspan="3" class="muted center">없어요</td></tr>') + "</tbody></table></div>";
    }
    C.modal("<h3>" + esc(r.name) + " 기록</h3>" + body + '<div class="row end mt"><button class="pbtn md" data-close="ok">닫기</button></div>', { wide: true });
  }

  // ✍️ 검사 기록 : 역할 기간 동안 날마다 선생님 검사를 받았는지 (평가 참고용)
  async function signBoard(ctx, mode) {
    await ctx.refresh();
    const D = ctx.D, roles = D.roles.filter((r) => r.active).sort((a, b) => a.order - b.order);
    const term = (D.terms || []).filter((t) => t.status !== "done").sort((a, b) => b.createdAt - a.createdAt)[0] || (D.terms || []).slice().sort((a, b) => b.createdAt - a.createdAt)[0];
    const today = C.today ? C.today() : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const useTerm = mode !== "2w" && term && term.startDate;
    const from = useTerm ? term.startDate : new Date(Date.now() + 9 * 3600e3 - 13 * 864e5).toISOString().slice(0, 10);
    const to = useTerm && term.status === "done" && term.closedAt ? new Date(term.closedAt + 9 * 3600e3).toISOString().slice(0, 10) : today;
    const L = D.roleLogs.filter((l) => l.date >= from && l.date <= to);
    // 날짜 : 평일 + 기록이 있는 날
    const dset = new Set(L.map((l) => l.date));
    for (let t = new Date(from + "T12:00:00Z"); t.toISOString().slice(0, 10) <= to; t = new Date(t.getTime() + 864e5)) { const w = t.getUTCDay(); if (w > 0 && w < 6) dset.add(t.toISOString().slice(0, 10)); }
    const dates = Array.from(dset).sort().slice(-25);
    const signed = (rid, d) => L.find((l) => l.kind === "sign" && l.roleId === rid && l.date === d);
    const worked = (rid, d) => L.some((l) => l.roleId === rid && l.date === d && l.kind !== "sign");
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const bar = (p) => '<span style="display:inline-block;width:60px;height:10px;border:2px solid #4a3216;vertical-align:middle;background:linear-gradient(90deg,#7cc576 ' + p + '%,#fff ' + p + '%)"></span> ' + p + "%";
    const wd = (d) => d.slice(5).replace("-", "/") + "<br>" + "일월화수목금토"[new Date(d + "T12:00:00Z").getUTCDay()];
    const mem = (rid) => D.assigns.filter((a) => a.roleId === rid).map((a) => ctx.stu(a.sid)).filter(Boolean);
    const roleRows = roles.map((r) => {
      const n = dates.filter((d) => signed(r.id, d)).length;
      return "<tr><td><b>" + esc(r.name) + '</b><div class="small">' + mem(r.id).map((s) => s.num + " " + esc(s.name || "")).join(", ") + (r.signWhen ? " · 📌" + esc(r.signWhen) : "") + "</div></td>" +
        dates.map((d) => { const sg = signed(r.id, d); return sg ? '<td class="center plus" title="' + C.fmt(sg.at) + " · " + esc(ctx.sName(sg.sid)) + '">✍️</td>' : worked(r.id, d) ? '<td class="center" title="기록은 있지만 검사 안 받음">📝</td>' : '<td class="center muted">·</td>'; }).join("") +
        '<td class="num"><b>' + n + "</b>/" + dates.length + "</td></tr>";
    }).join("");
    // 학생별 : 역할 검사(그 역할 모두에게) · 내가 완료 누른 날
    const stuRows = D.assigns.slice().sort((a, b) => ((ctx.stu(a.sid) || {}).num || 0) - ((ctx.stu(b.sid) || {}).num || 0)).map((a) => {
      const r = D.roles.find((x) => x.id === a.roleId); if (!r || !ctx.stu(a.sid)) return "";
      const sg = dates.filter((d) => signed(r.id, d)).length, mine = dates.filter((d) => signed(r.id, d) && signed(r.id, d).sid === a.sid).length;
      const dn = new Set(L.filter((l) => l.kind === "done" && l.sid === a.sid && l.roleId === r.id).map((l) => l.date)).size;
      return "<tr><td>" + esc(ctx.sName(a.sid)) + "</td><td>" + esc(r.name) + '</td><td>' + bar(pct(sg, dates.length)) + ' <span class="small">(' + sg + "일 · 직접 " + mine + '번)</span></td><td class="num">' + dn + "일</td></tr>";
    }).join("");
    const v = await C.modal('<h3>✍️ 선생님 검사 기록</h3><div class="row mb"><span class="grow small">' + (useTerm ? "📌 " + esc(term.title) + " (" + from.slice(5).replace("-", "/") + " ~ " + to.slice(5).replace("-", "/") + ")" : "최근 2주 (" + from.slice(5).replace("-", "/") + " ~ " + to.slice(5).replace("-", "/") + ")") +
      ' · ✍️ 검사 받음 · 📝 기록만 있음 · · 없음</span>' + (term ? '<button class="pbtn sm white" data-mode="' + (useTerm ? "2w" : "term") + '">' + (useTerm ? "최근 2주 보기" : "역할 기간으로 보기") + "</button>" : "") + "</div>" +
      (roles.length ? '<div class="scroll" style="max-height:38vh;overflow:auto"><table class="ptable"><thead><tr><th>역할</th>' + dates.map((d) => '<th class="center small">' + wd(d) + "</th>").join("") + '<th class="num">검사</th></tr></thead><tbody>' + roleRows + "</tbody></table></div>" : '<div class="empty">역할이 없어요.</div>') +
      '<h3 class="mt">👤 학생별 (평가 참고)</h3><div class="scroll" style="max-height:30vh;overflow:auto"><table class="ptable"><thead><tr><th>학생</th><th>역할</th><th>검사 받은 날</th><th class="num">완료 누른 날</th></tr></thead><tbody>' +
      (stuRows || '<tr><td colspan="4" class="muted center">배정된 학생이 없어요</td></tr>') + "</tbody></table></div>" +
      '<div class="row end mt"><button class="pbtn md" data-close="no">닫기</button></div>', {
      wide: true, onOpen: (ov, close) => ov.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) close({ mode: b.dataset.mode }); }) });
    if (v && v.mode) signBoard(ctx, v.mode);
  }
  // 📅 날짜별 수행 기록 : 매일 새로 시작하고, 그날 마지막 기록이 남아요
  async function daily(ctx, pick) {
    await ctx.refresh();
    const D = ctx.D, roles = D.roles.filter((r) => r.active).sort((a, b) => a.order - b.order);
    const logs = D.roleLogs;
    const dates = Array.from(new Set(logs.map((l) => l.date))).sort().reverse().slice(0, 60);
    const cell = (d, r) => {
      const L = logs.filter((l) => l.date === d && l.roleId === r.id), done = L.filter((l) => l.kind === "done"), sg = L.some((l) => l.kind === "sign");
      if (!L.length) return '<td class="muted center">-</td>';
      return '<td class="center"><button class="chip" data-d="' + d + '" data-r="' + esc(r.id) + '">' + (sg ? "✍️ " : "") + (done.length ? "✅ " + done.length + "명 완료" : "📝 기록") + "</button></td>";
    };
    const v = await C.modal('<h3>📅 날짜별 수행 기록</h3><p class="small">학생 역할 화면은 매일 새로 시작해요. 날짜를 눌러 그날 기록을 봐요.</p>' + (dates.length ? '<div class="scroll" style="max-height:60vh;overflow:auto"><table class="ptable"><thead><tr><th>날짜</th>' + roles.map((r) => "<th>" + esc(r.name) + "</th>").join("") + "</tr></thead><tbody>" +
      dates.map((d) => "<tr><td>" + d.slice(5).replace("-", "/") + " (" + "일월화수목금토"[new Date(d + "T12:00:00Z").getUTCDay()] + ")</td>" + roles.map((r) => cell(d, r)).join("") + "</tr>").join("") + "</tbody></table></div>" : '<div class="empty">아직 기록이 없어요.</div>') +
      '<div class="row end mt"><button class="pbtn md" data-close="ok">닫기</button></div>', {
      wide: true,
      onOpen: (ov, close) => ov.addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (b) close({ d: b.dataset.d, r: b.dataset.r }); }),
    });
    if (v && v.d) dayDetail(ctx, v.d, v.r);
  }
  async function dayDetail(ctx, date, roleId) {
    const D = ctx.D, r = D.roles.find((x) => x.id === roleId);
    const L = D.roleLogs.filter((l) => l.date === date && l.roleId === roleId).sort((a, b) => a.at - b.at);
    const done = L.filter((l) => l.kind === "done"), data = L.filter((l) => l.kind !== "done" && l.kind !== "sign"), sg = L.find((l) => l.kind === "sign");
    const last = data.length ? JSON.parse(data[data.length - 1].data || "{}") : null;
    const names = (ids) => (ids || []).map((id) => '<span class="tag">' + esc(ctx.sName(id)) + "</span>").join(" ") || '<span class="muted">없음</span>';
    let body = '<div class="pcard ' + (sg ? "mint" : "pink") + ' mb">' + (sg ? "✍️ 선생님 검사 완료 · " + C.fmt(sg.at).split(" ")[1] + " (" + esc(ctx.sName(sg.sid)) + ")" : "✍️ 선생님 검사를 받지 않았어요") + "</div>" + '<h3>✅ 완료한 학생</h3><div class="row">' + (done.map((l) => '<span class="tag ok">' + esc(ctx.sName(l.sid)) + " · " + C.fmt(l.at).split(" ")[1] + (JSON.parse(l.data || "{}").pts ? " · +" + JSON.parse(l.data).pts : "") + "</span>").join("") || '<span class="muted">없음</span>') + "</div>";
    if (r.tool === "check" && last) body += "<h3 class=\"mt\">✔ " + esc(last.label || r.label) + " O (" + (last.checked || []).length + '명)</h3><div class="row">' + names(last.checked) + '</div><h3 class="mt">X (' + (last.unchecked || []).length + '명)</h3><div class="row">' + names(last.unchecked) + "</div>";
    if (r.tool === "tasks" && last) body += '<h3 class="mt">📋 할 일</h3><div class="row">' + (last.items || []).map((t, i) => '<span class="tag ' + ((last.done || []).indexOf(i) >= 0 ? "ok" : "gray") + '">' + ((last.done || []).indexOf(i) >= 0 ? "✔ " : "✗ ") + esc(t) + "</span>").join("") + "</div>" +
      '<h3 class="mt">👥 ' + esc(last.label || "확인한 친구") + " (" + (last.checked || []).length + '명)</h3><div class="row">' + names(last.checked) + "</div>";
    if (r.tool === "device") body += '<h3 class="mt">📱 대여·반납</h3>' + (data.map((l) => { const x = JSON.parse(l.data || "{}"); return '<div class="small">' + C.fmt(l.at).split(" ")[1] + " · " + x.no + "번 " + (x.action === "out" ? "대여 → " + esc(ctx.sName(x.to)) : "반납 ← " + esc(ctx.sName(x.from))) + " (" + esc(ctx.sName(l.sid)) + ")</div>"; }).join("") || '<span class="muted">없음</span>');
    if (data.length) body += '<p class="small mt">저장 ' + data.length + "번 · 마지막 " + C.fmt(data[data.length - 1].at).split(" ")[1] + " (" + esc(ctx.sName(data[data.length - 1].sid)) + ")</p>";
    const back = await C.modal("<h3>" + esc(r.name) + " · " + date + "</h3>" + body + '<div class="row end mt"><button class="pbtn white md" data-close="ok">← 날짜 목록</button><button class="pbtn md" data-close="no">닫기</button></div>', { wide: true });
    if (back) daily(ctx);
  }

  /* =================== 학생 : 내 역할 =================== */
  const sess = {}; // roleId → {rtok, exp} (이 화면을 떠나면 지워져요)
  window.addEventListener("hashchange", () => { if (location.hash !== "#myrole") Object.keys(sess).forEach((k) => delete sess[k]); });
  let pickedRole = null;

  function student(el, ctx) {
    const roles = ctx.me.roles;
    if (!roles.length) { el.innerHTML = '<div class="empty">' + PX.svg("star") + "지금은 맡은 역할이 없어요.</div>"; return; }
    if (!pickedRole || !roles.some((r) => r.id === pickedRole)) pickedRole = roles.length === 1 ? roles[0].id : null;
    if (!pickedRole) {
      el.innerHTML = '<div class="cards tiles">' + roles.map((r, i) => '<a class="pcard tile ' + COLORS[i % COLORS.length] + '" data-r="' + esc(r.id) + '">' + PX.svg(r.icon || "star") + "<span>" + esc(r.name) + '</span><span class="sub">' + esc(r.desc || "") + "</span></a>").join("") + "</div>";
      el.onclick = (e) => { const t = e.target.closest("[data-r]"); if (t) { pickedRole = t.dataset.r; student(el, ctx); } };
      return;
    }
    const r = roles.find((x) => x.id === pickedRole);
    const s = sess[r.id];
    if (!s || s.exp < Date.now()) return askPw(el, ctx, r);
    loadTool(el, ctx, r);
  }

  function askPw(el, ctx, r) {
    el.innerHTML = '<div class="pcard lemon center" style="max-width:440px;margin:0 auto">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:72px;height:72px"') +
      "<h2>" + esc(r.name) + '</h2><p>관리 화면에 들어가려면<br>내 비밀번호를 눌러 주세요.</p><input class="pinput big-pin" id="rp" type="password" maxlength="12" autocomplete="current-password">' +
      '<div class="err" id="re"></div><button class="pbtn lg full" id="rgo">들어가기</button>' + (ctx.me.roles.length > 1 ? '<button class="pbtn white md mt" id="rback">다른 역할 고르기</button>' : "") + "</div>";
    const go = () => C.busy(C.$("#rgo"), async () => {
      try {
        const x = await C.S("roleEnter", { roleId: r.id, pw: C.$("#rp").value });
        sess[r.id] = { rtok: x.rtok, exp: x.exp - 30000 };
        loadTool(el, ctx, r);
      } catch (e) { C.$("#re").textContent = e.message; C.$("#rp").value = ""; C.$("#rp").focus(); }
    });
    C.$("#rgo").onclick = go;
    C.$("#rp").onkeydown = (e) => { if (e.key === "Enter") go(); };
    if (C.$("#rback")) C.$("#rback").onclick = () => { pickedRole = null; student(el, ctx); };
    C.$("#rp").focus();
  }

  let saveQ = Promise.resolve(); // (저장 순서 지키기)
  async function call(el, ctx, r, action, data) {
    try { return await C.S(action, Object.assign({ roleId: r.id, rtok: sess[r.id].rtok }, data || {})); }
    catch (e) {
      if (e.code === "ROLE_PW" || e.code === "NOT_MINE") { delete sess[r.id]; if (e.code === "NOT_MINE") { await ctx.reload(); return ctx.render(); } askPw(el, ctx, r); }
      throw e;
    }
  }

  // 명단 체크 칸 (번호 + 이름)
  const rosterBox = (d, label, prev) => '<div class="row"><b class="grow">✔ ' + esc(label) + ' — 해당 친구를 눌러요</b><button class="pbtn sm white" data-all="1">모두</button><button class="pbtn sm white" data-all="0">해제</button></div>' +
    '<div class="pick-grid mt" id="cg">' + d.roster.map((s) => '<div class="pick ' + (prev.indexOf(s.id) >= 0 ? "on" : "") + '" data-id="' + esc(s.id) + '"><div class="n">' + s.num + '번</div><div class="p">' + esc(s.name || "") + "</div></div>").join("") + "</div>" +
    '<div class="mt"><b id="cc"></b></div>';
  const bindRoster = (el, d) => {
    const cnt = () => (C.$("#cc").textContent = C.$$("#cg .pick.on").length + " / " + d.roster.length + "명");
    cnt();
    C.$("#cg").onclick = (e) => { const p = e.target.closest(".pick"); if (p) { p.classList.toggle("on"); cnt(); } };
    C.$$("[data-all]").forEach((b) => (b.onclick = () => { C.$$("#cg .pick").forEach((p) => p.classList.toggle("on", b.dataset.all === "1")); cnt(); }));
  };
  // 아래 버튼 : 저장 / 오늘 역할 완료하기
  const footer = (d, saveBtn) => '<div class="row mt" style="justify-content:flex-end">' + (saveBtn ? '<button class="pbtn white lg" id="save">💾 저장</button>' : "") +
    (d.doneMe ? '<span class="tag ok" style="font-size:15px;padding:10px 14px">🎉 오늘 역할 완료!</span>' : '<button class="pbtn green lg" id="done">✅ 오늘 역할 완료하기' + (d.role.dailyPt ? " (+" + d.role.dailyPt + ")" : "") + "</button>") + "</div>" + signBox(d);
  // ✍️ 선생님께 검사받기 (하루 한 번, 선생님 비밀번호로 서명)
  const signBox = (d) => '<div class="pcard ' + (d.sign ? "mint" : "sky") + ' mt row" id="signBox">' +
    (d.sign ? '<b class="grow">✍️ 오늘 선생님 검사 완료!</b><span class="tag ok">' + C.fmt(d.sign.at).split(" ")[1] + (d.sign.by ? " · " + esc(d.sign.by) : "") + "</span>"
      : '<span class="grow"><b>✍️ 선생님께 검사받기</b><br><span class="small">' + (d.role.signWhen ? "📌 " + esc(d.role.signWhen) + "에 " : "오늘 할 일을 마치면 ") + "선생님께 보여 드리고 서명을 받아요.</span></span>" +
        '<button class="pbtn yellow lg" id="signBtn">✍️ 검사받기</button>') + "</div>";

  async function loadTool(el, ctx, r) {
    el.innerHTML = '<div class="empty">불러오는 중… ⏳</div>';
    let d;
    try { d = await call(el, ctx, r, "roleData"); } catch (e) { if (e.code !== "ROLE_PW") C.err(e); return; }
    const pt = esc(ctx.pt()), R = d.role;
    const head = '<div class="row mb">' + PX.svg(r.icon || "star").replace("<svg", '<svg style="width:48px;height:48px"') + '<div class="grow"><h2 style="margin:0">' + esc(R.name) + '</h2><div class="small">' + esc(R.desc || "") + "</div></div>" +
      '<span class="tag">' + esc(d.today.slice(5).replace("-", "월 ")) + "일</span>" + '<span class="tag ok" id="savedTag"' + (d.lastAt ? "" : " hidden") + ">" + (d.lastAt ? C.fmt(d.lastAt).split(" ")[1] + " 저장됨" : "") + "</span>" + "</div>" +
      // 포인트 규칙 (선생님이 적은 글)
      (R.basePt || R.dailyPt || R.rule ? '<div class="pcard lemon mb" id="rule"><div class="row"><b class="grow">💰 역할 포인트</b>' + (R.basePt ? '<span class="tag ok">기간 끝 기본 ' + R.basePt + " " + pt + "</span>" : "") + (R.dailyPt ? '<span class="tag ok">하루 완료 +' + R.dailyPt + " " + pt + "</span>" : "") + "</div>" +
        (R.rule ? '<div class="mt" style="line-height:1.7">' + esc(R.rule).replace(/\n/g, "<br>") + "</div>" : "") + "</div>" : "") +
      (d.doneBy.length ? '<p class="small">오늘 완료: ' + d.doneBy.map(esc).join(", ") + "</p>" : "");
    const finish = async (btn, data) => C.busy(btn, async () => {
      const res = await call(el, ctx, r, "roleSave", Object.assign({}, data, { complete: true }));
      C.toast(res.message, "ok"); await ctx.reload(); loadTool(el, ctx, r);
    });
    // ⚡ 저장은 기다리지 않아요 (고른 화면이 이미 그대로라서) — 실패하면 알려 주고 다시 불러와요
    const save = (btn, data) => {
      const tag = C.$("#savedTag"); if (tag) { tag.hidden = false; tag.className = "tag warn"; tag.textContent = "저장 중…"; }
      saveQ = saveQ.then(() => call(el, ctx, r, "roleSave", data)).then((res) => {
        const g = C.$("#savedTag"); if (g) { g.className = "tag ok"; g.textContent = C.fmt(Date.now()).split(" ")[1] + " 저장됨"; }
        C.toast("✅ " + ((res && res.message) || "저장했어요"), "ok");
      }).catch((x) => { C.err(x); loadTool(el, ctx, r); });
    };
    if (R.tool === "check") {
      el.innerHTML = head + '<div class="pcard paper">' + rosterBox(d, R.label, d.last ? d.last.checked || [] : []) + footer(d, true) + "</div>";
      bindRoster(el, d);
      const data = () => ({ checked: C.$$("#cg .pick.on").map((p) => p.dataset.id) });
      C.$("#save").onclick = (e) => save(e.target, data());
      if (C.$("#done")) C.$("#done").onclick = (e) => finish(e.target, data());
    } else if (R.tool === "tasks") {
      const prev = d.last ? d.last.done || [] : [];
      el.innerHTML = head + '<div class="pcard paper"><h3>📋 오늘 할 일</h3><div id="tl">' + R.items.map((t, i) => '<label class="pick ' + (prev.indexOf(i) >= 0 ? "on" : "") + '" data-i="' + i + '" style="display:block;text-align:left;margin-bottom:10px;padding:14px 16px;font-size:15px">' + esc(t) + "</label>").join("") + "</div>" +
        '<h3 class="mt">👥 대상 친구</h3>' + rosterBox(d, R.label || "확인한 친구", d.last ? d.last.checked || [] : []) + footer(d, true) + "</div>";
      bindRoster(el, d);
      C.$("#tl").onclick = (e) => { const p = e.target.closest("[data-i]"); if (p) p.classList.toggle("on"); };
      const data = () => ({ done: C.$$("#tl [data-i].on").map((p) => +p.dataset.i), checked: C.$$("#cg .pick.on").map((p) => p.dataset.id) });
      C.$("#save").onclick = (e) => save(e.target, data());
      if (C.$("#done")) C.$("#done").onclick = (e) => finish(e.target, data());
    } else {
      const name = (id) => { const s = d.roster.find((x) => x.id === id); return s ? s.num + "번 " + (s.name || "") : ""; };
      el.innerHTML = head + '<div class="pcard paper"><div class="row"><b class="grow">📱 대여 ' + d.devices.filter((x) => x.holder).length + " / " + d.devices.length + '</b><span class="small">기기를 누르면 빌려주거나 돌려받아요</span></div>' +
        '<div class="pick-grid mt" id="dg">' + d.devices.map((x) => '<div class="pick ' + (x.holder ? "on" : "") + '" data-no="' + x.no + '">' + PX.svg("tablet") + '<div class="n">' + x.no + '번</div><div class="p">' + (x.holder ? esc(name(x.holder)) : "보관 중") + "</div></div>").join("") + "</div>" + footer(d, false) + "</div>" +
        (d.recent.length ? '<div class="pcard paper mt"><h3>최근 기록</h3>' + d.recent.map((x) => '<div class="small" style="padding:4px 0;border-bottom:2px dashed #efdcbc">' + C.fmt(x.at) + " · " + x.no + "번 " + (x.action === "out" ? "→ " + esc(name(x.to)) : "← 반납 (" + esc(name(x.from)) + ")") + "</div>").join("") + "</div>" : "");
      if (C.$("#done")) C.$("#done").onclick = (e) => finish(e.target, {});
      C.$("#dg").onclick = async (e) => {
        const p = e.target.closest("[data-no]");
        if (!p) return;
        const dev = d.devices.find((x) => x.no === +p.dataset.no);
        let holder = "";
        if (dev.holder) {
          if (!(await C.confirm(dev.no + "번 기기를 " + esc(name(dev.holder)) + "에게서 돌려받을까요?", "반납"))) return;
        } else {
          const busy = new Set(d.devices.filter((x) => x.holder).map((x) => x.holder));
          const v = await C.form(dev.no + "번 기기 빌려주기", '<div class="field"><label>누구에게?</label><select class="pinput" name="who"><option value="">— 고르기 —</option>' +
            d.roster.filter((s) => !busy.has(s.id)).map((s) => '<option value="' + esc(s.id) + '">' + s.num + "번 " + esc(s.name || "") + "</option>").join("") + "</select></div>", "빌려주기");
          if (!v || !v.who) return;
          holder = v.who;
        }
        try { const res = await call(el, ctx, r, "roleSave", { no: dev.no, holder }); C.toast("📱 " + res.message, "ok"); loadTool(el, ctx, r); } catch (x) { C.err(x); }
      };
    }
    // ✍️ 검사받기 : 선생님이 이 기기에서 선생님 비밀번호를 눌러 서명
    if (C.$("#signBtn")) C.$("#signBtn").onclick = async () => {
      const v = await C.modal('<h3>✍️ 선생님 서명</h3><p>' + esc(R.name) + " 오늘 수행을 확인했어요.</p>" +
        '<div class="field"><label>선생님 비밀번호</label><input class="pinput big-pin" name="pw" type="password" autocomplete="off"></div><div class="err" id="sgE"></div>' +
        '<div class="row end mt"><button class="pbtn white md" data-close="no">취소</button><button class="pbtn md" data-close="ok">서명하기</button></div>',
        { collect: (ov) => ({ pw: ov.querySelector("[name=pw]").value }), onOpen: (ov) => setTimeout(() => ov.querySelector("[name=pw]").focus(), 50) });
      if (!v || !v.pw) return;
      try { const res = await call(el, ctx, r, "roleSign", { pw: v.pw }); C.toast(res.message, "ok"); loadTool(el, ctx, r); }
      catch (x) { C.toast(x.message, "error"); }
    };
  }

  Hub.register({
    id: "roles", order: 25, icon: "star", color: "peach", title: "1인 1역할",
    teacher: { title: "1인 1역할", desc: "역할 · 성비 · 인원 설정 · 배정 · 기록", render: teacher, badge: (ctx) => ctx.D.roles.filter((r) => r.active && ctx.D.assigns.filter((a) => a.roleId === r.id).length < r.slots).length },
  });
  Hub.register({
    id: "myrole", order: 25, icon: "star", color: "lemon", title: "내 역할",
    student: {
      order: 5,
      visible: (ctx) => ctx.me.roles.length > 0, // 역할을 맡은 학생에게만 보여요
      title: (ctx) => (ctx.me.roles.length === 1 ? ctx.me.roles[0].name : "내 역할"),
      icon: (ctx) => (ctx.me.roles[0] && ctx.me.roles[0].icon) || "star",
      desc: "관리 화면 (비밀번호 확인)",
      render: student,
    },
  });
})();

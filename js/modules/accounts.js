/* =====================================================================
   👦 학생 계정 (선생님) · 🙋 내 정보 (학생)
   - 엑셀(.xlsx/.xls)·CSV 명단 올리기 → 미리보기에서 확인 → 한 번에 만들기
   - 번호만 적어서 만들기 ("1-14, 31-44")
   - 학생을 골라서 성별 한꺼번에 정하기
   ===================================================================== */
(function () {
  // (선생님 화면 파일이 예전 것이어도 버튼이 동작하게)
  const fast = (ctx, a, d, p, m, o) => (ctx.fast ? ctx.fast(a, d, p, m, o) : ctx.act(null, a, d, m));
  const esc = C.esc;
  let draft = [];          // 만들기 전 미리보기 목록 [{num, name, gender, sel}]
  const selRows = new Set(); // 계정 표에서 고른 학생 id

  /* ---------- 읽기 도구 ---------- */
  function gender(v) {
    const g = String(v == null ? "" : v).trim().toUpperCase();
    if (/^(M|MALE|BOY|남|남자|男)$/.test(g)) return "M";
    if (/^(F|FEMALE|GIRL|여|여자|女)$/.test(g)) return "F";
    return "";
  }
  // 글자로 적은 명단 : "1-14, 31-44" · "5 김하늘 여" · 엑셀에서 복사한 칸(탭)
  function parseItems(text) {
    const out = [];
    String(text || "").split(/\n/).map((l) => l.trim()).filter(Boolean).forEach((line) => {
      if (/^[\d\s,~\-]+$/.test(line)) {
        line.split(/[,\s]+/).filter(Boolean).forEach((part) => {
          let m;
          if ((m = part.match(/^(\d+)[-~](\d+)$/))) {
            const a = Math.min(+m[1], +m[2]), b = Math.max(+m[1], +m[2]);
            for (let n = a; n <= b && n - a < 100; n++) out.push({ num: n, name: "", gender: "" });
          } else if (/^\d+$/.test(part)) out.push({ num: +part, name: "", gender: "" });
        });
        return;
      }
      const toks = line.split(/\t|,|\s+/).map((t) => t.trim()).filter(Boolean);
      let num = null, g = "", name = [];
      toks.forEach((t) => {
        const tn = t.replace(/번$/, "");
        if (num === null && /^\d{1,2}$/.test(tn)) num = +tn;
        else if (!g && gender(t)) g = gender(t);
        else name.push(t);
      });
      if (num) out.push({ num, name: name.join(" ").slice(0, 10), gender: g });
    });
    return out.filter((x) => x.num >= 1 && x.num <= 99);
  }
  // 엑셀 표(2차원 배열) → 명단 : 머리글(번호·이름/성명·성별)을 찾고, 없으면 내용으로 짐작
  function rowsToItems(rows) {
    rows = rows.map((r) => (r || []).map((c) => (c == null ? "" : String(c).trim())));
    const H = { num: /^(번호|번 호|출석번호|no\.?|num)$/i, name: /^(이름|성명|학생명|학생 이름|성 명|name)$/i, gender: /^(성별|남녀|성 별|gender|sex)$/i };
    let head = -1, col = {};
    for (let i = 0; i < Math.min(rows.length, 15) && head < 0; i++) {
      const c = {};
      rows[i].forEach((v, j) => Object.keys(H).forEach((k) => { if (c[k] == null && H[k].test(v.replace(/\s+/g, " "))) c[k] = j; }));
      if (c.num != null && (c.name != null || c.gender != null)) { head = i; col = c; }
    }
    const body = head >= 0 ? rows.slice(head + 1) : rows;
    if (head < 0) {
      const width = Math.max(0, ...rows.map((r) => r.length));
      let best = { num: [-1, -1], name: [-1, -1], gender: [-1, -1] };
      for (let j = 0; j < width; j++) {
        const vals = rows.map((r) => r[j] || "");
        const ints = new Set(vals.filter((v) => /^\d{1,2}$/.test(v) && +v >= 1 && +v <= 99)).size;
        const names = vals.filter((v) => /^[가-힣]{2,5}$/.test(v) && !gender(v)).length;
        const gens = vals.filter((v) => gender(v)).length;
        if (ints > best.num[0]) best.num = [ints, j];
        if (names > best.name[0]) best.name = [names, j];
        if (gens > best.gender[0]) best.gender = [gens, j];
      }
      col = { num: best.num[0] > 0 ? best.num[1] : null, name: best.name[0] > 0 ? best.name[1] : null, gender: best.gender[0] > 0 ? best.gender[1] : null };
    }
    if (col.num == null) return [];
    const out = [];
    body.forEach((r) => {
      const n = parseInt(String(r[col.num] || "").replace(/번$/, ""), 10);
      if (!(n >= 1 && n <= 99) || out.some((x) => x.num === n)) return;
      out.push({ num: n, name: col.name != null ? String(r[col.name] || "").slice(0, 10) : "", gender: col.gender != null ? gender(r[col.gender]) : "" });
    });
    return out;
  }
  // 엑셀 읽기 도구는 필요할 때만 불러와요 (js/vendor/xlsx.full.min.js, SheetJS · Apache-2.0)
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "js/vendor/xlsx.full.min.js";
      s.onload = () => res(window.XLSX);
      s.onerror = () => rej(new Error("엑셀 읽기 도구를 불러오지 못했어요."));
      document.head.appendChild(s);
    });
  }
  async function readFile(file) {
    const buf = await file.arrayBuffer();
    if (/\.(csv|txt)$/i.test(file.name)) {
      let text = new TextDecoder("utf-8").decode(buf);
      if (text.includes("�")) text = new TextDecoder("euc-kr").decode(buf); // 한글 윈도 엑셀 CSV
      return text.replace(/^﻿/, "").split(/\r?\n/).map((l) => l.split(/,|\t/).map((c) => c.replace(/^"|"$/g, "")));
    }
    const X = await loadXLSX();
    const wb = X.read(buf, { type: "array" });
    // 명단이 들어 있는 시트 고르기 (번호를 가장 많이 읽을 수 있는 시트)
    let best = [];
    wb.SheetNames.forEach((n) => {
      const rows = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" });
      if (rowsToItems(rows).length > rowsToItems(best).length) best = rows;
    });
    return best;
  }

  /* ---------- 선생님 화면 ---------- */
  const G = { M: "남", F: "여", "": "-" };
  function teacher(el, ctx) {
    const D = ctx.D, all = ctx.all(), st = D.settings;
    const nums = new Set(all.map((s) => s.num));
    const cnt = { M: 0, F: 0, "": 0 };
    all.filter((s) => s.active).forEach((s) => cnt[s.gender || ""]++);
    const dsel = draft.filter((x) => x.sel).length;
    el.innerHTML =
      '<div class="pcard mint"><h2>➕ 계정 만들기</h2>' +
      '<div class="grid2"><div><div class="field"><label>📄 엑셀·CSV 명단 올리기</label><input class="pinput" type="file" id="file" accept=".xlsx,.xls,.csv,.txt">' +
      '<div class="hint">번호 · 이름(성명) · 성별 칸이 있는 명단을 그대로 올리면 돼요. (나이스에서 내려받은 명단도 돼요)</div></div></div>' +
      '<div><div class="field"><label>⌨️ 번호로 만들기 · 붙여 넣기</label><textarea class="pinput" id="items" style="min-height:84px" placeholder="1-14, 31-44&#10;또는 한 줄에 하나씩: 5 김하늘 여"></textarea></div>' +
      '<button class="pbtn md white" id="toDraft">미리보기에 넣기</button></div></div>' +
      (draft.length ? '<div class="pcard paper mt" id="draftBox"><div class="row"><h3 class="grow" style="margin:0">미리보기 ' + draft.length + "명</h3>" +
        '<button class="pbtn sm white" data-d="all">모두 선택</button><button class="pbtn sm white" data-d="none">선택 해제</button>' +
        '<button class="pbtn sm" data-d="M">선택 → 남</button><button class="pbtn sm pink" data-d="F">선택 → 여</button><button class="pbtn sm white" data-d="drop">선택 빼기</button></div>' +
        '<div class="scroll mt" style="max-height:420px;overflow:auto"><table class="ptable"><thead><tr><th>선택</th><th>번호</th><th>이름</th><th>성별</th><th>상태</th></tr></thead><tbody>' +
        draft.map((x, i) => '<tr data-i="' + i + '"><td><input type="checkbox" class="dsel" ' + (x.sel ? "checked" : "") + ' style="width:22px;height:22px"></td><td>' + x.num +
          '</td><td><input class="pinput sm dname" maxlength="10" value="' + esc(x.name) + '" placeholder="(학생이 적어요)" style="width:150px"></td><td><select class="pinput sm dgen">' +
          ["", "M", "F"].map((g) => '<option value="' + g + '"' + (x.gender === g ? " selected" : "") + ">" + G[g] + "</option>").join("") + "</select></td><td>" +
          (nums.has(x.num) ? '<span class="tag warn">이미 있음 → 이름·성별만 고침</span>' : '<span class="tag ok">새로 만듦</span>') + "</td></tr>").join("") + "</tbody></table></div>" +
        '<div class="row mt"><button class="pbtn green lg" id="mk">✅ ' + draft.length + "명 계정 만들기</button><button class=\"pbtn white md\" id=\"clr\">미리보기 비우기</button><span class=\"small\">" + (dsel ? dsel + "명 골랐어요" : "") + "</span></div></div>" : "") +
      "</div>" +
      '<div class="pcard lemon mt"><h2>🔐 학생이 바꿀 수 있는 것</h2><div class="row">' +
      '<label class="check"><input type="checkbox" id="aName" ' + (st.allowNameChange ? "checked" : "") + "> 학생이 이름 바꾸기 허용</label>" +
      '<label class="check"><input type="checkbox" id="aNum" ' + (st.allowNumChange ? "checked" : "") + "> 학생이 번호 바꾸기 허용</label>" +
      '<p class="small">🔒 끄면(기본) 학생은 이름·성별을 <b>처음 한 번만</b> 정할 수 있고, 그다음은 선생님만 여기서 바꿀 수 있어요.</p>' +
      '<button class="pbtn sm" id="saveA">저장</button></div><p class="small mt">비밀번호는 언제나 학생이 직접 바꿔요. 이름이 비어 있으면 처음 한 번은 학생이 적을 수 있어요.</p></div>' +
      '<div class="sec-title">' + PX.svg("card") + "학생 계정 <span class=\"tag\">" + all.length + "명 · 남 " + cnt.M + " · 여 " + cnt.F + (cnt[""] ? " · 미정 " + cnt[""] : "") + "</span></div>" +
      '<div class="row mb"><button class="pbtn sm white" data-b="all">모두 선택</button><button class="pbtn sm white" data-b="none">선택 해제</button>' +
      '<button class="pbtn sm" data-b="M">선택 → 남</button><button class="pbtn sm pink" data-b="F">선택 → 여</button><span class="small">' + (selRows.size ? selRows.size + "명 골랐어요" : "") + "</span></div>" +
      '<div class="scroll"><table class="ptable"><thead><tr><th>선택</th><th>번호</th><th>이름</th><th>성별</th><th class="num">' + esc(ctx.pt()) + "</th><th>비밀번호</th><th>마지막 접속</th><th>상태</th><th></th></tr></thead><tbody>" +
      (all.map((s) => '<tr data-id="' + esc(s.id) + '" class="' + (s.active ? "" : "off") + '"><td><input type="checkbox" class="rsel" ' + (selRows.has(s.id) ? "checked" : "") + ' style="width:22px;height:22px"></td><td>' + s.num + "</td><td>" +
        PX.svg(s.avatar === "girl" ? "girl" : "boy").replace("<svg", '<svg style="width:24px;height:24px;vertical-align:middle"') + " " + (s.name ? esc(s.name) : '<span class="muted">(아직 안 적음)</span>') +
        "</td><td>" + (s.gender === "M" ? '<span class="tag" style="background:var(--sky)">남</span>' : s.gender === "F" ? '<span class="tag" style="background:var(--pink)">여</span>' : '<span class="tag gray">-</span>') +
        '</td><td class="num">' + C.num(ctx.bal(s.id)) + "</td><td>" + (s.mustChange ? '<span class="tag warn">0000 사용 중</span>' : '<span class="tag ok">학생이 바꿈</span>') +
        '</td><td>' + (s.lastLogin ? C.fmt(s.lastLogin) : "-") + "</td><td>" + (s.active ? "사용" : '<span class="tag gray">쉬는 중</span>') +
        '</td><td style="white-space:nowrap"><button class="pbtn sm white" data-a="edit">고치기</button> <button class="pbtn sm yellow" data-a="reset">비번 0000</button> <button class="pbtn sm white" data-a="active">' +
        (s.active ? "쉬게" : "다시 사용") + '</button> <button class="pbtn sm red" data-a="del">삭제</button></td></tr>').join("") ||
        '<tr><td colspan="9"><div class="empty">' + PX.svg("card") + "아직 계정이 없어요. 위에서 명단을 올리거나 번호를 적어 주세요.</div></td></tr>") +
      "</tbody></table></div>";

    const redraw = () => teacher(el, ctx);
    const addDraft = (list, how) => {
      if (!list.length) return C.toast("명단에서 번호를 찾지 못했어요. 번호·이름·성별 칸이 있는지 확인해 주세요.", "error");
      const map = new Map(draft.map((x) => [x.num, x]));
      list.forEach((x) => { const o = map.get(x.num); if (o) { if (x.name) o.name = x.name; if (x.gender) o.gender = x.gender; } else map.set(x.num, Object.assign({ sel: false }, x)); });
      draft = Array.from(map.values()).sort((a, b) => a.num - b.num);
      redraw();
      C.toast("📋 " + list.length + "명을 " + how + " 미리보기에 넣었어요. 확인하고 '계정 만들기'를 눌러요.", "ok");
    };
    C.$("#file").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { addDraft(rowsToItems(await readFile(f)), "엑셀에서 읽어"); } catch (x) { C.err(x); }
    };
    C.$("#toDraft").onclick = () => addDraft(parseItems(C.$("#items").value), "");
    C.$("#saveA").onclick = (e) => ctx.act(e.target, "settingsSave", { allowNameChange: C.$("#aName").checked, allowNumChange: C.$("#aNum").checked }, "저장했어요");
    if (draft.length) {
      C.$("#clr").onclick = () => { draft = []; redraw(); };
      C.$("#mk").onclick = (e) => {
        const items = draft.map((x) => ({ num: x.num, name: x.name, gender: x.gender }));
        ctx.act(e.target, "accountsCreate", { items }, (r) => { draft = []; return "🎉 " + r.made.length + "명 만들었어요" + (r.named ? ", " + r.named + "명 이름·성별 고침" : "") + (r.skipped.length ? " (바꿀 것이 없는 번호 " + r.skipped.length + "개)" : ""); });
      };
      const box = C.$("#draftBox");
      box.onchange = (e) => {
        const tr = e.target.closest("tr[data-i]");
        if (!tr) return;
        const x = draft[+tr.dataset.i];
        if (e.target.classList.contains("dsel")) { x.sel = e.target.checked; return; }
        if (e.target.classList.contains("dname")) x.name = e.target.value.trim().slice(0, 10);
        if (e.target.classList.contains("dgen")) x.gender = e.target.value;
      };
      box.oninput = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr && e.target.classList.contains("dname")) draft[+tr.dataset.i].name = e.target.value.trim().slice(0, 10); };
      box.onclick = (e) => {
        const b = e.target.closest("[data-d]");
        if (!b) return;
        const a = b.dataset.d;
        if (a === "all" || a === "none") draft.forEach((x) => (x.sel = a === "all"));
        else if (a === "drop") draft = draft.filter((x) => !x.sel);
        else { const n = draft.filter((x) => x.sel).length; if (!n) return C.toast("먼저 학생을 골라 주세요"); draft.forEach((x) => { if (x.sel) x.gender = a; }); }
        redraw();
      };
    }
    el.onclick = async (e) => {
      const rb = e.target.closest("[data-b]");
      if (rb) {
        const a = rb.dataset.b;
        if (a === "all") all.forEach((s) => selRows.add(s.id));
        else if (a === "none") selRows.clear();
        else {
          if (!selRows.size) return C.toast("먼저 학생을 골라 주세요");
          return ctx.act(rb, "studentsSetGender", { ids: Array.from(selRows), gender: a }, (r) => { selRows.clear(); return r.count + "명을 " + G[a] + "학생으로 정했어요"; });
        }
        return redraw();
      }
      if (e.target.classList.contains("rsel")) { const id = e.target.closest("tr").dataset.id; e.target.checked ? selRows.add(id) : selRows.delete(id); return; }
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const s = ctx.stu(b.closest("tr").dataset.id), who = s.num + "번 " + esc(s.name || "");
      if (b.dataset.a === "reset") { if (await C.confirm(who + "의 비밀번호를 0000으로 되돌릴까요?", "되돌리기")) ctx.act(b, "studentResetPw", { id: s.id }, "🔑 0000으로 되돌렸어요"); }
      else if (b.dataset.a === "active") { const on = !s.active; fast(ctx, "studentUpdate", { id: s.id, active: on }, (D) => { const x = D.students.find((y) => y.id === s.id); if (x) x.active = on; }, on ? "다시 사용해요" : "쉬게 했어요 (로그인할 수 없어요)"); }
      else if (b.dataset.a === "del") { if (await C.confirm(who + " 계정을 삭제할까요?\n포인트 기록은 남지만 되살릴 수 없어요. 잠깐 쉬게 하려면 '쉬게'를 눌러요.", "삭제", true)) ctx.act(b, "studentDelete", { id: s.id }, "삭제했어요"); }
      else if (b.dataset.a === "edit") {
        const v = await C.form("계정 고치기", '<div class="field"><label>번호</label><input class="pinput" name="num" type="number" min="1" max="99" value="' + s.num + '"></div><div class="field"><label>이름</label><input class="pinput" name="name" maxlength="10" value="' + esc(s.name) + '"></div>' +
          '<div class="field"><label>성별</label><select class="pinput" name="gender">' + ["", "M", "F"].map((g) => '<option value="' + g + '"' + ((s.gender || "") === g ? " selected" : "") + ">" + G[g] + "</option>").join("") + "</select></div>");
        if (v) ctx.act(null, "studentUpdate", { id: s.id, num: v.num, name: v.name, gender: v.gender }, "고쳤어요");
      }
    };
  }

  /* ---------- 학생 화면 : 내 정보 ---------- */
  function student(el, ctx) {
    const me = ctx.me.me, st = ctx.me.settings;
    const canName = st.allowNameChange || !me.name;
    el.innerHTML =
      '<div class="grid2"><div class="pcard sky"><h2>🙋 내 정보</h2>' +
      '<div class="field"><label>캐릭터</label><div class="row">' + ["boy", "girl"].map((a) => '<label class="pick ' + (me.avatar === a ? "on" : "") + '" data-av="' + a + '" style="width:110px">' + PX.svg(a) + "</label>").join("") + "</div></div>" +
      '<div class="field"><label for="nm">이름' + (canName ? (me.name ? "" : " (처음 한 번만 정할 수 있어요)") : " 🔒") + '</label><input class="pinput" id="nm" maxlength="10" value="' + esc(me.name) + '" ' + (canName ? "" : "disabled") + ">" + (canName ? "" : '<div class="hint">바꾸려면 선생님께 말씀드려요.</div>') + "</div>" +
      '<div class="field"><label>성별' + (me.gender ? " 🔒" : " (처음 한 번만 정할 수 있어요)") + "</label>" + (me.gender ? '<div><span class="tag" style="background:var(--' + (me.gender === "M" ? "sky" : "pink") + ')">' + (me.gender === "M" ? "남" : "여") + '</span> <span class="hint">바꾸려면 선생님께 말씀드려요.</span></div>'
        : '<div class="row" id="gsel"><button type="button" class="chip" data-g="M">남</button><button type="button" class="chip" data-g="F">여</button></div>') + "</div>" +
      '<div class="field"><label for="no">번호' + (st.allowNumChange ? "" : " 🔒") + '</label><input class="pinput" id="no" type="number" min="1" max="99" value="' + me.num + '" ' + (st.allowNumChange ? "" : "disabled") + ">" + (st.allowNumChange ? '<div class="hint">번호를 바꾸면 다음부터 새 번호로 들어와요.</div>' : "") + "</div>" +
      '<div class="err" id="e1"></div><button class="pbtn full" id="sv">저장</button></div>' +
      '<div class="pcard pink"><h2>🔑 비밀번호 바꾸기</h2>' +
      '<div class="field"><label for="op">지금 비밀번호</label><input class="pinput" id="op" type="password" maxlength="12" autocomplete="current-password"></div>' +
      '<div class="field"><label for="np">새 비밀번호</label><input class="pinput" id="np" type="password" maxlength="12" autocomplete="new-password"><div class="hint">영어·숫자 4~12자</div></div>' +
      '<div class="field"><label for="np2">새 비밀번호 한 번 더</label><input class="pinput" id="np2" type="password" maxlength="12" autocomplete="new-password"></div>' +
      '<div class="err" id="e2"></div><button class="pbtn pink full" id="pw">바꾸기</button></div></div>';
    let avatar = me.avatar || "boy", gsel = "";
    if (C.$("#gsel")) C.$("#gsel").onclick = (e) => { const b = e.target.closest("[data-g]"); if (!b) return; gsel = b.dataset.g; C.$$("#gsel .chip").forEach((x) => x.classList.toggle("on", x === b)); };
    C.$$("[data-av]").forEach((x) => (x.onclick = () => { avatar = x.dataset.av; C.$$("[data-av]").forEach((y) => y.classList.toggle("on", y === x)); }));
    C.$("#sv").onclick = (e) => C.busy(e.target, async () => {
      C.$("#e1").textContent = "";
      try {
        if (gsel && !(await C.confirm("성별을 '" + (gsel === "M" ? "남" : "여") + "'(으)로 정할까요?\n한 번 정하면 선생님만 바꿀 수 있어요.", "정하기"))) return;
        if (canName && !me.name && C.$("#nm").value.trim() && !(await C.confirm("이름을 '" + C.$("#nm").value.trim() + "'(으)로 정할까요?\n한 번 정하면 선생님만 바꿀 수 있어요.", "정하기"))) return;
        await C.S("updateProfile", Object.assign({ name: C.$("#nm").value, num: C.$("#no").value, avatar }, gsel ? { gender: gsel } : {}));
        await ctx.reload();
        C.toast("저장했어요!", "ok");
        ctx.go("");
      } catch (x) { C.$("#e1").textContent = x.message; }
    });
    C.$("#pw").onclick = (e) => C.busy(e.target, async () => {
      const er = C.$("#e2");
      if (C.$("#np").value !== C.$("#np2").value) return (er.textContent = "새 비밀번호 두 개가 달라요.");
      try {
        const r = await C.S("changePw", { oldPw: C.$("#op").value, newPw: C.$("#np").value });
        C.setSTok(r.token, C.sRemembered());
        await ctx.reload();
        C.toast("🔑 비밀번호를 바꿨어요!", "ok");
        ctx.go("");
      } catch (x) { er.textContent = x.message; }
    });
  }

  Hub.register({
    id: "account", order: 10, icon: "card", color: "sky", title: "학생 계정",
    teacher: { title: "학생 계정", desc: "엑셀 명단 · 성별 · 비밀번호 초기화", render: teacher },
    student: { title: "내 정보", desc: "이름 · 번호 · 비밀번호", order: 90, render: student, badge: (ctx) => (ctx.me.me.mustChange || !ctx.me.me.name ? "!" : 0) },
  });
  window.__accounts = { parseItems, rowsToItems, gender }; // (테스트용)
})();

/* =====================================================================
   ⚙️ 설정 (선생님) : 반 이름 · 비밀번호 · 데이터 관리
   ===================================================================== */
(function () {
  const esc = C.esc;
  function teacher(el, ctx) {
    const st = ctx.D.settings, ds = ctx.D.dataStats;
    const pct = Math.min(100, (ds.total * 100) / ds.dangerAt);
    el.innerHTML =
      '<div class="grid2"><div class="pcard sky"><h2>🏫 기본 설정</h2>' +
      '<div class="field"><label>반 이름</label><input class="pinput" id="cn" maxlength="20" value="' + esc(st.className) + '"></div>' +
      '<div class="field"><label>포인트 이름</label><input class="pinput" id="pn" maxlength="8" value="' + esc(st.pointName) + '"><div class="hint">예) 포인트, 별, 장미 — 화면 곳곳에 이 이름으로 보여요.</div></div>' +
      '<button class="pbtn" id="sv">저장</button></div>' +
      '<div class="pcard pink"><h2>🔑 선생님 비밀번호</h2>' +
      '<div class="field"><input class="pinput" id="op" type="password" placeholder="지금 비밀번호" autocomplete="current-password"></div>' +
      '<div class="field"><input class="pinput" id="np" type="password" placeholder="새 비밀번호 (4자 이상)" autocomplete="new-password"></div>' +
      '<div class="field"><input class="pinput" id="np2" type="password" placeholder="새 비밀번호 한 번 더" autocomplete="new-password"></div>' +
      '<button class="pbtn pink" id="pw">바꾸기</button><p class="small">바꾸면 다른 기기의 선생님 화면은 다시 로그인해야 해요.</p></div></div>' +
      '<div class="pcard ' + (ds.level === "danger" ? "pink" : ds.level === "warn" ? "lemon" : "mint") + ' mt"><h2>💾 데이터 관리 <span class="tag">' + { ok: "여유 있어요", warn: "조금 많아요", danger: "많아요!" }[ds.level] + "</span></h2>" +
      "<p>쌓인 기록 <b>" + C.num(ds.total) + "줄</b> (주의 " + C.num(ds.warnAt) + " · 위험 " + C.num(ds.dangerAt) + ") · 학생 " + ds.tables.students + "명 · 포인트 기록 " + C.num(ds.tables.ledger) + " · 이벤트 참여 " + C.num(ds.tables.contribs) + " · 음악 편지 " + C.num(ds.tables.music) + "</p>" +
      '<div class="pbar"><i style="width:' + pct + '%"></i><b>' + Math.round(pct) + "%</b></div>" +
      '<p class="small">기록은 선생님 구글 시트에 쌓여요. 많아질수록 느려지니 학기마다 <b>백업 → 정리</b>를 권해요.</p>' +
      '<div class="row"><button class="pbtn" id="bk">📦 지금 백업 (시트 사본 만들기)</button><button class="pbtn white" id="rr">🔄 시트에서 다시 읽기</button></div>' +
      '<p class="small">⚡ 빠르게 보여 주려고 서버가 시트 사본을 잠깐 기억해요. 구글 시트를 <b>직접 손으로 고쳤다면</b> [시트에서 다시 읽기]를 눌러 주세요.</p>' +
      '<h3 class="mt">🧹 오래된 기록 정리</h3><div class="row"><span>이 날짜 이전 포인트 기록을 학생별 "이월" 한 줄로 합쳐요</span><input class="pinput sm" type="date" id="cb" value="' + C.dayStr(Date.now() - 90 * 864e5) + '"></div>' +
      '<label class="check mt"><input type="checkbox" id="cm" checked> 들었거나 거절된 음악 편지도 지우기</label><div class="row mt"><button class="pbtn yellow" id="cl">정리하기 (잔액은 그대로)</button></div>' +
      '<h3 class="mt">🔁 새 학년 초기화</h3><p class="small">포인트·이벤트·음악 기록을 모두 지워요.</p>' +
      '<label class="check"><input type="checkbox" id="rk" checked> 학생 계정 남기기</label> <label class="check"><input type="checkbox" id="rp" checked> 학생 비밀번호를 0000으로</label>' +
      '<div class="row mt"><input class="pinput sm" id="rc" placeholder="초기화 라고 입력" style="width:170px"><button class="pbtn red" id="rs">모두 초기화</button></div></div>';
    C.$("#sv").onclick = (e) => ctx.act(e.target, "settingsSave", { className: C.$("#cn").value, pointName: C.$("#pn").value }, "저장했어요");
    C.$("#pw").onclick = (e) => C.busy(e.target, async () => {
      if (C.$("#np").value !== C.$("#np2").value) return C.toast("새 비밀번호 두 개가 달라요", "error");
      const r = await C.T("teacherPwChange", { oldPw: C.$("#op").value, newPw: C.$("#np").value });
      C.setTTok(r.token); C.toast("🔑 바꿨어요", "ok"); ctx.render();
    });
    C.$("#bk").onclick = (e) => C.busy(e.target, async () => {
      const r = await C.T("backup", {});
      C.alert("📦 백업 완료!\n<b>" + esc(r.name) + "</b>\n구글 드라이브에 저장됐어요." + (r.url ? '\n<a href="' + esc(r.url) + '" target="_blank" rel="noopener">열어 보기</a>' : ""));
    });
    C.$("#rr").onclick = (e) => ctx.act(e.target, "cacheReset", {}, "🔄 시트에서 다시 읽었어요");
    C.$("#cl").onclick = async (e) => {
      const b = e.target, before = C.dayStart(C.$("#cb").value);
      if (!before) return C.toast("날짜를 골라 주세요", "error");
      if (await C.confirm(C.$("#cb").value + " 이전 포인트 기록을 정리할까요?\n학생 잔액은 그대로예요. 먼저 백업하면 더 안심이에요.", "정리하기", true))
        ctx.act(b, "ledgerCompact", { before, music: C.$("#cm").checked }, (r) => "🧹 기록 " + r.removed + "줄을 정리했어요");
    };
    C.$("#rs").onclick = async (e) => {
      const b = e.target;
      if (C.$("#rc").value !== "초기화") return C.toast("확인 칸에 '초기화'라고 입력해 주세요", "error");
      if (await C.confirm("정말 모두 초기화할까요? 되돌릴 수 없어요.\n(먼저 백업을 꼭 해 주세요)", "초기화", true))
        ctx.act(b, "resetAll", { confirm: "초기화", keepStudents: C.$("#rk").checked, resetPw: C.$("#rp").checked }, "🔁 초기화했어요");
    };
  }
  Hub.register({ id: "settings", order: 90, icon: "gear", color: "teal", title: "설정",
    teacher: { title: "설정", desc: "반 이름 · 비밀번호 · 데이터 관리", render: teacher, badge: (ctx) => (ctx.D.dataStats.level !== "ok" ? "!" : 0) } });
})();

/* =====================================================================
   💌 음악 편지 : 포인트로 신청곡과 사연 보내기 → 선생님 승인 → 교실 TV에서 뽑기
   ===================================================================== */
(function () {
  const esc = C.esc;
  const SST = { pending: "📮 보냈어요", approved: "💌 뽑기 상자에 쏙", rejected: "📭 다음에 또 신청해요" }; // 학생용 (부드러운 말)
  const ST = { pending: ["⏳ 확인 중", "warn"], approved: ["✅ 승인", "ok"], rejected: ["🙅 거절", "bad"] };
  let filter = "pending";
  const picked = new Set(); // 여러 개 골라서 한꺼번에 승인·거절

  function teacher(el, ctx) {
    const D = ctx.D, st = D.settings, pt = esc(ctx.pt());
    const match = (m, f) => (f === "all" ? true : f === "played" ? m.played : m.status === f && !(f === "approved" && m.played));
    const list = D.music.filter((m) => match(m, filter)).sort((a, b) => b.createdAt - a.createdAt);
    el.innerHTML =
      '<div class="grid2"><div class="pcard lemon"><h2>⚙️ 신청 방법</h2><div class="row"><span>신청 1곡 =</span><input class="pinput sm" id="price" type="number" min="0" value="' + st.musicPrice + '" style="width:90px"><span>' + pt + '</span></div>' +
      '<label class="check mt"><input type="checkbox" id="open" ' + (st.musicOpen ? "checked" : "") + "> 신청 받기</label>" +
      '<p class="small">0으로 하면 무료예요. 거절하면 낸 ' + pt + '를 돌려줘요.</p>' +
      '<div class="row mt"><span>⏱ 한 곡</span><input class="pinput sm" id="lim" type="number" min="0" max="60" value="' + (st.musicLimit || 0) + '" style="width:70px"><span>분까지 (0 = 끝까지)</span></div>' +
      '<label class="check"><input type="checkbox" id="auto" ' + (st.musicAuto ? "checked" : "") + '> 끝나면 자동으로 다음 편지 뽑기 (끄면 선생님이 뽑기)</label>' +
      '<div class="mt"><button class="pbtn sm" id="saveM">저장</button></div></div>' +
      '<div class="pcard sky center"><h2>📺 교실 TV에서 뽑기</h2><p class="small">승인한 곡만 뽑기 상자에 들어가요.<br>뽑히면 화면을 반으로 나눠 사연과 음악이 나와요.</p>' +
      '<a class="pbtn yellow lg" href="play.html" target="_blank">' + PX.svg("tv") + ' 뽑기 화면 열기</a><div class="mt"><button class="pbtn sm white" id="rp">🔄 들은 곡 표시 지우기</button></div></div></div>' +
      '<div class="row mt">' + [["pending", "⏳ 대기"], ["approved", "✅ 승인(안 들음)"], ["played", "🎧 들은 곡"], ["rejected", "🙅 거절"], ["all", "📚 전체"]]
        .map((f) => '<button class="chip ' + (filter === f[0] ? "on" : "") + '" data-f="' + f[0] + '">' + f[1] + " " + D.music.filter((m) => match(m, f[0])).length + "</button>").join("") + "</div>" +
      (list.length ? '<div class="pcard sky mt row" id="bulkBar"><label class="check" style="margin:0"><input type="checkbox" id="pickAll"> 모두 고르기</label><b id="pickN" class="grow"></b>' +
        '<button class="pbtn sm green" data-bulk="approved">✅ 고른 곡 승인</button><button class="pbtn sm white" data-bulk="rejected">🙅 고른 곡 거절 (환불)</button><button class="pbtn sm white" data-bulk="pending">⏳ 대기로</button></div>' : "") +
      '<div class="mt">' + (list.map((m) => '<div class="pcard paper req" data-id="' + esc(m.id) + '"><label class="req-pick" title="고르기"><input type="checkbox" class="rp" ' + (picked.has(m.id) ? "checked" : "") + '></label><a class="th" href="' + C.watch(m.videoId) + '" target="_blank" rel="noopener" title="유튜브에서 미리 듣기"><img alt="" loading="lazy" onerror="this.style.opacity=0" src="' + C.thumb(m.videoId) + '"></a>' +
        "<div><h3>🎵 " + esc(m.title) + '</h3><div class="row small mb"><span>🙋 ' + esc(ctx.sName(m.sid)) + "</span><span>" + C.fmt(m.createdAt) + '</span><span class="tag ' + ST[m.status][1] + '">' + ST[m.status][0] + "</span>" + (m.played ? '<span class="tag">🎧 들은 곡</span>' : "") + (m.paid ? '<span class="tag">' + m.paid + " " + pt + "</span>" : "") + (m.note ? '<span class="tag bad">⚠️ ' + esc(m.note) + "</span>" : "") + "</div>" +
        '<div class="story">' + esc(m.story) + '</div><div class="row mt">' +
        (m.status !== "approved" ? '<button class="pbtn sm green" data-s="approved">✅ 승인</button>' : "") +
        (m.status !== "rejected" ? '<button class="pbtn sm white" data-s="rejected">🙅 거절' + (m.paid ? " (환불)" : "") + "</button>" : "") +
        (m.status !== "pending" ? '<button class="pbtn sm white" data-s="pending">⏳ 대기로</button>' : "") +
        (m.played ? '<button class="pbtn sm white" data-unplay>🔄 다시 뽑기 상자에</button>' : "") +
        '<button class="pbtn sm red" data-del>🗑️</button></div></div></div>').join("") || '<div class="empty">' + PX.svg("letter") + "없어요</div>") + "</div>";
    C.$("#saveM").onclick = (e) => ctx.act(e.target, "settingsSave", { musicPrice: C.$("#price").value, musicOpen: C.$("#open").checked, musicLimit: C.$("#lim").value, musicAuto: C.$("#auto").checked }, "저장했어요");
    // 여러 개 고르기
    const ids = list.map((m) => m.id);
    [...picked].forEach((id) => { if (ids.indexOf(id) < 0) picked.delete(id); });
    const upd = () => { if (C.$("#pickN")) C.$("#pickN").textContent = picked.size ? picked.size + "곡 골랐어요" : "곡을 골라요"; if (C.$("#pickAll")) C.$("#pickAll").checked = picked.size > 0 && picked.size === ids.length; };
    upd();
    el.onchange = (e) => {
      if (e.target.id === "pickAll") { ids.forEach((id) => (e.target.checked ? picked.add(id) : picked.delete(id))); C.$$(".rp", el).forEach((x) => (x.checked = e.target.checked)); return upd(); }
      if (e.target.classList.contains("rp")) { const id = e.target.closest(".req").dataset.id; e.target.checked ? picked.add(id) : picked.delete(id); upd(); }
    };
    C.$("#rp").onclick = async (e) => { const b = e.target; if (await C.confirm("들은 곡 표시를 모두 지울까요?", "지우기")) ctx.act(b, "musicResetPlayed", {}, "🔄 지웠어요"); };
    el.onclick = async (e) => {
      const f = e.target.closest("[data-f]"); if (f) { filter = f.dataset.f; picked.clear(); teacher(el, ctx); return; }
      const bk = e.target.closest("[data-bulk]");
      if (bk) {
        if (!picked.size) return C.toast("먼저 곡을 골라 주세요");
        const st2 = bk.dataset.bulk, n = picked.size;
        if (st2 === "rejected" && !(await C.confirm("고른 " + n + "곡을 거절할까요? (낸 " + esc(ctx.pt()) + "는 돌려줘요)", "거절", true))) return;
        const list2 = [...picked]; picked.clear();
        ctx.act(bk, "musicBulk", { ids: list2, status: st2 }, (r) => (st2 === "approved" ? "✅ " + r.count + "곡 승인! 뽑기 상자에 들어갔어요" : st2 === "rejected" ? "🙅 " + r.count + "곡 거절했어요" : r.count + "곡을 대기로 돌렸어요"));
        return;
      }
      const card = e.target.closest(".req[data-id]"); if (!card) return;
      const id = card.dataset.id, b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.s) ctx.act(b, "musicSet", { id, status: b.dataset.s }, b.dataset.s === "approved" ? "✅ 승인! 뽑기 상자에 들어갔어요" : b.dataset.s === "rejected" ? "🙅 거절했어요" : "대기로 돌렸어요");
      else if (b.hasAttribute("data-unplay")) ctx.act(b, "musicSet", { id, played: false }, "다시 뽑기 상자에 넣었어요");
      else if (b.hasAttribute("data-del") && (await C.confirm("이 신청을 삭제할까요? (" + esc(ctx.pt()) + "는 돌려주지 않아요. 돌려주려면 '거절'을 눌러요)", "삭제", true))) ctx.act(b, "musicDelete", { id }, "삭제했어요");
    };
  }

  function student(el, ctx) {
    const me = ctx.me, st = me.settings, pt = esc(ctx.pt());
    const price = st.musicPrice, can = st.musicOpen && me.balance >= price && me.me.name;
    el.innerHTML =
      '<div class="pcard pink"><h2>💌 신청곡 편지 쓰기</h2>' +
      (!st.musicOpen ? '<div class="empty">지금은 신청을 받지 않아요.</div>' : !me.me.name ? '<div class="empty">먼저 <a href="#account">내 정보</a>에서 이름을 정해 주세요.</div>' :
        '<div class="field"><label>🎵 신청곡 (노래 제목 - 가수)</label><input class="pinput" id="mt" maxlength="60" placeholder="예) 아름다운 세상 - 박학기"></div>' +
        '<div class="field"><label>📺 유튜브 주소</label><input class="pinput" id="mu" maxlength="300" placeholder="https://www.youtube.com/watch?v=..."><div class="hint">유튜브에서 공유 → 복사 후 붙여 넣어요.</div><div id="yp" class="yt-prev" hidden></div></div>' +
        '<div class="field"><label>📝 사연</label><textarea class="pinput" id="ms" maxlength="500" placeholder="이 노래를 신청한 이유, 친구들에게 하고 싶은 말"></textarea><div class="hint" style="text-align:right"><span id="mc">0</span>/500</div></div>' +
        '<div class="err" id="me"></div><button class="pbtn pink lg full" id="send" ' + (can ? "" : "disabled") + ">" + (me.balance < price ? pt + "가 부족해요" : "편지 보내기 🚀" + (price > 0 ? " · " + price + " " + pt : "")) + "</button>") + "</div>" +
      '<div class="sec-title">' + PX.svg("letter") + "내가 보낸 편지</div>" +
      (me.music.length ? me.music.map((m) => '<div class="pcard paper mb row"><span class="grow">🎵 ' + esc(m.title) + ' <span class="small muted">' + C.fmt(m.createdAt) + "</span></span><span class=\"tag " + ST[m.status][1] + '">' + (m.played ? "🎧 방송에서 나왔어요!" : SST[m.status]) + "</span></div>").join("") : '<div class="empty">아직 보낸 편지가 없어요.</div>');
    const u = C.$("#mu");
    if (!u) return;
    u.oninput = () => {
      const id = C.ytId(u.value), p = C.$("#yp");
      p.className = "yt-prev" + (id ? "" : " bad");
      p.innerHTML = id ? '<img alt="" onerror="this.style.opacity=0" src="' + C.thumb(id) + '"><div>🎵 내 노래 맞죠?</div>' : "";
      p.hidden = !id;
    };
    C.$("#ms").oninput = (e) => (C.$("#mc").textContent = e.target.value.length);
    C.$("#send").onclick = async (e) => {
      const b = e.target, title = C.$("#mt").value.trim(), vid = C.ytId(u.value), story = C.$("#ms").value.trim(), er = C.$("#me");
      if (!title) return (er.textContent = "신청곡 제목을 적어 주세요.");
      if (!vid) return (er.textContent = "유튜브 주소를 확인해 주세요.");
      if (!story) return (er.textContent = "사연을 적어 주세요.");
      if (price > 0 && !(await C.confirm(price + " " + pt + "를 쓰고 신청할까요?", "보내기"))) return;
      ctx.act(b, "musicRequest", { title, url: u.value.trim(), videoId: vid, story }, (r) => C.toast(r.message, "ok"));
    };
  }

  Hub.register({
    id: "music", order: 40, icon: "letter", color: "mint", title: "음악 편지",
    teacher: { title: "음악 편지", desc: "신청곡 승인 · 교실 TV 뽑기", render: teacher, badge: (ctx) => ctx.D.music.filter((m) => m.status === "pending").length },
    student: { title: "음악 편지", desc: "포인트로 신청곡 보내기", order: 20, render: student },
  });
})();

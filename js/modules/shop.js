/* =====================================================================
   🛒 포인트 장터
   · 선생님 : 품목(그림·이름·설명·가격·보유 갯수) 만들기 · 그림 자르기 편집 · 받으러 올 친구 · 판매 기록 · 환불
   · 학생   : 수량을 골라 사기 · 🎒 내 보유 물품 ("받으려면 선생님께 가서 말하고 받으세요.")
   · 품목 그림은 정사각형으로 잘라서 따로 저장하고, 기기마다 한 번 받아 두고 써요 (빠르게)
   ===================================================================== */
(function () {
  const esc = C.esc, IK = "hub.shopimg";
  // ---------- 품목 그림 : 기기에 받아 두기 ----------
  let IMG = {}; try { IMG = JSON.parse(localStorage.getItem(IK) || "{}"); } catch (e) {}
  const saveImg = () => { try { localStorage.setItem(IK, JSON.stringify(IMG)); } catch (e) { IMG = {}; } };
  async function loadImgs(items) {
    const need = items.filter((it) => it.imgV && (!IMG[it.id] || IMG[it.id].v !== it.imgV)).map((it) => it.id);
    if (!need.length) return false;
    try {
      const r = await C.call("shopImgs", { ids: need });
      items.forEach((it) => { if (r.imgs && r.imgs[it.id]) IMG[it.id] = { v: it.imgV, d: r.imgs[it.id] }; });
      saveImg(); return true;
    } catch (e) { return false; }
  }
  const pic = (it, cls) => '<div class="shop-pic ' + (cls || "") + '" data-pic="' + esc(it.id) + '">' + (it.imgV && IMG[it.id] && IMG[it.id].v === it.imgV ? '<img alt="" src="' + IMG[it.id].d + '">' : it.imgV ? '<span class="shop-wait">⏳</span>' : '<span class="shop-noimg">🎁</span>') + "</div>";
  const fillPics = (root) => C.$$("[data-pic]", root).forEach((b) => { const x = IMG[b.dataset.pic]; if (x && !b.querySelector("img")) b.innerHTML = '<img alt="" src="' + x.d + '">'; });
  // 🎟 자리 다시 뽑기권 (자리 바꾸기와 연동되는 품목)
  const RR_IMG = "img/reroll-ticket.jpg";
  const isRR = (it) => it && it.kind === "reroll";
  const left = (b) => Math.max(0, (b.qty || 0) - (b.used || 0));
  async function makeReroll(ctx) {
    try {
      C.toast("🎟 자리 다시 뽑기권 만드는 중…");
      const blob = await (await fetch(RR_IMG, { cache: "no-store" })).blob();
      const img = await readFile(blob);
      const item = { name: "자리 다시 뽑기권", desc: "자리 배치 결과가 나오면 선생님께 말하고 자리를 다시 뽑아요", price: 30, stock: -1, active: true, kind: "reroll", img };
      const r = await C.T("shopSave", { item });
      await ctx.refresh(true);
      const saved = (ctx.D.shopItems || []).find((x) => x.id === r.id);
      if (saved) { IMG[r.id] = { v: saved.imgV, d: img }; saveImg(); }
      C.toast("🎟 자리 다시 뽑기권을 만들었어요! 가격은 [✏️ 수정]에서 바꿀 수 있어요.", "ok");
      ctx.render ? ctx.render() : location.reload();
    } catch (x) { C.err(x); }
  }
  const stockTxt = (it) => (it.stock < 0 ? "넉넉해요" : it.stock ? "남은 " + it.stock + "개" : "다 팔렸어요");

  // ---------- 그림 자르기 편집기 (정사각형 · 장터 카드에 보이는 모양 그대로) ----------
  const OUT = 360, BOX = 280;
  function cropper(host, onReady) {
    let img = null, scale = 1, minScale = 1, ox = 0, oy = 0, drag = null, changed = false;
    host.innerHTML = '<div class="crop-wrap"><canvas class="crop-cv" width="' + BOX + '" height="' + BOX + '"></canvas><div class="crop-hint">끌어서 옮기고, 아래 막대로 크게·작게</div></div>' +
      '<div class="row mt"><span>🔍</span><input type="range" class="crop-zoom grow" min="100" max="400" value="100"><button type="button" class="pbtn sm white" data-crop="fit">처음대로</button></div>';
    const cv = host.querySelector("canvas"), g = cv.getContext("2d"), zoom = host.querySelector(".crop-zoom");
    const clamp = () => { const w = img.width * scale, h = img.height * scale; ox = Math.min(0, Math.max(BOX - w, ox)); oy = Math.min(0, Math.max(BOX - h, oy)); };
    const draw = () => {
      g.fillStyle = "#fff"; g.fillRect(0, 0, BOX, BOX);
      if (!img) return;
      g.imageSmoothingQuality = "high"; g.drawImage(img, ox, oy, img.width * scale, img.height * scale);
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1; g.beginPath();
      [BOX / 3, (BOX * 2) / 3].forEach((p) => { g.moveTo(p, 0); g.lineTo(p, BOX); g.moveTo(0, p); g.lineTo(BOX, p); }); g.stroke();
    };
    const fit = () => { minScale = Math.max(BOX / img.width, BOX / img.height); scale = minScale; ox = (BOX - img.width * scale) / 2; oy = (BOX - img.height * scale) / 2; zoom.value = 100; draw(); };
    const setZoom = (z) => { const cx = BOX / 2, cy = BOX / 2, ix = (cx - ox) / scale, iy = (cy - oy) / scale; scale = minScale * z / 100; ox = cx - ix * scale; oy = cy - iy * scale; clamp(); draw(); changed = true; };
    zoom.oninput = () => setZoom(+zoom.value);
    host.querySelector("[data-crop=fit]").onclick = () => { fit(); changed = true; };
    cv.onpointerdown = (e) => { if (!img) return; drag = { x: e.clientX, y: e.clientY, ox, oy }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => { if (!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); clamp(); draw(); changed = true; };
    cv.onpointerup = cv.onpointercancel = () => (drag = null);
    cv.onwheel = (e) => { if (!img) return; e.preventDefault(); zoom.value = Math.max(100, Math.min(400, +zoom.value - Math.sign(e.deltaY) * 10)); setZoom(+zoom.value); };
    draw();
    return {
      load(src) { return new Promise((ok, no) => { const im = new Image(); im.onload = () => { img = im; fit(); changed = true; onReady && onReady(); ok(); }; im.onerror = no; im.src = src; }); },
      has: () => !!img, changed: () => changed && !!img,
      out() { // 보이는 칸 그대로 360×360 JPEG
        const c = document.createElement("canvas"); c.width = c.height = OUT; const k = OUT / BOX, x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, OUT, OUT); x.imageSmoothingQuality = "high"; x.drawImage(img, ox * k, oy * k, img.width * scale * k, img.height * scale * k);
        let q = 0.85, d = c.toDataURL("image/jpeg", q);
        while (d.length > 150000 && q > 0.4) { q -= 0.1; d = c.toDataURL("image/jpeg", q); }
        return d;
      },
    };
  }
  const readFile = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });

  // ======================= 선생님 =======================
  let tab = "items", pickedBuys = new Set();
  async function teacher(el, ctx) {
    const D = ctx.D, pt = esc(ctx.pt()), items = D.shopItems || [], buys = (D.shopBuys || []).slice().sort((a, b) => b.at - a.at);
    const rrIds = {}; items.forEach((it) => { if (isRR(it)) rrIds[it.id] = 1; });
    const own = buys.filter((b) => b.status === "own" && !rrIds[b.itemId]); // 뽑기권은 건네주는 물건이 아니라 자리 뽑기 때 써요
    const rrOwn = buys.filter((b) => b.status === "own" && rrIds[b.itemId] && left(b) > 0);
    const TABS = [["items", "📦 품목"], ["give", "🎁 받으러 올 친구" + (own.length ? " (" + own.length + ")" : "")], ["log", "📜 판매 기록"], ["rr", "🎟 다시 뽑기권"]];
    let body = "";
    if (tab === "items") {
      body = '<div class="row mb"><button class="pbtn green md" id="shAdd">➕ 새 품목</button>' + (Object.keys(rrIds).length ? "" : '<button class="pbtn yellow md" id="shRR">🎟 자리 다시 뽑기권 만들기</button>') + '<span class="small">그림은 정사각형으로 잘라서 넣어요. 보유 갯수를 정하지 않으면 수량 제한 없이 팔아요.</span></div>' +
        (items.length ? '<div class="shop-grid">' + items.map((it) => '<div class="shop-card' + (it.active ? "" : " off") + '" data-id="' + esc(it.id) + '">' + pic(it) +
          '<div class="shop-name">' + esc(it.name) + "</div>" + (it.desc ? '<div class="small">' + esc(it.desc) + "</div>" : "") +
          '<div class="row mt"><span class="shop-price">🪙 ' + C.num(it.price) + " " + pt + '</span><span class="tag ' + (it.stock === 0 ? "bad" : "") + '">' + stockTxt(it) + "</span>" + (it.active ? "" : '<span class="tag gray">숨김</span>') + "</div>" + (isRR(it) ? '<div class="mt"><span class="tag ok">🔄 자리 바꾸기와 연동</span></div>' : "") +
          '<div class="row mt"><button class="pbtn sm white" data-ed="' + esc(it.id) + '">✏️ 수정</button><button class="pbtn sm white" data-hide="' + esc(it.id) + '">' + (it.active ? "🙈 숨기기" : "👀 보이기") + '</button><button class="pbtn sm white" data-del="' + esc(it.id) + '">🗑</button></div></div>').join("") + "</div>"
          : '<div class="empty">아직 품목이 없어요. [➕ 새 품목]으로 만들어 보세요!</div>');
    } else if (tab === "give") {
      const by = {}; own.forEach((b) => (by[b.sid] = by[b.sid] || []).push(b));
      const sids = Object.keys(by).sort((a, b) => ((ctx.stu(a) || {}).num || 0) - ((ctx.stu(b) || {}).num || 0));
      body = sids.length ? '<div class="row mb"><button class="pbtn sm white" id="shAll">모두 고르기</button><button class="pbtn green md" id="shGive">✔ 고른 것 건네줬어요</button><span class="small" id="shN"></span></div>' +
        sids.map((sid) => '<div class="pcard paper mb"><h3 style="margin:0 0 6px">' + esc(ctx.sName(sid)) + ' <span class="small">' + by[sid].reduce((a, b) => a + b.qty, 0) + "개</span></h3>" +
          by[sid].map((b) => '<label class="shop-row"><input type="checkbox" class="gv" value="' + esc(b.id) + '"' + (pickedBuys.has(b.id) ? " checked" : "") + '> <b>' + esc(b.name) + "</b> × " + b.qty + ' <span class="small">' + C.fmt(b.at) + " · " + C.num(b.total) + " " + pt + '</span><span class="grow"></span><button type="button" class="pbtn sm white" data-give="' + esc(b.id) + '">건네줬어요</button><button type="button" class="pbtn sm white" data-ref="' + esc(b.id) + '">환불</button></label>').join("") + "</div>").join("")
        : '<div class="empty">받으러 올 친구가 없어요 🎉</div>';
    } else if (tab === "rr") {
      const by = {}; rrOwn.forEach((b) => { by[b.sid] = (by[b.sid] || 0) + left(b); });
      const sids = Object.keys(by).filter((k) => by[k] > 0).sort((a, b) => ((ctx.stu(a) || {}).num || 0) - ((ctx.stu(b) || {}).num || 0));
      const log = D.rerollLog || [];
      body = (Object.keys(rrIds).length ? "" : '<div class="pcard lemon mb row"><span class="grow">아직 장터에 자리 다시 뽑기권이 없어요.</span><button class="pbtn yellow sm" id="shRR">🎟 만들기</button></div>') +
        '<p class="small">자리 바꾸기 → [🎲 결과 보기] 뒤에 나오는 <b>🔄 자리 다시 뽑기</b>에서 학생을 골라 쓰면 1장씩 줄어들고 아래에 기록돼요.</p>' +
        '<div class="sec-title">🎟 가진 학생</div>' + (sids.length ? '<div class="rr-hold">' + sids.map((sid) => '<div class="rr-chip"><img alt="" src="' + RR_IMG + '"><b>' + esc(ctx.sName(sid)) + '</b><span class="tag">× ' + by[sid] + "</span></div>").join("") + "</div>" : '<div class="empty">뽑기권을 가진 학생이 없어요.</div>') +
        '<div class="sec-title">📜 사용 기록</div>' + (log.length ? '<div class="scroll"><table class="ptable"><thead><tr><th>날짜</th><th>학생</th><th>자리표</th><th class="num">남은 장수</th></tr></thead><tbody>' +
          log.map((l) => "<tr><td>" + C.fmt(l.at) + "</td><td>" + esc(ctx.sName(l.sid)) + "</td><td>" + esc(l.title || "") + '</td><td class="num">' + l.left + "</td></tr>").join("") + "</tbody></table></div>" : '<div class="empty">아직 쓴 기록이 없어요.</div>');
    } else {
      const ST = { own: '<span class="tag warn">받을 것</span>', given: '<span class="tag ok">받음</span>', refunded: '<span class="tag gray">환불</span>', used: '<span class="tag gray">다 씀</span>' };
      body = buys.length ? '<div class="scroll"><table class="ptable"><thead><tr><th>날짜</th><th>학생</th><th>품목</th><th class="num">수량</th><th class="num">' + pt + "</th><th>상태</th><th></th></tr></thead><tbody>" +
        buys.slice(0, 300).map((b) => "<tr><td>" + C.fmt(b.at) + "</td><td>" + esc(ctx.sName(b.sid)) + "</td><td>" + esc(b.name) + '</td><td class="num">' + b.qty + (b.used ? ' <span class="small">(씀 ' + b.used + ")</span>" : "") + '</td><td class="num">' + C.num(b.total) + "</td><td>" + (rrIds[b.itemId] && b.status === "own" ? '<span class="tag">🎟 남은 ' + left(b) + "장</span>" : ST[b.status] || "") + "</td><td>" +
          (b.status === "given" && !rrIds[b.itemId] ? '<button class="pbtn sm white" data-ungive="' + esc(b.id) + '">되돌리기</button>' : b.status === "own" && !b.used ? '<button class="pbtn sm white" data-ref="' + esc(b.id) + '">환불</button>' : "") + "</td></tr>").join("") + "</tbody></table></div>"
        : '<div class="empty">아직 판매 기록이 없어요.</div>';
    }
    el.innerHTML = '<div class="pz-tabs">' + TABS.map(([k, l]) => '<button class="pbtn ' + (tab === k ? "" : "white") + ' md" data-tab="' + k + '">' + l + "</button>").join("") + "</div>" + body;
    if (await loadImgs(items)) fillPics(el);
    const cnt = () => { const n = C.$$(".gv:checked", el).length; if (C.$("#shN")) C.$("#shN").textContent = n ? n + "개 골랐어요" : ""; };
    cnt();
    el.onchange = (e) => { if (e.target.classList.contains("gv")) { if (e.target.checked) pickedBuys.add(e.target.value); else pickedBuys.delete(e.target.value); cnt(); } };
    el.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.tab) { tab = b.dataset.tab; pickedBuys.clear(); return teacher(el, ctx); }
      if (b.id === "shAdd") return edit(ctx, null);
      if (b.id === "shRR") return makeReroll(ctx);
      if (b.dataset.ed) return edit(ctx, items.find((x) => x.id === b.dataset.ed));
      if (b.dataset.hide) { const it = items.find((x) => x.id === b.dataset.hide); return ctx.fast("shopSave", { item: Object.assign({}, it, { active: !it.active, img: null }) }, (D2) => { const x = D2.shopItems.find((y) => y.id === it.id); if (x) x.active = !it.active; }, it.active ? "학생 화면에서 숨겼어요" : "다시 보여요"); }
      if (b.dataset.del) { const it = items.find((x) => x.id === b.dataset.del); if (await C.confirm("'" + it.name + "' 품목을 지울까요? (이미 산 기록은 남아요)", "지우기", true)) ctx.fast("shopDelete", { id: it.id }, (D2) => { D2.shopItems = D2.shopItems.filter((y) => y.id !== it.id); }, "지웠어요"); return; }
      if (b.id === "shAll") { const all = C.$$(".gv", el), on = all.some((x) => !x.checked); all.forEach((x) => { x.checked = on; if (on) pickedBuys.add(x.value); else pickedBuys.delete(x.value); }); return cnt(); }
      const give = (ids, undo) => ctx.fast("shopGive", { ids, undo: !!undo }, (D2) => D2.shopBuys.forEach((x) => { if (ids.indexOf(x.id) >= 0) { x.status = undo ? "own" : "given"; x.givenAt = undo ? null : Date.now(); } }), undo ? "되돌렸어요" : "🎁 " + ids.length + "개 건네줬어요");
      if (b.id === "shGive") { const ids = Array.from(pickedBuys); if (!ids.length) return C.toast("건네준 것을 골라 주세요"); pickedBuys.clear(); return give(ids); }
      if (b.dataset.give) { e.preventDefault(); pickedBuys.delete(b.dataset.give); return give([b.dataset.give]); }
      if (b.dataset.ungive) return give([b.dataset.ungive], true);
      if (b.dataset.ref) {
        e.preventDefault();
        const x = buys.find((y) => y.id === b.dataset.ref);
        if (await C.confirm(ctx.sName(x.sid) + "의 '" + x.name + " × " + x.qty + "'을 환불할까요?\n" + x.total + " " + ctx.pt() + "를 돌려주고 수량도 되돌려요.", "환불", true))
          ctx.act(null, "shopRefund", { id: x.id }, "환불했어요");
      }
    };
  }

  async function edit(ctx, it) {
    it = it || { name: "", desc: "", price: 10, stock: -1, active: true };
    let cr = null, removeImg = false;
    const v = await C.modal("<h3>" + (it.id ? "✏️ 품목 고치기" : "➕ 새 품목") + "</h3>" +
      '<div class="shop-edit"><div class="shop-edit-pic"><div id="crHost"></div>' +
      '<div class="row mt"><label class="pbtn sm white" style="cursor:pointer">🖼 그림 고르기<input type="file" accept="image/*" id="crFile" hidden></label>' + (it.imgV ? '<button type="button" class="pbtn sm white" id="crDel">그림 빼기</button>' : "") + "</div>" +
      '<p class="small">장터 카드에는 <b>네모 칸 안</b>만 보여요.</p></div><div class="grow">' +
      '<div class="field"><label>품목 이름</label><input class="pinput" name="name" maxlength="30" value="' + esc(it.name) + '" placeholder="예) 자리 바꾸기 쿠폰"></div>' +
      '<div class="field"><label>설명 (안 써도 돼요)</label><input class="pinput" name="desc" maxlength="80" value="' + esc(it.desc || "") + '" placeholder="예) 원하는 친구와 하루 짝꿍"></div>' +
      '<div class="field"><label>가격 (' + esc(ctx.pt()) + ')</label><input class="pinput" name="price" type="number" min="0" max="9999" value="' + (it.price || 0) + '"></div>' +
      '<div class="field"><label class="check" style="margin:0"><input type="checkbox" name="lim"' + (it.stock >= 0 ? " checked" : "") + "> 보유 갯수 정하기 (다 팔리면 못 사요)</label>" +
      '<input class="pinput mt" name="stock" type="number" min="0" max="9999" value="' + (it.stock >= 0 ? it.stock : 10) + '"' + (it.stock >= 0 ? "" : " hidden") + "></div>" +
      '<label class="check"><input type="checkbox" name="active"' + (it.active !== false ? " checked" : "") + "> 학생 화면에 보이기</label></div></div>" +
      '<div class="row end mt"><button class="pbtn white md" data-close="no">취소</button><button class="pbtn md" data-close="ok">저장</button></div>', {
      wide: true,
      collect: (ov) => { const q = (n) => ov.querySelector("[name=" + n + "]"); return { name: q("name").value, desc: q("desc").value, price: q("price").value, stock: q("lim").checked ? q("stock").value : -1, active: q("active").checked }; },
      onOpen: (ov) => {
        cr = cropper(ov.querySelector("#crHost"));
        if (it.imgV && IMG[it.id]) cr.load(IMG[it.id].d).then(() => {}).catch(() => {});
        ov.querySelector("[name=lim]").onchange = (e) => (ov.querySelector("[name=stock]").hidden = !e.target.checked);
        ov.querySelector("#crFile").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 15e6) return C.toast("그림 파일이 너무 커요 (15MB까지)", "error"); try { await cr.load(await readFile(f)); removeImg = false; } catch (x) { C.toast("그림을 열지 못했어요", "error"); } };
        if (ov.querySelector("#crDel")) ov.querySelector("#crDel").onclick = () => { removeImg = true; ov.querySelector("#crHost").innerHTML = '<div class="empty">그림을 뺄게요 (저장하면 적용)</div>'; cr = null; };
      },
    });
    if (!v) return;
    if (!v.name.trim()) return C.toast("품목 이름을 적어 주세요", "error");
    const item = Object.assign({ id: it.id }, v, { img: removeImg ? "" : cr && cr.changed() ? cr.out() : null });
    try {
      C.toast("저장 중…");
      const r = await C.T("shopSave", { item });
      if (item.img) { IMG[r.id] = { v: -1, d: item.img }; } // (서버 버전이 오면 다시 맞춰요)
      await ctx.refresh(true);
      const saved = (ctx.D.shopItems || []).find((x) => x.id === r.id);
      if (saved && item.img) { IMG[r.id] = { v: saved.imgV, d: item.img }; saveImg(); }
      C.toast("🛒 '" + v.name + "' 저장했어요", "ok");
      ctx.render ? ctx.render() : location.reload();
    } catch (x) { C.err(x); }
  }

  // ======================= 학생 =======================
  async function student(el, ctx) {
    const me = ctx.me, pt = esc(ctx.pt()), sh = me.shop || { items: [], mine: [] }, items = sh.items;
    const own = sh.mine.filter((b) => b.status === "own" && left(b) > 0), got = sh.mine.filter((b) => b.status === "given" || b.status === "used" || (b.used > 0));
    const sum = {}; own.forEach((b) => { (sum[b.itemId] = sum[b.itemId] || { name: b.name, qty: 0, itemId: b.itemId }).qty += left(b); });
    el.innerHTML =
      '<div class="pcard lemon row mb"><span class="grow">🪙 내 ' + pt + " <b>" + C.num(me.balance) + "</b></span><a class=\"pbtn sm white\" href=\"#shop\" id=\"toBag\">🎒 내 보유 물품 " + own.reduce((a, b) => a + left(b), 0) + "개</a></div>" +
      (items.length ? '<div class="shop-grid">' + items.map((it) => {
        const out = it.stock === 0, max = Math.max(1, Math.min(30, it.stock < 0 ? 30 : it.stock));
        return '<div class="shop-card" data-id="' + esc(it.id) + '">' + pic(it) + '<div class="shop-name">' + esc(it.name) + "</div>" + (it.desc ? '<div class="small">' + esc(it.desc) + "</div>" : "") +
          '<div class="row mt"><span class="shop-price">🪙 ' + C.num(it.price) + '</span><span class="tag ' + (out ? "bad" : "") + '">' + stockTxt(it) + "</span></div>" +
          (out ? "" : '<div class="shop-qty mt"><button type="button" class="qb" data-q="-1">−</button><input type="number" class="qn" min="1" max="' + max + '" value="1" inputmode="numeric"><button type="button" class="qb" data-q="1">＋</button><span class="small">개</span></div>' +
            '<button class="pbtn green md mt shop-buy" data-buy="' + esc(it.id) + '" style="width:100%"></button>') + "</div>";
      }).join("") + "</div>" : '<div class="empty">아직 장터에 물건이 없어요. 곧 열릴 거예요!</div>') +
      '<div class="sec-title" id="bag">🎒 내 보유 물품</div><div class="pcard paper">' +
      '<div class="pcard sky mb center"><b>🙋 받으려면 선생님께 가서 말하고 받으세요.</b></div>' +
      (Object.keys(sum).length ? '<div class="shop-bag">' + Object.values(sum).map((x) => { const it = items.find((y) => y.id === x.itemId) || { id: x.itemId, imgV: 0 }; return '<div class="shop-bag-it">' + pic(it, "sm") + "<div><b>" + esc(x.name) + '</b><div class="shop-cnt">× ' + x.qty + "</div>" + (isRR(it) ? '<div class="small">자리 배치 결과가 나오면 선생님께 말하고 써요</div>' : "") + "</div></div>"; }).join("") + "</div>"
        : '<div class="empty">아직 받을 물건이 없어요.</div>') +
      (got.length ? '<details class="mt"><summary>✅ 받은 물건' + (got.some((b) => b.used > 0) ? " · 쓴 뽑기권" : "") + " (" + got.length + ")</summary>" + got.map((b) => '<div class="small">' + C.fmt(b.givenAt || b.at) + " · " + esc(b.name) + (b.used ? " · " + b.used + "장 씀" + (left(b) ? " (남은 " + left(b) + "장)" : "") : " × " + b.qty) + "</div>").join("") + "</details>" : "") + "</div>";
    if (C.$("#toBag")) C.$("#toBag").onclick = (e) => { e.preventDefault(); C.$("#bag").scrollIntoView({ behavior: "smooth" }); };
    const upd = (card) => {
      const it = items.find((x) => x.id === card.dataset.id), inp = card.querySelector(".qn"), bt = card.querySelector(".shop-buy"); if (!inp) return;
      const max = +inp.max; let q = Math.max(1, Math.min(max, parseInt(inp.value, 10) || 1)); if (String(q) !== inp.value && document.activeElement !== inp) inp.value = q;
      const tot = q * it.price, ok = me.balance >= tot;
      bt.disabled = !ok; bt.textContent = ok ? "🛒 " + q + "개 사기 · " + C.num(tot) + " " + ctx.pt() : ctx.pt() + "가 부족해요 (" + C.num(tot) + " 필요)";
    };
    C.$$(".shop-card", el).forEach(upd);
    el.oninput = (e) => { const c = e.target.closest(".shop-card"); if (c && e.target.classList.contains("qn")) upd(c); };
    el.onchange = (e) => { const c = e.target.closest(".shop-card"); if (c && e.target.classList.contains("qn")) { e.target.value = Math.max(1, Math.min(+e.target.max, parseInt(e.target.value, 10) || 1)); upd(c); } };
    el.onclick = async (e) => {
      const qb = e.target.closest(".qb");
      if (qb) { const c = qb.closest(".shop-card"), inp = c.querySelector(".qn"); inp.value = Math.max(1, Math.min(+inp.max, (parseInt(inp.value, 10) || 1) + +qb.dataset.q)); return upd(c); }
      const bb = e.target.closest("[data-buy]"); if (!bb) return;
      const c = bb.closest(".shop-card"), it = items.find((x) => x.id === bb.dataset.buy), q = Math.max(1, Math.min(+c.querySelector(".qn").max, parseInt(c.querySelector(".qn").value, 10) || 1));
      if (!(await C.confirm("'" + it.name + "' " + q + "개를 " + C.num(q * it.price) + " " + ctx.pt() + "로 살까요?", "사기"))) return;
      if (!ctx.fast) return ctx.act(bb, "shopBuy", { itemId: it.id, qty: q }, (r) => C.toast(r.message, "ok"));
      ctx.fast("shopBuy", { itemId: it.id, qty: q }, (M) => {
        M.balance -= q * it.price;
        const x = M.shop.items.find((y) => y.id === it.id); if (x && x.stock >= 0) x.stock -= q;
        M.shop.mine = [{ id: "tmp" + Date.now(), itemId: it.id, name: it.name, qty: q, total: q * it.price, status: "own", at: Date.now() }].concat(M.shop.mine || []);
      }, isRR(it) ? "🎟 " + it.name + " " + q + "장! 자리 배치 결과가 나오면 선생님께 말하고 써요." : "🛒 " + it.name + " " + q + "개! 선생님께 가서 말하고 받으세요.");
    };
    if (await loadImgs(items.concat(own.map((b) => items.find((y) => y.id === b.itemId)).filter(Boolean)))) fillPics(el);
  }

  Hub.register({ id: "shop", order: 23, icon: "coin", color: "lemon", title: "포인트 장터",
    teacher: { title: "포인트 장터", desc: "품목 · 그림 · 가격 · 받으러 올 친구", render: teacher },
    student: { title: "포인트 장터", desc: "포인트로 물건 사기 · 내 보유 물품", order: 15, render: student } });
})();

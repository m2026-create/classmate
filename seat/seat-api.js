/* =====================================================================
   🪑 자리 바꾸기 — 웹 연결부
   원래 컴퓨터 프로그램(Electron)이 쓰던 window.api 를 웹에서 똑같이 쓸 수 있게 바꿔 줘요.
   · 저장 : 선생님 구글 시트 (학급 허브 서버, 선생님 비밀번호로만)
   · 파일 : 내려받기 / 파일 고르기
   · 자리 배치 창 : 새 창 + BroadcastChannel 로 선생님 창과 주고받기
   ===================================================================== */
(function () {
  const IS_DISPLAY = new URLSearchParams(location.search).get("display") === "1";
  const ch = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("classhub-seat") : null;
  const listeners = { state: [], command: [], event: [] };
  let displayState = null, displayWin = null, lastAlive = 0;

  const T = (a, d) => C.T(a, d);
  window.SeatHub = { students: [], pick: null, pub: null, tickets: {}, loaded: false };

  /* ⚡ 이 컴퓨터에 먼저 저장 → 화면은 바로, 구글 시트에는 뒤에서 조용히 (백업 겸 다른 컴퓨터와 맞추기)
     · hub.seat.store  : 자리바꾸기 자료 { tok, data, at, synced }
     · hub.seat.hub    : 학급 허브 명단(이름·번호·성별) 사본 — 화면을 바로 그리려고
     · hub.seat.outbox : 아직 시트에 못 올린 배치 기록 (인터넷이 끊겨도 잃어버리지 않게) */
  const LS = { store: "hub.seat.store", hub: "hub.seat.hub", outbox: "hub.seat.outbox" };
  const tokTag = () => (C.tTok() || "").slice(-12);
  const lget = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && v.tok === tokTag() ? v : null; } catch (e) { return null; } };
  const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(Object.assign({ tok: tokTag() }, v))); return true; } catch (e) { return false; } };
  let lastSynced = "";

  function needLogin() {
    document.body.innerHTML = '<div style="font:20px sans-serif;padding:40px;text-align:center">선생님 로그인이 필요해요.<br><br><a href="teacher.html">선생님 관리실로 가기</a></div>';
    throw new Error("AUTH");
  }
  C.onAuthLost = () => { if (!IS_DISPLAY) location.href = "teacher.html"; };

  function download(name, bytes, type) {
    const blob = new Blob([bytes], { type: type || "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return name;
  }

  // 시트 저장 : 3초 동안 더 바뀌는 게 없으면 마지막 것만 올려요
  let pending = null, busy = false, timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(flush, 3000); }
  async function flush() {
    if (busy || !pending) return;
    const data = pending, txt = JSON.stringify(data);
    if (txt === lastSynced) { pending = null; return; }
    busy = true; pending = null;
    try {
      const r = await T("seatSave", { data });
      if (r && r.stale) { if (window.SeatToast) SeatToast("다른 컴퓨터에서 더 최근에 바꾼 자료가 있어 그것으로 맞췄어요."); await pullServer(true); }
      else { lastSynced = txt; const l = lget(LS.store); if (l) lset(LS.store, Object.assign(l, { synced: true })); }
    } catch (e) { pending = pending || data; setTimeout(flush, 10000); } // 실패하면 10초 뒤 다시
    busy = false;
    if (pending) schedule();
  }
  function flushNow() { // 창을 닫거나 다른 탭으로 갈 때
    clearTimeout(timer);
    if (!pending) return;
    try {
      const req = JSON.stringify({ action: "seatSave", token: C.tTok(), data: { data: pending } });
      if (C.demo && window.DEMO_API) window.DEMO_API(JSON.parse(req));
      else if (navigator.sendBeacon) navigator.sendBeacon(window.APP_CONFIG.API_URL, new Blob([req], { type: "text/plain;charset=utf-8" }));
      lastSynced = JSON.stringify(pending); pending = null;
    } catch (e) {}
  }
  if (!IS_DISPLAY) {
    document.addEventListener("visibilitychange", () => { if (document.hidden) flushNow(); });
    window.addEventListener("pagehide", flushNow);
  }

  // 배치 기록 : 이 컴퓨터 상자에 넣고 → 시트로 올리기 (실패하면 다시)
  const outbox = () => (lget(LS.outbox) || { list: [] }).list;
  const setOutbox = (list) => lset(LS.outbox, { list });
  let sending = false;
  async function sendOutbox() {
    if (sending) return;
    sending = true;
    try {
      for (const rec of outbox()) {
        await T("seatHistSave", { record: rec });
        setOutbox(outbox().filter((x) => x.file !== rec.file || x.updatedAt !== rec.updatedAt));
      }
    } catch (e) { setTimeout(sendOutbox, 10000); }
    sending = false;
  }

  // 서버(시트)에서 학급 허브 명단·선택권·자리 고르기와 자리 자료 받아오기
  async function pullServer(adopt) {
    const r = await T("seatInit");
    Object.assign(window.SeatHub, { students: r.students || [], pick: r.pick || null, pub: r.pub || null, tickets: r.tickets || {}, loaded: true });
    lset(LS.hub, { students: window.SeatHub.students, tickets: window.SeatHub.tickets, pub: window.SeatHub.pub });
    const local = lget(LS.store), srv = r.store;
    const srvAt = (srv && srv.__at) || 0, locAt = (local && local.data && local.data.__at) || 0;
    if (srv && (adopt || srvAt > locAt)) { lset(LS.store, { data: srv, synced: true }); lastSynced = JSON.stringify(srv); window.api._lastBody = JSON.stringify(Object.assign({}, srv, { __at: 0 })); return { store: srv, changed: true }; }
    if (local && local.data && (!srv || locAt > srvAt) && !local.synced) { pending = local.data; schedule(); }
    return { store: (local && local.data) || srv, changed: false };
  }

  if (ch) ch.onmessage = (e) => {
    const m = e.data || {};
    if (IS_DISPLAY) {
      if (m.t === "state") { displayState = m.state; listeners.state.forEach((f) => f(m.state)); }
      if (m.t === "cmd") listeners.command.forEach((f) => f(m.cmd));
      if (m.t === "close") window.close();
    } else {
      if (m.t === "hello") { lastAlive = Date.now(); if (displayState) ch.postMessage({ t: "state", state: displayState }); }
      if (m.t === "alive") lastAlive = Date.now();
      if (m.t === "event") { if (m.ev && m.ev.type === "closed") lastAlive = 0; listeners.event.forEach((f) => f(m.ev)); }
    }
  };
  if (IS_DISPLAY && ch) {
    setInterval(() => ch.postMessage({ t: "alive" }), 2000);
    window.addEventListener("beforeunload", () => ch.postMessage({ t: "event", ev: { type: "closed" } }));
  }
  // 자리표 위 버튼 줄 높이에 맞춰 자리표 위치 맞추기
  window.addEventListener("DOMContentLoaded", () => {
    const tb = document.getElementById("board-toolbar");
    if (tb && window.ResizeObserver) new ResizeObserver(() => document.body.style.setProperty("--tbh", tb.offsetHeight + "px")).observe(tb);
  });
  const displayAlive = () => (displayWin && !displayWin.closed) || Date.now() - lastAlive < 5000;

  window.api = {
    async getStore() {
      try { await C.ready(); } catch (e) {}
      if (!C.tTok()) needLogin();
      const local = lget(LS.store), hub = lget(LS.hub);
      if (local && local.data && hub) {
        // 지난 자료로 바로 시작 → 시트와는 뒤에서 맞추기
        Object.assign(window.SeatHub, { students: hub.students || [], tickets: hub.tickets || {}, pub: hub.pub || null, loaded: true });
        lastSynced = local.synced ? JSON.stringify(local.data) : "";
        window.api._lastBody = JSON.stringify(Object.assign({}, local.data, { __at: 0 }));
        pullServer(false).then((r) => { if (window.SeatOnServer) window.SeatOnServer(r.changed ? r.store : null); })
          .catch((e) => { if (e.code === "AUTH_T") needLogin(); });
        setTimeout(sendOutbox, 1500);
        return local.data;
      }
      try { const r = await pullServer(false); setTimeout(sendOutbox, 1500); if (r.store) window.api._lastBody = JSON.stringify(Object.assign({}, r.store, { __at: 0 })); return r.store; }
      catch (e) { if (e.code === "AUTH_T") needLogin(); throw e; }
    },
    saveStore(data) {
      // 내용이 그대로면 저장하지 않아요 (시간 표시만 다른 경우)
      const body = JSON.stringify(Object.assign({}, data, { __at: 0 }));
      if (body === this._lastBody) return Promise.resolve(true);
      this._lastBody = body;
      const copy = JSON.parse(JSON.stringify(data));
      copy.__at = Date.now();
      data.__at = copy.__at;
      if (!lset(LS.store, { data: copy, synced: false }) && window.SeatToast) SeatToast("⚠️ 이 컴퓨터 저장 공간이 부족해요. 시트에만 저장할게요.");
      pending = copy; schedule();
      return Promise.resolve(true);
    },
    saveStoreSync(data) { this.saveStore(data); flushNow(); return true; },
    async getPaths() { return { dataDir: "선생님 구글 시트 (학급 허브)", programDir: "", dev: false }; },
    async openFolder() { return true; },
    async showFile() { return true; },

    async listHistory() {
      const box = outbox();
      let srv = [];
      try { srv = await T("seatHistList"); } catch (e) { if (!box.length) throw e; }
      const ids = new Set(srv.map((h) => h.file));
      const mine = box.filter((r) => !ids.has(r.file)).map((r) => ({ file: r.file, id: r.file, mode: r.mode, title: r.title, rosterId: r.rosterId, rosterName: r.rosterName, layoutName: r.layoutName, count: (r.students || []).length, createdAt: r.createdAt }));
      return mine.reverse().concat(srv);
    },
    async getHistory(file) { const b = outbox().filter((r) => r.file === file).pop(); return b ? JSON.parse(JSON.stringify(b)) : T("seatHistGet", { file }); },
    saveHistory(record) {
      // 바로 번호를 정해 돌려주고, 시트에는 뒤에서 올려요
      const r = JSON.parse(JSON.stringify(record)); delete r.report;
      r.file = r.file || r.id || "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      r.updatedAt = new Date().toISOString();
      setOutbox(outbox().filter((x) => x.file !== r.file).concat([r]));
      sendOutbox();
      return Promise.resolve(r.file);
    },
    async deleteHistory(file) { setOutbox(outbox().filter((x) => x.file !== file)); return T("seatHistDelete", { file }); },

    openExcel() {
      return new Promise((resolve) => {
        const inp = document.createElement("input");
        inp.type = "file"; inp.accept = ".xlsx,.xls,.csv";
        inp.onchange = async () => { const f = inp.files[0]; resolve(f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null); };
        inp.click();
      });
    },
    async saveRosterOriginal() { return true; },
    async exportBytes(name, bytes) { return download(name, bytes); },
    async saveAs(defaultName, bytes) { return download(defaultName, bytes); },
    async exportPng() { return ""; },

    async backupNow() { return T("seatBackupNow"); },
    listBackups: () => T("seatBackupList"),
    restoreBackup: (name) => T("seatBackupRestore", { name }),

    async setFullscreen(on) {
      try { if (on) await document.documentElement.requestFullscreen(); else if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {}
      return true;
    },
    onFullscreenChanged(cb) { document.addEventListener("fullscreenchange", () => cb(!!document.fullscreenElement)); },
    async createShortcut() { return { ok: false, msg: "웹에서는 필요 없어요." }; },

    // ----- 자리 배치 창 (새 창) -----
    async displayOpen(state) {
      displayState = state;
      if (!displayAlive()) {
        displayWin = window.open("seat.html?display=1", "classhub-seat-display", "popup,width=1280,height=800");
        if (!displayWin) { if (window.SeatToast) SeatToast("팝업이 막혀 있어요. 주소창 오른쪽에서 팝업을 허용해 주세요."); return false; }
      } else if (displayWin && !displayWin.closed) displayWin.focus();
      if (ch) ch.postMessage({ t: "state", state });
      return true;
    },
    async displayUpdate(state) { displayState = state; if (ch) ch.postMessage({ t: "state", state }); return true; },
    async displayClose() { if (ch) ch.postMessage({ t: "close" }); lastAlive = 0; displayWin = null; return true; },
    async displayIsOpen() { return displayAlive(); },
    displayGetState() {
      if (!ch) return Promise.resolve(null);
      return new Promise((resolve) => {
        let done = false;
        const f = (st) => { if (!done) { done = true; resolve(st); } };
        listeners.state.push(f);
        ch.postMessage({ t: "hello" });
        setTimeout(() => f(null), 1500);
      });
    },
    async displayCommand(cmd) { if (ch) ch.postMessage({ t: "cmd", cmd }); return true; },
    sendDisplayEvent(ev) { if (ch) ch.postMessage({ t: "event", ev }); },
    onDisplayState(cb) { listeners.state.push(cb); },
    onDisplayCommand(cb) { listeners.command.push(cb); },
    onDisplayEvent(cb) { listeners.event.push(cb); },

    // ----- 학급 허브와 연결 (새 기능) -----
    publish: (record) => T("seatPublish", { record }),
    unpublish: () => T("seatUnpublish"),
    pickOpen: (plan) => T("seatPickOpen", { plan }),
    pickGet: () => T("seatPickGet"),
    pickUpdate: (fixed) => T("seatPickUpdate", { fixed }),
    pickClose: () => T("seatPickClose"),
    rerollList: () => T("rerollList"),
    rerollUse: (d) => T("rerollUse", d),
  };
})();

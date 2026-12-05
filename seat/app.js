(() => {
  'use strict';
  const api = window.api;
  const IS_DISPLAY = new URLSearchParams(location.search).get('display') === '1';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const ICON = {
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    shrink: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 1.5v2M12 20.5v2"/></svg>'
  };
  const MODES = {
    classroom: { label: '교실 자리 정하기', icon: '🏫' },
    bus: { label: '버스 자리 정하기', icon: '🚌' },
    lab: { label: '교과실 정하기', icon: '🔬' }
  };
  const KIND_NAME = { bundan: '분단형', moduem: '모둠형', free: '자유대형' };
  const REL = {
    good: { icon: '👍', label: '좋음', desc: '짝이나 바로 옆·앞뒤에 앉도록 살짝 도와줘요. (다른 조건보다 약하게 반영)' },
    bad: { icon: '👎', label: '나쁨', desc: '짝이 되거나 바로 옆·앞뒤·대각선에 붙어 앉지 않게 해요.' },
    apart: { icon: '⛔', label: '꼭 떨어뜨리기', desc: '2칸 이내, 같은 모둠에 앉지 않도록 가장 강하게 막아요.' }
  };
  const COMMON = { title: '', genderMode: 'random', genderOrder: 'MF', colGender: {}, avoidPrev: false, effect: 'effect', fixedEnabled: false };
  const MODE_DEFAULTS = {
    classroom: { kind: 'bundan', presetId: '2-2-2', rows: 0, groupsPerRow: 0, customGrid: null, freeGrid: null },
    bus: { presetId: '45인승', busGrid: null },
    lab: { presetId: '4인 모둠 8개', lab: null, labGrid: null }
  };
  const nextColG = (v) => (v === '남' ? '여' : v === '여' ? '' : '남');
  const DEFAULT_SETTINGS = {
    theme: 'fresh', genderColor: false, seatColor: { base: '', boy: '#9DCBFF', girl: '#FFB9D3' },
    revealSpeed: 'normal', nameScale: 'normal', teacherView: false, autoDisplay: true,
    useRelations: true, strength: 'normal'
  };
  const THEME_BASE = { classic: '#FFF200', fresh: '#FFE45C' };
  const SWATCH = {
    base: ['#FFF200', '#FFE45C', '#FFFFFF', '#D9F99D', '#FDE68A'],
    boy: ['#9DCBFF', '#60A5FA', '#A5F3FC', '#C7D2FE', '#BBF7D0'],
    girl: ['#FFB9D3', '#F9A8D4', '#FECACA', '#E9D5FF', '#FED7AA']
  };

  let S = null;
  let PATHS = {};
  const HUB_ID = 'hub'; // 학급 허브 학생 계정과 연결된 명단
  const isHub = (r) => !!r && r.id === HUB_ID;
  let isFs = false;
  const ui = {
    page: 'classroom', rosterId: null, relRosterId: null, relA: null, relTool: 'good',
    history: null, backups: null, board: null, displayOpen: false, displayRec: null, swapSel: null
  };
  // 자리 배치 창(팝업) 상태
  const P = { session: null, fixed: {}, pairs: [], colGender: {}, rec: null, sel: null, fixMode: false, editMode: false, colMode: false, blockMode: false, view: false, pick: null, pickTimer: null, pickKeys: {} };

  // ---------- 저장소 ----------
  function newRoster(name) {
    return { id: uid('r'), name, students: [], relations: [], pairs: [], fixedBy: {}, createdAt: new Date().toISOString() };
  }
  function migrate(d) {
    d = d && typeof d === 'object' ? d : {};
    d.version = 2;
    d.rosters = Array.isArray(d.rosters) ? d.rosters : [];
    if (!d.rosters.length) d.rosters.push(newRoster('1번 명단'));
    for (const r of d.rosters) {
      r.students = Array.isArray(r.students) ? r.students : [];
      r.relations = Array.isArray(r.relations) ? r.relations : [];
      r.pairs = Array.isArray(r.pairs) ? r.pairs : [];
      if (r.fixed && r.fixed.sig && !r.fixedBy) r.fixedBy = { classroom: r.fixed };
      delete r.fixed;
      r.fixedBy = r.fixedBy && typeof r.fixedBy === 'object' ? r.fixedBy : {};
    }
    const old = d.config || {};
    d.configs = d.configs && typeof d.configs === 'object' ? d.configs : {};
    for (const m of Object.keys(MODES)) {
      const c = Object.assign({}, clone(COMMON), clone(MODE_DEFAULTS[m]), m === 'classroom' ? old : {}, d.configs[m] || {});
      if (!c.colGender || typeof c.colGender !== 'object' || Array.isArray(c.colGender)) c.colGender = {};
      d.configs[m] = c;
    }
    const s = d.settings || {};
    d.settings = Object.assign({}, DEFAULT_SETTINGS, {
      useRelations: old.useRelations !== undefined ? old.useRelations : true,
      strength: old.strength || 'normal',
      genderColor: !!s.showGender
    }, s);
    d.settings.seatColor = Object.assign({}, DEFAULT_SETTINGS.seatColor, s.seatColor || {});
    delete d.settings.showGender;
    delete d.config;
    if (!d.rosters.find((r) => r.id === d.activeRosterId)) d.activeRosterId = d.rosters[0].id;
    if (!MODES[d.mode]) d.mode = 'classroom';
    return d;
  }
  // 학급 허브 학생 계정 → '우리 반 (학급 허브)' 명단 (이름·번호·성별은 허브에서만 바꿔요)
  function syncHubRoster() {
    const hub = window.SeatHub;
    if (!hub || !hub.loaded || !Array.isArray(hub.students)) return; // (학급 허브 명단을 받기 전에는 그대로 둬요)
    let r = rosterById(HUB_ID), fresh = false;
    if (!r) {
      r = newRoster('우리 반 (학급 허브)'); r.id = HUB_ID; fresh = true;
      // 처음 만들 때 비어 있는 기본 명단은 정리
      S.rosters = S.rosters.filter((x) => x.students.length || x.relations.length);
      S.rosters.unshift(r);
    }
    const old = Object.fromEntries(r.students.map((x) => [x.id, x]));
    r.name = '우리 반 (학급 허브)';
    const gk = (g) => (g === 'M' || g === '남' ? '남' : g === 'F' || g === '여' ? '여' : ''); // (학급 허브 성별 → 남/여)
    r.students = hub.students.map((h) => ({ id: h.id, num: h.num, name: h.name, gender: gk(h.gender), front: !!(old[h.id] && old[h.id].front) }));
    const ids = new Set(r.students.map((x) => x.id));
    r.relations = r.relations.filter((x) => ids.has(x.a) && ids.has(x.b));
    r.pairs = (r.pairs || []).filter((x) => ids.has(x[0]) && ids.has(x[1]));
    if (fresh || !rosterById(S.activeRosterId)) S.activeRosterId = HUB_ID;
  }
  const hubLocked = (r) => { if (isHub(r)) { toast('이 명단은 학급 허브 학생 계정과 연결돼 있어요. 이름·번호·성별은 [선생님 관리실 → 학생 계정]에서 바꿔요.'); return true; } return false; };

  let saveTimer = null;
  function save() {
    if (IS_DISPLAY) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; api.saveStore(S); }, 800);
  }
  if (!IS_DISPLAY) {
    window.addEventListener('beforeunload', () => {
      if (saveTimer) { clearTimeout(saveTimer); api.saveStoreSync(S); }
    });
  }

  const rosterById = (id) => (S.rosters || []).find((r) => r.id === id);
  const activeRoster = () => rosterById(S.activeRosterId) || S.rosters[0];
  const curRoster = () => rosterById(ui.rosterId) || S.rosters[0];
  const curStudent = (t) => curRoster().students.find((s) => s.id === t.closest('tr').dataset.sid);
  const validStudents = (r) => r.students.filter((s) => s.name);
  const curMode = () => (MODES[ui.page] ? ui.page : S.mode);
  const cfg = () => S.configs[curMode()];
  function validPairs(r) {
    const ids = new Set(validStudents(r).map((s) => s.id));
    return (r.pairs || []).filter((p) => ids.has(p[0]) && ids.has(p[1]) && p[0] !== p[1]);
  }
  const genderCount = (list) => ({
    m: list.filter((s) => s.gender === '남').length,
    f: list.filter((s) => s.gender === '여').length,
    u: list.filter((s) => !s.gender).length
  });
  const snapshot = (list) => list.map((s) => ({ id: s.id, num: s.num, name: s.name, gender: s.gender || '', front: !!s.front }));
  const gridSig = (grid) => Seating.normalizeGrid(grid).join('/');

  function getFixed(roster, mode, grid) {
    const f = roster && roster.fixedBy && roster.fixedBy[mode];
    if (!f || f.sig !== gridSig(grid)) return {};
    const ids = new Set(roster.students.map((s) => s.id));
    const out = {};
    for (const [k, sid] of Object.entries(f.seats || {})) if (ids.has(sid)) out[k] = sid;
    return out;
  }
  function setFixed(roster, mode, grid, seats) {
    if (!roster) return;
    roster.fixedBy = roster.fixedBy || {};
    roster.fixedBy[mode] = { sig: gridSig(grid), seats };
    save();
  }

  // 모드별 대형 → 좌석판
  function buildLayout(mode, c, n) {
    if (mode === 'bus') {
      return { grid: c.busGrid || Seating.busGrid(c.presetId), kind: 'bus', name: `버스 ${c.presetId}${c.busGrid ? ' (편집)' : ''}` };
    }
    if (mode === 'lab') {
      const lab = c.lab || Seating.labPreset(c.presetId);
      const base = Seating.labGrid(lab);
      const grid = c.labGrid && c.labGrid.length ? c.labGrid : base.grid;
      const name = (c.lab ? `교과실 모둠 ${lab.tables.length}개` : `교과실 ${c.presetId}`) + (c.lab || c.labGrid ? ' (편집)' : '');
      return { grid, kind: 'lab', groups: Seating.labGroups(grid, lab.tables), tables: lab.tables, name };
    }
    let name = KIND_NAME[c.kind] || '';
    if (c.kind !== 'free') name += ' ' + c.presetId;
    if (c.customGrid) name += ' (자유 변경)';
    return { grid: Seating.buildGrid(c, n), kind: c.kind, name };
  }
  function defaultTitle(mode) {
    const d = new Date();
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${mode === 'bus' ? '버스 자리' : mode === 'lab' ? '교과실 자리' : '자리바꾸기'}`;
  }
  function fmtDate(iso) {
    const d = new Date(iso), p = (n) => String(n).padStart(2, '0');
    return isNaN(d) ? '' : `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function applyTheme() {
    const t = S.settings.theme === 'classic' ? 'classic' : 'fresh';
    document.body.classList.toggle('theme-fresh', t === 'fresh');
    document.body.classList.toggle('theme-classic', t === 'classic');
  }
  function seatVars() {
    const st = S.settings, sc = st.seatColor || {};
    return `--seat-base:${sc.base || THEME_BASE[st.theme] || THEME_BASE.fresh};--seat-boy:${sc.boy};--seat-girl:${sc.girl}`;
  }

  // ---------- 알림 / 창 ----------
  function toast(msg, action) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action.label)}</button>` : ''}`;
    if (action) el.querySelector('button').onclick = () => { action.fn(); el.classList.remove('show'); };
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('show'), action ? 6000 : 2800);
  }

  function modal({ title, body, buttons = [], wide = false, onMount }) {
    const root = document.createElement('div');
    root.className = 'modal-back';
    root.innerHTML = `<div class="modal ${wide === 'x' ? 'wide xwide' : wide ? 'wide' : ''}">
      <div class="modal-head"><h3>${esc(title)}</h3><button class="x" aria-label="닫기">✕</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-mi="${i}">${esc(b.label)}</button>`).join('')}</div>
    </div>`;
    document.body.appendChild(root);
    const cleanups = [];
    const close = () => { root.remove(); document.removeEventListener('keydown', onKey); cleanups.forEach((f) => f()); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('.x').onclick = close;
    let downOnBack = false;
    root.addEventListener('mousedown', (e) => { downOnBack = e.target === root; });
    root.addEventListener('click', (e) => { if (e.target === root && downOnBack) close(); });
    root.querySelectorAll('[data-mi]').forEach((btn) => {
      btn.onclick = () => {
        const b = buttons[+btn.dataset.mi];
        if (b.fn && b.fn(close, root) === false) return;
        close();
      };
    });
    if (onMount) onMount(root, close, (f) => cleanups.push(f));
    return close;
  }

  function confirmBox(title, html, okLabel, fn) {
    modal({ title, body: `<p>${html}</p>`, buttons: [{ label: '취소' }, { label: okLabel, cls: 'danger', fn: () => { fn(); } }] });
  }

  // ---------- 좌석판 화면 좌표 ----------
  // 버스는 가로로 눕혀서(앞쪽이 왼쪽) 보여주고, 교사 시점은 180도 돌려서 보여줌
  function geometry(L, teacher) {
    const grid = Seating.normalizeGrid(L.grid), R = grid.length, C = grid[0].length;
    const colSeats = Array.from({ length: C }, (_, c) => grid.filter((row) => row[c] === 'S' || row[c] === 'X').length);
    const rowSeats = grid.map((row) => (row.match(/[SX]/g) || []).length);
    if (L.kind === 'bus') {
      const map = (r, c) => (teacher ? { dr: c, dc: R - 1 - r } : { dr: C - 1 - c, dc: r });
      const rowT = Array.from({ length: C }, (_, dr) => {
        const c = teacher ? dr : C - 1 - dr;
        return colSeats[c] < R / 2 ? 'minmax(0,.45fr)' : 'minmax(0,1fr)';
      });
      const colT = Array.from({ length: R }, (_, dc) => (rowSeats[teacher ? R - 1 - dc : dc] ? 'minmax(0,1fr)' : 'minmax(0,.4fr)'));
      return { grid, R, C, map, rowT, colT };
    }
    const map = (r, c) => (teacher ? { dr: R - 1 - r, dc: C - 1 - c } : { dr: r, dc: c });
    const colT = Array.from({ length: C }, (_, dc) => (colSeats[teacher ? C - 1 - dc : dc] ? 'minmax(0,1fr)' : 'minmax(0,.5fr)'));
    const rowT = Array.from({ length: R }, (_, dr) => (rowSeats[teacher ? R - 1 - dr : dr] ? 'minmax(0,1fr)' : 'minmax(0,.35fr)'));
    return { grid, R, C, map, rowT, colT };
  }
  function tableArea(t, geo, teacher) {
    const r0 = teacher ? geo.R - (t.y + t.h) : t.y, c0 = teacher ? geo.C - (t.x + t.w) : t.x;
    return `grid-row:${r0 + 1} / span ${t.h};grid-column:${c0 + 1} / span ${t.w}`;
  }

  // ---------- 화면 그리기 ----------
  const PAGES = {
    classroom: () => pageMode('classroom'), bus: () => pageMode('bus'), lab: () => pageMode('lab'),
    roster: pageRoster, relation: pageRelation, history: pageHistory, settings: pageSettings
  };
  function render() {
    applyTheme();
    $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.page === ui.page));
    const main = $('#main');
    const top = main.scrollTop;
    main.innerHTML = PAGES[ui.page]();
    main.scrollTop = top;
  }

  function presetThumb(kind, p) {
    if (kind === 'bundan') return `<div class="dots">${p.groups.map((g) => `<span>${'<i></i>'.repeat(g)}</span>`).join('')}</div>`;
    const one = `<span style="grid-template-columns:repeat(${p.w},10px)">${'<i></i>'.repeat(p.w * p.h)}</span>`;
    return `<div class="mdots">${one}${one}</div>`;
  }
  function labThumb(id) {
    const lab = Seating.labPreset(id), grid = Seating.labGrid(lab).grid;
    return `<div class="lab-thumb" style="grid-template-columns:repeat(${lab.cols},5px)">${grid.map((row) => row.split('').map((v) => `<i class="${v === 'S' ? 't' : ''}"></i>`).join('')).join('')}</div>`;
  }
  function counter(label, val, key, auto, disabled) {
    const d = disabled ? 'disabled' : '';
    return `<div class="counter"><span>${label}</span>
      <button data-act="count" data-key="${key}" data-delta="-1" ${d}>−</button><b>${val}</b>
      <button data-act="count" data-key="${key}" data-delta="1" ${d}>+</button>
      <button class="auto ${auto ? 'on' : ''}" data-act="countAuto" data-key="${key}" ${d}>자동</button></div>`;
  }
  // 3단계 그림 : 1단계 대형 + 빈자리(✕) + 2단계 성별 설정(남 파랑 · 여 분홍)을 함께 보여 줘요
  function miniMap(L, n, fixed, c) {
    c = c || {};
    const geo = geometry(L, false);
    const seats = Seating.analyze(L.grid, L.kind, L.groups).seats;
    const fixedCount = Object.keys(fixed).length;
    const colG = c.colGender || {};
    const want = (s) => {
      if (c.genderMode === 'column') return colG[s.c] || '';
      if (c.genderMode === 'opposite' && s.runLen >= 2) { const first = c.genderOrder === 'FM' ? '여' : '남'; return s.runPos % 2 === 0 ? first : (first === '남' ? '여' : '남'); }
      return '';
    };
    let k = 0;
    const cells = seats.map((s) => {
      const p = geo.map(s.r, s.c);
      let cls = 'fix', g = '';
      if (!fixed[s.key]) { k++; cls = k <= n - fixedCount ? 'on' : 'off'; g = cls === 'on' ? want(s) : ''; }
      if (c.genderMode === 'same' && cls === 'on' && s.runLen >= 2) cls += ' same';
      return `<i class="${cls} ${g === '남' ? 'boy' : g === '여' ? 'girl' : ''}" style="grid-row:${p.dr + 1};grid-column:${p.dc + 1}">${g}</i>`;
    }).join('') + blockedCells(L, geo, 'blk');
    const gm = c.genderMode, leg = [];
    if (gm === 'column' || gm === 'opposite') leg.push('<span><b class="lg boy"></b>남</span><span><b class="lg girl"></b>여</span>');
    if (gm === 'column') leg.push('<span><b class="lg on"></b>자유</span>');
    if (gm === 'same') leg.push('<span>짝꿍은 같은 성별끼리</span>');
    if (gm === 'random' || !gm) leg.push('<span>성별은 랜덤</span>');
    if (fixedCount) leg.push('<span><b class="lg fix"></b>미리 지정</span>');
    if ((L.grid.join('').match(/X/g) || []).length) leg.push('<span>✕ 빈자리</span>');
    return `<div class="mini-wrap"><div class="mini-map big ${L.kind === 'bus' ? 'bus' : ''}"><div class="mini-chalk"></div><div class="mini-grid" style="grid-template-columns:${geo.colT.join(' ')}">${cells}</div></div><div class="mini-legend">${leg.join('')}</div></div>`;
  }
  // 빈자리(X) 칸 그리기
  function blockedCells(L, geo, cls) {
    const g = Seating.normalizeGrid(L.grid), out = [];
    for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] !== 'X') continue;
      const p = geo.map(r, c);
      out.push(`<i class="${cls}" style="grid-row:${p.dr + 1};grid-column:${p.dc + 1}" title="빈자리">✕</i>`);
    }
    return out.join('');
  }
  // 남녀 열 지정: 좌석이 있는 열마다 자유 / 남 / 여 칩
  function colStrip(L, colG, act, teacher) {
    const geo = geometry(L, teacher);
    const chips = [];
    for (let c = 0; c < geo.C; c++) {
      if (!geo.grid.some((row) => row[c] === 'S')) continue;
      const v = (colG || {})[c] || '';
      const dc = geo.map(0, c).dc;
      chips.push(`<button class="colchip ${v === '남' ? 'boy' : v === '여' ? 'girl' : ''}" ${act ? `data-act="${act}"` : ''} data-col="${c}" style="grid-column:${dc + 1}">${v || '자유'}</button>`);
    }
    return `<div class="col-strip" style="grid-template-columns:${geo.colT.join(' ')}">${chips.join('')}</div>`;
  }

  const radio = (on, act, key, val, label) =>
    `<button class="radio ${on ? 'on' : ''}" data-act="${act}" data-key="${key}" ${val !== undefined ? `data-val="${val}"` : ''}><i></i><span>${label}</span></button>`;
  const strengthSeg = () => `<div class="seg">${[['weak', '약하게'], ['normal', '보통'], ['strong', '강하게']]
    .map(([k, l]) => `<button class="${S.settings.strength === k ? 'on' : ''}" data-act="relStrength" data-val="${k}">${l}</button>`).join('')}</div>`;

  // ===== 교실 / 버스 / 교과실 자리 정하기 =====
  function pageMode(mode) {
    S.mode = mode;
    const c = S.configs[mode], r = activeRoster(), list = validStudents(r), n = list.length;
    const L = buildLayout(mode, c, n), seatCount = Seating.countSeats(L.grid);
    const cnt = genderCount(list);
    const fixed = getFixed(r, mode, L.grid);
    const fixedCnt = Object.keys(fixed).length, pairCnt = validPairs(r).length;
    const seatInfo = `<span class="seat-info ${seatCount < n ? 'warn' : ''}">좌석 <b>${seatCount}</b> / 학생 <b>${n}</b>${seatCount < n ? ' · 좌석 부족' : ''}</span>`;

    let step1 = '';
    if (mode === 'classroom') {
      const meta = Seating.layoutMeta(c, n), custom = !!c.customGrid;
      const presets = c.kind === 'free'
        ? '<div class="free-note">칸을 하나씩 눌러 좌석을 직접 만드는 대형이에요. 아래 <b>3단계 [자리 변경하기]</b>에서 편집하세요.</div>'
        : `<div class="opt-row">${Seating.PRESETS[c.kind].map((p) => `
          <div class="preset"><button class="opt-card ${c.presetId === p.id && !custom ? 'on' : ''}" data-act="set" data-key="presetId" data-val="${p.id}">${presetThumb(c.kind, p)}</button>
          <label>${c.kind === 'moduem' ? p.id + ' 모둠' : p.id}</label></div>`).join('')}</div>`;
      step1 = `<div class="seg">${Object.entries(KIND_NAME).map(([k, l]) => `<button class="${c.kind === k ? 'on' : ''}" data-act="set" data-key="kind" data-val="${k}">${l}</button>`).join('')}</div>
        ${presets}
        <div class="layout-ctrl">
          ${c.kind !== 'free' ? counter(c.kind === 'moduem' ? '모둠 줄 수' : '줄 수', meta.rows, 'rows', !c.rows, custom) : ''}
          ${c.kind === 'moduem' ? counter('한 줄 모둠 수', meta.perRow, 'per', !c.groupsPerRow, custom) : ''}
          ${seatInfo}
          ${custom ? '<span class="tag">✨ 자유 변경 적용 중 <button class="link" data-act="clearCustom">해제</button></span>' : ''}
        </div>`;
    } else if (mode === 'bus') {
      step1 = `<div class="opt-row">${Seating.BUS_PRESETS.map((p) => `
          <div class="preset"><button class="opt-card ${c.presetId === p.id && !c.busGrid ? 'on' : ''}" data-act="set" data-key="presetId" data-val="${p.id}"><div class="bus-thumb"><i></i></div></button>
          <label>${p.id}</label></div>`).join('')}</div>
        <div class="layout-ctrl">
          <button class="btn" data-act="openChange" data-tab="layout">🚌 버스 구조 편집 (끌어서 좌석 추가·이동)</button>
          ${seatInfo}
          ${c.busGrid ? '<span class="tag">✏️ 편집한 구조 사용 중 <button class="link" data-act="clearCustom">기본형으로</button></span>' : ''}
        </div>`;
    } else {
      step1 = `<div class="opt-row">${Seating.LAB_PRESETS.map((p) => `
          <div class="preset"><button class="opt-card ${c.presetId === p.id && !c.lab ? 'on' : ''}" data-act="set" data-key="presetId" data-val="${p.id}">${labThumb(p.id)}</button>
          <label>${p.id}</label></div>`).join('')}</div>
        <div class="layout-ctrl">
          <button class="btn" data-act="openChange" data-tab="layout">🔬 모둠 책상 배치 편집 (끌어서 격자에 맞추기)</button>
          ${seatInfo}
          ${c.lab ? '<span class="tag">✏️ 편집한 배치 사용 중 <button class="link" data-act="clearCustom">기본형으로</button></span>' : ''}
        </div>`;
    }

    return `<div class="new-wrap">
      <div class="page-title"><div class="title-cap"></div><h1>${MODES[mode].icon} ${MODES[mode].label}</h1></div>
      <div class="name-row">
        <h2><span class="hl">자리 배치 이름</span><small>(최대 20자)</small></h2>
        <input class="line-input" id="cfg-title" maxlength="20" placeholder="${esc(defaultTitle(mode))}" value="${esc(c.title)}">
      </div>
      <div class="divider"></div>

      <div class="steps">
        <div class="step">
          <div class="step-head"><span class="badge">명단</span><h3><span class="hl">학생 명단 선택</span></h3></div>
          <div class="step-body">
            <div class="chips">${S.rosters.map((ro) => `<button class="opt-card sm ${ro.id === r.id ? 'on' : ''}" data-act="pickRoster" data-id="${ro.id}">${esc(ro.name)}<em>${validStudents(ro).length}명</em></button>`).join('')}</div>
            <div class="hint">${n ? `남 ${cnt.m} · 여 ${cnt.f}${cnt.u ? ` · <span class="warn">성별 미입력 ${cnt.u}</span>` : ''}` : '<span class="warn">학생이 없어요.</span>'}
              <button class="link" data-act="nav" data-page="roster">명단 관리 ›</button></div>
          </div>
        </div>

        <div class="step">
          <div class="step-head"><span class="badge">1단계</span><h3><span class="hl">${mode === 'bus' ? '버스 좌석 유형' : mode === 'lab' ? '모둠 책상 배치' : '자리 대형 선택'}</span></h3></div>
          <div class="step-body">${step1}</div>
        </div>

        <div class="step">
          <div class="step-head"><span class="badge">2단계</span><h3><span class="hl">짝꿍 성별 선택</span></h3></div>
          <div class="step-body">
            <div class="opt-row">
              <button class="opt-card ${c.genderMode === 'random' ? 'on' : ''}" data-act="set" data-key="genderMode" data-val="random">랜덤</button>
              <div class="opt-col">
                <button class="opt-card ${c.genderMode === 'opposite' ? 'on' : ''}" data-act="set" data-key="genderMode" data-val="opposite">이성</button>
                <div class="seg mini ${c.genderMode === 'opposite' ? '' : 'disabled'}">
                  <button class="${c.genderOrder === 'MF' ? 'on' : ''}" data-act="set" data-key="genderOrder" data-val="MF">남여</button>
                  <button class="${c.genderOrder === 'FM' ? 'on' : ''}" data-act="set" data-key="genderOrder" data-val="FM">여남</button>
                </div>
              </div>
              <button class="opt-card ${c.genderMode === 'same' ? 'on' : ''}" data-act="set" data-key="genderMode" data-val="same">동성</button>
              ${mode !== 'bus' ? `<button class="opt-card ${c.genderMode === 'column' ? 'on' : ''}" data-act="set" data-key="genderMode" data-val="column">줄마다 남/여</button>` : ''}
              <div style="display:flex;align-items:center;gap:10px;height:64px">
                ${radio(c.avoidPrev, 'toggle', 'avoidPrev', undefined, '직전 짝꿍과 같이 안앉기')}
                <span class="help" data-tip="같은 명단으로 바로 전에 배치했던 기록을 보고, 그때 짝이었던 친구와 다시 짝이 되지 않게 해요.">?</span>
              </div>
            </div>
            ${c.genderMode === 'column' && mode !== 'bus' ? `<div class="colg-edit">
              <div class="hint">👫 줄(세로줄)마다 앉힐 성별을 정하세요. 누를 때마다 <b>자유 → 남 → 여</b>로 바뀌어요. 남·여로 정한 줄에는 그 성별만 앉아요.
                ${Object.keys(c.colGender || {}).length ? '<button class="link" data-act="colgClear">모두 자유로</button>' : ''}</div>
              <div class="mini-map colg-map"><div class="mini-chalk"></div>${colStrip(L, c.colGender, 'colgSet', false)}</div>
              <div class="muted">남 ${cnt.m}명 · 여 ${cnt.f}명 — 남자 줄·여자 줄 자리 수가 인원보다 적으면 그만큼만 다른 성별이 앉아요. (배치 점검에서 확인)</div>
            </div>` : ''}
          </div>
        </div>

        <div class="step">
          <div class="step-head"><span class="badge">3단계</span><h3><span class="hl">자리 변경하기</span></h3></div>
          <div class="step-body">
            <div class="step3-row">
              <button class="grad-btn" data-act="openChange" data-tab="layout">✨ 대형 · 짝꿍 · 미리 자리 정하기</button>
              ${miniMap(L, n, fixed, c)}
              <div class="cm-sum">
                ${mode !== 'bus' ? `<button class="link" data-act="openChange" data-tab="colg">👫 줄마다 남/여 ${Object.keys(c.colGender || {}).length}줄</button>` : ''}
                <button class="link" data-act="openChange" data-tab="pairs">💞 짝꿍 지정 ${pairCnt}쌍</button>
                <button class="link" data-act="openChange" data-tab="fixed">📍 자리 미리 지정 ${fixedCnt}명</button>
                <button class="link" data-act="openChange" data-tab="layout">✕ 빈자리 ${(L.grid.join('').match(/X/g) || []).length}개</button>
              </div>
            </div>
          </div>
        </div>

        <div class="step">
          <div class="step-head"><span class="badge">4단계</span><h3><span class="hl">친구 관계 반영</span></h3></div>
          <div class="step-body">
            <div class="opt-row" style="align-items:center">
              <button class="switch ${S.settings.useRelations ? 'on' : ''}" data-act="relToggle" aria-label="친구 관계 반영"><i></i></button>
              ${S.settings.useRelations ? strengthSeg() : ''}
              <span class="hint">등록된 관계 <b>${r.relations.length}</b>개 <button class="link" data-act="nav" data-page="relation">친구 관계 설정 ›</button></span>
            </div>
          </div>
        </div>
      </div>

      <div class="divider"></div>
      <div class="opt-line">
        <h2><span class="hl">배치 결과 효과 선택</span></h2>
        <div class="radios">
          ${radio(c.effect === 'sequential', 'set', 'effect', 'sequential', '순차 보기')}
          ${radio(c.effect === 'effect', 'set', 'effect', 'effect', '한번에 보기(효과 있음)')}
          ${radio(c.effect === 'none', 'set', 'effect', 'none', '한번에 보기(효과 없음)')}
        </div>
      </div>
      <div class="opt-line">
        <h2><span class="hl">자리 고정 기능 선택</span></h2>
        <div class="radios" style="align-items:center">
          <button class="switch ${c.fixedEnabled ? 'on' : ''}" data-act="toggle" data-key="fixedEnabled" aria-label="자리 고정"><i></i></button>
          ${c.fixedEnabled ? `<button class="btn" data-act="openChange" data-tab="fixed">📍 자리 미리 지정하기 (${fixedCnt}명)</button>
            <span class="muted">배치 결과 화면에서도 카드의 📌를 눌러 고정할 수 있어요.</span>` : ''}
        </div>
      </div>
      <div class="start-row"><button class="start-btn" data-act="start">🎲 자리 배치 시작!</button>
        <p class="muted">자리 배치 창이 열리면 📍 자리 고정 · 💞 짝꿍을 정하고 [결과 보기]를 누르세요.</p></div>
    </div>`;
  }

  // ===== 학생 명단 =====
  function pageRoster() {
    if (!rosterById(ui.rosterId)) ui.rosterId = S.activeRosterId;
    const r = curRoster();
    const cnt = genderCount(r.students);
    if (isHub(r)) return pageHubRoster(r, cnt);
    return `<div class="page-pad">
      <div class="page-head"><h2><span class="hl">학생 명단 관리</span></h2>
        <p class="muted">명단을 여러 개 만들어 두고, 자리 정하기 화면에서 골라 쓸 수 있어요. 입력하는 즉시 저장돼요.</p></div>
      <div class="roster-layout">
        <aside class="roster-list">
          ${S.rosters.map((ro) => `<button class="roster-item ${ro.id === r.id ? 'on' : ''}" data-act="rosterSelect" data-id="${ro.id}"><span>${esc(ro.name)}</span><span class="ri-cnt">${ro.students.length}명</span></button>`).join('')}
          <button class="roster-add" data-act="rosterAdd">＋ 새 명단 만들기</button>
        </aside>
        <section>
          <div class="rd-head">
            <input class="line-input big" data-change="rosterName" value="${esc(r.name)}" maxlength="20" title="명단 이름 (눌러서 바꾸기)">
            <div class="rd-actions"><button class="btn sm" data-act="rosterDup">복제</button><button class="btn sm danger-line" data-act="rosterDel">명단 삭제</button></div>
          </div>
          <div class="dropzone">
            <div class="dz-icon">📂</div>
            <div class="dz-text"><b>엑셀 파일을 여기에 끌어다 놓으세요</b><span>번호 · 이름 · 성별 열을 자동으로 찾아요 (xlsx, xls, csv) · 옆으로 나뉜 명렬표도 인식해요</span></div>
            <div class="dz-btns"><button class="btn primary" data-act="importFile">파일 불러오기</button><button class="btn" data-act="template">양식 받기</button></div>
          </div>
          <div class="rd-summary">총 <b>${r.students.length}</b>명 · 남 <b>${cnt.m}</b> · 여 <b>${cnt.f}</b>${cnt.u ? ` · <em class="warn">성별 미입력 ${cnt.u}</em>` : ''}</div>
          <table class="stu-table">
            <thead><tr><th style="width:90px">번호</th><th>이름</th><th style="width:140px">성별</th>
              <th class="center" style="width:130px">앞자리 필요 <span class="help" data-tip="시력·청력·집중 등으로 앞쪽 두 줄 안에 앉혀야 하는 학생을 체크하세요.">?</span></th><th style="width:60px"></th></tr></thead>
            <tbody>${r.students.map((s) => `<tr data-sid="${s.id}">
              <td><input type="number" class="cell-input num" min="1" max="999" value="${esc(s.num)}" data-change="stuNum"></td>
              <td><input class="cell-input" value="${esc(s.name)}" maxlength="20" data-change="stuName" placeholder="이름 입력"></td>
              <td><div class="seg mini">${['남', '여'].map((g) => `<button class="${s.gender === g ? 'on ' + (g === '남' ? 'boy' : 'girl') : ''}" data-act="stuGender" data-g="${g}">${g}</button>`).join('')}</div></td>
              <td class="center"><button class="check ${s.front ? 'on' : ''}" data-act="stuFront" aria-label="앞자리 필요"></button></td>
              <td class="center"><button class="icon-btn" data-act="stuDel" title="이 학생 삭제">🗑</button></td></tr>`).join('')
              || '<tr><td colspan="5" class="empty-row">아직 학생이 없어요. 엑셀 파일을 불러오거나 아래 [학생 추가]를 누르세요.</td></tr>'}</tbody>
          </table>
          <div class="rd-foot">
            <button class="btn" data-act="stuAdd">＋ 학생 추가</button>
            <button class="btn" data-act="stuSort">번호순 정렬</button>
            ${r.students.length ? '<button class="btn danger-line" data-act="stuClear">학생 전체 삭제</button>' : ''}
          </div>
        </section>
      </div></div>`;
  }

  // 학급 허브와 연결된 명단 : 앞자리 필요만 여기서 정해요
  function pageHubRoster(r, cnt) {
    const tk = (window.SeatHub && window.SeatHub.tickets) || {};
    return `<div class="page-pad">
      <div class="page-head"><h2><span class="hl">학생 명단 관리</span></h2>
        <p class="muted">명단을 여러 개 만들어 두고, 자리 정하기 화면에서 골라 쓸 수 있어요.</p></div>
      <div class="roster-layout">
        <aside class="roster-list">
          ${S.rosters.map((ro) => `<button class="roster-item ${ro.id === r.id ? 'on' : ''}" data-act="rosterSelect" data-id="${ro.id}"><span>${isHub(ro) ? '🏫 ' : ''}${esc(ro.name)}</span><span class="ri-cnt">${ro.students.length}명</span></button>`).join('')}
          <button class="roster-add" data-act="rosterAdd">＋ 새 명단 만들기</button>
        </aside>
        <section>
          <div class="rd-head"><h3 style="margin:0">🏫 ${esc(r.name)}</h3>
            <div class="rd-actions"><button class="btn sm" data-act="rosterDup">복제</button></div></div>
          <div class="hub-note">학급 허브 <b>학생 계정</b>과 연결된 명단이에요. 이름·번호·성별은 <a href="teacher.html#account">선생님 관리실 → 학생 계정</a>에서 바꾸면 여기에도 바로 들어와요.
            이 명단으로 배치한 자리표만 <b>학생 화면에 게시</b>하거나 <b>학생이 직접 자리 고르기</b>를 할 수 있어요.</div>
          <div class="rd-summary">총 <b>${r.students.length}</b>명 · 남 <b>${cnt.m}</b> · 여 <b>${cnt.f}</b>${cnt.u ? ` · <em class="warn">성별 미입력 ${cnt.u}</em>` : ''}</div>
          <table class="stu-table">
            <thead><tr><th style="width:90px">번호</th><th>이름</th><th style="width:100px">성별</th>
              <th class="center" style="width:130px">앞자리 필요 <span class="help" data-tip="시력·청력·집중 등으로 앞쪽 두 줄 안에 앉혀야 하는 학생을 체크하세요.">?</span></th>
              <th class="center" style="width:120px">자리 선택권</th></tr></thead>
            <tbody>${r.students.map((s) => `<tr data-sid="${s.id}">
              <td>${esc(s.num)}</td><td>${esc(s.name)}</td>
              <td>${s.gender ? `<span class="gtag ${s.gender === '남' ? 'boy' : 'girl'}">${s.gender}</span>` : '<span class="muted">-</span>'}</td>
              <td class="center"><button class="check ${s.front ? 'on' : ''}" data-act="stuFront" aria-label="앞자리 필요"></button></td>
              <td class="center">${tk[s.id] ? `🎟 ${tk[s.id]}장` : '<span class="muted">-</span>'}</td></tr>`).join('')
              || '<tr><td colspan="5" class="empty-row">학급 허브에 학생 계정이 없어요. 선생님 관리실에서 먼저 만들어 주세요.</td></tr>'}</tbody>
          </table>
          <p class="muted">🎟 자리 선택권은 <a href="teacher.html#seat">선생님 관리실 → 자리 바꾸기</a>에서 줄 수 있어요.</p>
        </section>
      </div></div>`;
  }

  async function handleImport(fileName, bytes) {
    let parsed = null;
    try { parsed = RosterImport.parse(bytes, fileName); } catch (e) { console.error(e); }
    if (!parsed || !parsed.students.length) {
      modal({
        title: '명단을 찾지 못했어요',
        body: '<p>파일에서 학생 이름을 찾지 못했어요.</p><p class="muted">첫 줄에 <b>번호 · 이름 · 성별</b> 머리글이 있는 엑셀 파일을 사용해 주세요. [양식 받기]로 예시 파일을 받을 수 있어요.</p>',
        buttons: [{ label: '확인', cls: 'primary' }]
      });
      return;
    }
    api.saveRosterOriginal(fileName, bytes).catch(() => {});
    const cur = curRoster();
    const baseName = fileName.replace(/\.[^.]+$/, '').slice(0, 20);
    const blocks = parsed.blocks.map((b) => ({ ...b }));
    let students = parsed.students;
    const colOpts = (sel) => '<option value="-1">(없음)</option>' +
      parsed.columns.map((l, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');

    const body = `
      <div class="imp-file">📄 <b>${esc(fileName)}</b> <span class="muted">· 시트: ${esc(parsed.sheetName)}${blocks.length > 1 ? ` · 옆으로 나뉜 명단 ${blocks.length}묶음 인식` : ''}</span></div>
      ${blocks.length === 1 ? `<div class="imp-map">
        <span>잘못 인식됐다면 열을 바꿔 주세요 →</span>
        <label>번호 <select data-map="num">${colOpts(blocks[0].num)}</select></label>
        <label>이름 <select data-map="name">${colOpts(blocks[0].name)}</select></label>
        <label>성별 <select data-map="gender">${colOpts(blocks[0].gender)}</select></label></div>` : ''}
      <div class="imp-summary"></div>
      <div class="imp-table"></div>
      <div class="imp-target">
        <label class="radio-line"><input type="radio" name="imp-t" value="new"> 새 명단으로 만들기 · 이름 <input class="line-input sm" id="imp-name" value="${esc(baseName)}" maxlength="20"></label>
        <label class="radio-line" ${isHub(cur) ? 'hidden' : ''}><input type="radio" name="imp-t" value="replace"> 지금 명단 <b>"${esc(cur.name)}"</b>에 덮어쓰기 <span class="muted">(이름이 같은 학생의 친구 관계·짝꿍·앞자리 설정은 유지)</span></label>
      </div>`;

    modal({
      title: '엑셀 명단 불러오기', body, wide: true,
      buttons: [{ label: '취소' }, {
        label: '가져오기', cls: 'primary', fn: (close, root) => {
          if (!students.length) { toast('가져올 학생이 없어요.'); return false; }
          const tgt = root.querySelector('input[name="imp-t"]:checked').value;
          if (tgt === 'new') {
            const r = newRoster(root.querySelector('#imp-name').value.trim() || baseName);
            r.students = students.map((s) => ({ id: uid('s'), num: s.num, name: s.name, gender: s.gender, front: false }));
            S.rosters.push(r);
            ui.rosterId = r.id;
            S.activeRosterId = r.id;
          } else {
            const old = cur.students, used = new Set();
            const match = (fn) => old.find((o) => !used.has(o.id) && fn(o));
            cur.students = students.map((s) => {
              const m = match((o) => o.name === s.name && +o.num === +s.num) || match((o) => o.name === s.name);
              if (m) used.add(m.id);
              return { id: m ? m.id : uid('s'), num: s.num, name: s.name, gender: s.gender || (m ? m.gender : ''), front: m ? !!m.front : false };
            });
            const ids = new Set(cur.students.map((s) => s.id));
            cur.relations = cur.relations.filter((x) => ids.has(x.a) && ids.has(x.b));
            cur.pairs = (cur.pairs || []).filter((p) => ids.has(p[0]) && ids.has(p[1]));
          }
          save(); render();
          toast(`${students.length}명의 명단을 가져왔어요.`);
        }
      }],
      onMount: (root) => {
        root.querySelector(`input[name="imp-t"][value="${cur.students.length || isHub(cur) ? 'new' : 'replace'}"]`).checked = true;
        const refresh = () => {
          const cnt = genderCount(students);
          root.querySelector('.imp-summary').innerHTML = `인식된 학생 <b>${students.length}</b>명 · 남 ${cnt.m} · 여 ${cnt.f}${cnt.u ? ` · <em class="warn">성별 없음 ${cnt.u}명 (가져온 뒤 입력할 수 있어요)</em>` : ''}`;
          root.querySelector('.imp-table').innerHTML = `<table class="stu-table compact"><thead><tr><th>번호</th><th>이름</th><th>성별</th></tr></thead><tbody>${students.map((s) => `<tr><td>${esc(s.num)}</td><td>${esc(s.name)}</td><td>${esc(s.gender) || '<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table>`;
        };
        root.querySelectorAll('[data-map]').forEach((sel) => {
          sel.onchange = () => {
            blocks[0][sel.dataset.map] = +sel.value;
            students = blocks[0].name >= 0 ? RosterImport.extract(parsed.rows, parsed.headerRow, blocks) : [];
            refresh();
          };
        });
        refresh();
      }
    });
  }

  // ===== 친구 관계 =====
  function pageRelation() {
    if (!rosterById(ui.relRosterId)) ui.relRosterId = S.activeRosterId;
    const r = rosterById(ui.relRosterId);
    const students = validStudents(r);
    const A = students.find((s) => s.id === ui.relA);
    const byId = Object.fromEntries(r.students.map((s) => [s.id, s]));
    const relOf = (a, b) => { const x = r.relations.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); return x ? x.type : null; };
    const counts = (id) => {
      const c = { good: 0, bad: 0, apart: 0 };
      r.relations.forEach((x) => { if (x.a === id || x.b === id) c[x.type]++; });
      return c;
    };
    return `<div class="page-pad">
      <div class="page-head"><h2><span class="hl">친구 관계 설정</span></h2>
        <p class="muted">🔒 학생들이 보지 않을 때 설정하세요. 관계는 자리 배치에만 조용히 반영되고, 자리표 화면에는 전혀 표시되지 않아요.</p></div>
      <div class="chips">${S.rosters.map((ro) => `<button class="opt-card sm ${ro.id === r.id ? 'on' : ''}" data-act="relRoster" data-id="${ro.id}">${esc(ro.name)}</button>`).join('')}</div>
      <div class="rel-legend">${Object.entries(REL).map(([k, v]) => `<div class="legend-item rel-${k}"><b>${v.icon} ${v.label}</b><span>${v.desc}</span></div>`).join('')}</div>
      ${!students.length ? '<div class="empty-box">이 명단에 학생이 없어요. <button class="link" data-act="nav" data-page="roster">명단 관리 ›</button></div>' : `
      <div class="rel-layout">
        <section class="rel-col">
          <h4>① 학생을 고르세요</h4>
          <div class="rel-students">${students.map((s) => {
            const c = counts(s.id);
            return `<button class="rel-stu ${s.id === ui.relA ? 'on' : ''} ${s.gender === '남' ? 'boy' : s.gender === '여' ? 'girl' : ''}" data-act="relPickA" data-id="${s.id}">
              <span class="rs-num">${esc(s.num)}</span>${esc(s.name)}
              <span class="rs-badges">${c.good ? `<i>👍${c.good}</i>` : ''}${c.bad ? `<i>👎${c.bad}</i>` : ''}${c.apart ? `<i>⛔${c.apart}</i>` : ''}</span></button>`;
          }).join('')}</div>
        </section>
        <section class="rel-col">
          ${A ? `<h4>② <span class="hl">${esc(A.name)}</span> 학생과의 관계 — 도구를 고르고 친구를 누르세요</h4>
            <div class="seg rel-tools">${Object.entries(REL).map(([k, v]) => `<button class="${ui.relTool === k ? 'on' : ''}" data-act="relTool" data-tool="${k}">${v.icon} ${v.label}</button>`).join('')}
              <button class="${ui.relTool === 'none' ? 'on' : ''}" data-act="relTool" data-tool="none">🧽 지우기</button></div>
            <div class="rel-targets">${students.filter((s) => s.id !== A.id).map((s) => {
              const t = relOf(A.id, s.id);
              return `<button class="rel-target ${t ? 'rel-' + t : ''}" data-act="relApply" data-id="${s.id}"><span class="rs-num">${esc(s.num)}</span>${esc(s.name)}${t ? `<i>${REL[t].icon}</i>` : ''}</button>`;
            }).join('')}</div>`
          : '<div class="empty-box">왼쪽에서 학생을 고르면<br>친구들과의 관계를 정할 수 있어요.</div>'}
        </section>
      </div>
      <div class="rel-all">
        <h4>등록된 관계 <b>${r.relations.length}</b>개 ${r.relations.length ? '<button class="link danger" data-act="relClear">모두 지우기</button>' : ''}</h4>
        <div class="rel-list">${r.relations.map((x, i) => byId[x.a] && byId[x.b] && REL[x.type]
          ? `<div class="rel-row rel-${x.type}"><span>${esc(byId[x.a].name)}</span><b>${REL[x.type].icon} ${REL[x.type].label}</b><span>${esc(byId[x.b].name)}</span><button class="icon-btn" data-act="relDel" data-i="${i}" title="지우기">✕</button></div>`
          : '').join('') || '<p class="muted">아직 없어요.</p>'}</div>
      </div>`}
      <div class="rel-strength">
        <button class="switch-line" data-act="relToggle"><span class="switch ${S.settings.useRelations ? 'on' : ''}"><i></i></span> 자리 배치에 친구 관계 반영</button>
        <b>반영 세기</b> ${strengthSeg()}
      </div>
    </div>`;
  }

  // ===== 배치 기록 =====
  function loadHistory() {
    ui.history = null;
    api.listHistory().then((l) => { ui.history = l; if (ui.page === 'history' && !ui.board) render(); });
  }
  function pageHistory() {
    const list = ui.history;
    return `<div class="page-pad">
      <div class="page-head"><h2><span class="hl">배치 기록</span></h2>
        <p class="muted">자리 배치를 할 때마다 선생님 구글 시트에 자동 저장돼요. [자리표 보기]는 보기 전용이고, 바꾸려면 자리표에서 [자리 수정]을 누르세요. 자리표 화면의 <b>📢 학생 화면에 게시</b>로 학생들에게 보여 줄 수 있어요.</p></div>
      ${list === null ? '<p class="muted">불러오는 중…</p>' : !list.length ? '<div class="empty-box">아직 기록이 없어요.</div>' : `
      <div class="hist-list">${list.map((h) => `<div class="hist-card">
        <div class="hc-main"><b>${(MODES[h.mode] || MODES.classroom).icon} ${esc(h.title)}</b><span>${fmtDate(h.createdAt)} · ${esc(h.rosterName)} · ${esc(h.layoutName)} · ${h.count}명</span></div>
        <div class="hc-btns">${pubMark(h)}<button class="btn sm primary" data-act="histView" data-file="${esc(h.file)}">자리표 보기</button>
          <button class="btn sm danger-line" data-act="histDel" data-file="${esc(h.file)}">삭제</button></div></div>`).join('')}</div>`}
    </div>`;
  }

  const pubMark = (h) => {
    const p = window.SeatHub && window.SeatHub.pub;
    return p && p.title === h.title && h.rosterId === HUB_ID ? '<span class="tag pub">📢 게시 중</span>' : '';
  };

  // ===== 설정 =====
  function loadBackups() {
    ui.backups = null;
    api.listBackups().then((l) => { ui.backups = l; if (ui.page === 'settings' && !ui.board) render(); });
  }
  function pageSettings() {
    const st = S.settings, sc = st.seatColor;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${st[key] === v ? 'on' : ''}" data-act="setting" data-key="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
    const sw = (key) => `<button class="switch ${st[key] ? 'on' : ''}" data-act="settingToggle" data-key="${key}"><i></i></button>`;
    const base = sc.base || THEME_BASE[st.theme] || THEME_BASE.fresh;
    const colorPick = (key, label, value) => `<div class="color-pick"><input type="color" value="${value}" data-change="seatColor" data-key="${key}">
      <span>${label}</span><div class="swatches">${SWATCH[key].map((c) => `<button style="background:${c}" data-act="colorPreset" data-key="${key}" data-val="${c}" title="${c}"></button>`).join('')}</div></div>`;
    return `<div class="page-pad" style="max-width:960px">
      <div class="page-head"><h2><span class="hl">설정</span></h2></div>

      <div class="set-card"><h4>🪑 자리 카드 색</h4>
        <div class="set-line"><span>남녀 구분 색 사용 (남학생·여학생 카드 색을 다르게)</span>${sw('genderColor')}</div>
        <div class="color-row">
          ${colorPick('base', st.genderColor ? '성별 미입력' : '기본 카드', base)}
          ${colorPick('boy', '남학생', sc.boy)}
          ${colorPick('girl', '여학생', sc.girl)}
          <button class="btn sm" data-act="colorReset">기본 색으로</button>
          <div class="seat-preview" style="${seatVars()}">
            <div style="background:var(--seat-base)">기본</div>
            <div style="background:${st.genderColor ? 'var(--seat-boy)' : 'var(--seat-base)'}">남학생</div>
            <div style="background:${st.genderColor ? 'var(--seat-girl)' : 'var(--seat-base)'}">여학생</div>
          </div>
        </div>
        <p class="muted">남녀 구분 색을 끄면 모든 카드가 기본 카드 색(노란색)으로 보여요.</p>
      </div>

      <div class="set-card"><h4>📺 자리표 · 학생 화면</h4>
        <p class="muted">[자리 배치 시작]을 누르면 자리 배치 창이 따로 떠요. 보조 모니터·TV가 연결되어 있으면 그쪽에 전체 화면으로 떠요.</p>
        <div class="set-line"><span>이름 글자 크기</span>${seg('nameScale', [['small', '작게'], ['normal', '보통'], ['large', '크게']])}</div>
        <div class="set-line"><span>순차 보기 속도</span>${seg('revealSpeed', [['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']])}</div>
        <div class="set-line"><span>선생님 창을 교사 시점으로 보기 (칠판이 아래쪽)</span>${sw('teacherView')}</div>
      </div>

      <div class="set-card"><h4>📁 자료 저장</h4>
        <p class="muted">학생 명단 · 친구 관계 · 배치 기록 · 백업이 모두 <b>선생님 구글 시트</b>(학급 허브)에 저장돼요. 학생 화면에서는 볼 수 없어요.
          엑셀·이미지로 저장하면 내 컴퓨터의 <b>다운로드</b> 폴더에 받아져요.</p></div>
      <div class="set-card"><h4>💾 백업</h4>
        <p class="muted">하루 한 번 자동으로 백업돼요. (최근 10개 보관)</p>
        <div class="btn-row"><button class="btn primary" data-act="backupNow">지금 백업</button></div>
        <div class="backup-list">${(ui.backups || []).slice(0, 8).map((b) => `<div class="bk-row"><span>${esc(b.name)}</span><button class="btn sm" data-act="backupRestore" data-name="${esc(b.name)}">이 백업으로 되돌리기</button></div>`).join('')}</div>
      </div>
      <div class="set-card about"><span style="font-size:40px">🪑</span><div><b>자리바꾸기</b> v1.1.0 · 학급 허브판<p class="muted">교실 · 버스 · 교과실 자리 자동 배정 · 빈자리 · 학생 자리 고르기 · 학생 화면 게시</p></div></div>
    </div>`;
  }

  // ---------- 자리 변경하기 팝업 (대형 편집 / 짝꿍 지정 / 자리 미리 지정) ----------
  function openChange(mode, startTab) {
    const c = S.configs[mode], roster = activeRoster(), students = validStudents(roster), n = students.length;
    const origL = buildLayout(mode, c, n);
    let g = Seating.normalizeGrid(origL.grid).map((r) => r.split(''));
    let lab = mode === 'lab' ? clone(c.lab || Seating.labPreset(c.presetId)) : null;
    let pairs = validPairs(roster).map((p) => p.slice());
    const fixed = { ...getFixed(roster, mode, origL.grid) };
    let colG = { ...(c.colGender || {}) }, colgTouched = false;
    const canColg = mode !== 'bus';
    let tab = startTab === 'colg' && !canColg ? 'layout' : (startTab || 'layout');
    let pickA = null, pickStu = null, paint = null, ldrag = null, ptool = 'S';
    const byId = Object.fromEntries(students.map((s) => [s.id, s]));
    const localLayout = () => (mode === 'lab'
      ? { ...Seating.labGrid(lab), kind: 'lab', tables: lab.tables }
      : { grid: g.map((r) => r.join('')), kind: mode === 'bus' ? 'bus' : c.kind });

    const body = `<div class="cm-tabs">
        <button data-tab="layout">🧩 ${mode === 'bus' ? '버스 구조' : mode === 'lab' ? '모둠 책상 배치' : '대형 편집'}</button>
        ${canColg ? '<button data-tab="colg">👫 줄마다 남/여 <b class="cnt-colg"></b></button>' : ''}
        <button data-tab="pairs">💞 짝꿍 지정 <b class="cnt-pairs"></b></button>
        <button data-tab="fixed">📍 자리 미리 지정 <b class="cnt-fixed"></b></button>
      </div><div class="cm-body"></div>`;

    modal({
      title: `✨ 자리 변경하기 · ${MODES[mode].label}`, body, wide: 'x',
      buttons: [{ label: '취소' }, {
        label: '이대로 적용', cls: 'primary', fn: () => {
          if (mode === 'classroom') {
            const rows = g.map((r) => r.join(''));
            if (!Seating.countSeats(rows)) { toast('좌석이 하나도 없어요.'); return false; }
            if (c.kind === 'free') { c.freeGrid = rows; c.customGrid = null; } else {
              const base = Seating.normalizeGrid(Seating.buildGrid({ ...c, customGrid: null }, n)).join('/');
              c.customGrid = rows.join('/') === base ? null : rows;
            }
          } else if (mode === 'bus') {
            const rows = g.map((r) => r.join(''));
            if (!Seating.countSeats(rows)) { toast('좌석이 하나도 없어요.'); return false; }
            c.busGrid = rows.join('/') === Seating.normalizeGrid(Seating.busGrid(c.presetId)).join('/') ? null : rows;
          } else {
            if (!lab.tables.length) { toast('모둠 책상이 하나도 없어요.'); return false; }
            c.lab = lab; c.labGrid = null;
          }
          const L = buildLayout(mode, c, n);
          const keys = new Set(Seating.analyze(L.grid, L.kind, L.groups).seats.map((s) => s.key));
          const fx = {};
          for (const [k, sid] of Object.entries(fixed)) if (keys.has(k)) fx[k] = sid;
          setFixed(roster, mode, L.grid, fx);
          roster.pairs = pairs;
          if (Object.keys(fx).length) c.fixedEnabled = true;
          if (colgTouched) {
            c.colGender = colG;
            if (Object.keys(colG).length) c.genderMode = 'column';
          }
          save(); render();
          toast('자리 변경 내용을 적용했어요.');
        }
      }],
      onMount: (root, close, onClose) => {
        const bodyEl = root.querySelector('.cm-body');
        const info = () => {
          const el = bodyEl.querySelector('.ge-info'); if (!el) return;
          const cnt = Seating.countSeats(localLayout().grid);
          el.innerHTML = `좌석 <b>${cnt}</b> / 학생 <b>${n}</b> ${cnt < n ? '<em class="warn">· 좌석 부족</em>' : ''}`;
        };

        const draw = () => {
          root.querySelectorAll('.cm-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
          root.querySelector('.cnt-pairs').textContent = pairs.length;
          root.querySelector('.cnt-fixed').textContent = Object.keys(fixed).length;
          if (canColg) root.querySelector('.cnt-colg').textContent = Object.keys(colG).length;
          bodyEl.onclick = null; bodyEl.onmousedown = null; bodyEl.ondragend = null;
          if (tab === 'layout') (mode === 'classroom' ? drawClassroom : mode === 'bus' ? drawBus : drawLab)();
          else if (tab === 'colg') drawColg();
          else if (tab === 'pairs') drawPairs();
          else drawFixed();
        };
        root.querySelector('.cm-tabs').onclick = (e) => {
          const b = e.target.closest('[data-tab]'); if (!b) return;
          tab = b.dataset.tab; pickA = null; pickStu = null; draw();
        };

        // --- 교실: 칸 눌러서 좌석/통로 바꾸기 ---
        function drawClassroom() {
          bodyEl.innerHTML = `<p class="muted">칸을 누르거나 드래그해서 <b class="y">좌석</b>과 빈칸(통로)을 바꾸세요. 위쪽이 칠판 쪽이에요.
            <b>✕ 빈자리</b> 도구로 누른 자리는 책상은 그대로 두고 <b>아무도 배정되지 않아요.</b></p>
            <div class="ge-tools">
              <span class="seg mini ge-paint"><button data-tool="S" class="${ptool === 'S' ? 'on' : ''}">🪑 좌석</button><button data-tool="X" class="${ptool === 'X' ? 'on' : ''}">✕ 빈자리</button></span>
              <span>줄</span><button class="btn sm" data-ge="row-">−</button><button class="btn sm" data-ge="row+">+</button>
              <span>칸</span><button class="btn sm" data-ge="col-">−</button><button class="btn sm" data-ge="col+">+</button>
              <button class="btn sm" data-ge="all">모두 좌석</button><button class="btn sm" data-ge="none">모두 비우기</button>
              ${c.kind !== 'free' ? '<button class="btn sm" data-ge="reset">선택 대형으로 되돌리기</button>' : ''}
              <span class="ge-info"></span></div>
            <div class="ge-board"><div class="ge-chalk">칠 판</div><div class="ge-grid"></div></div>`;
          const gridEl = bodyEl.querySelector('.ge-grid');
          const drawGrid = () => {
            gridEl.style.gridTemplateColumns = `repeat(${g[0].length}, 36px)`;
            gridEl.innerHTML = g.map((row, r) => row.map((v, cc) => `<div class="ge-cell ${v === 'S' ? 'seat' : v === 'X' ? 'blocked' : ''}" data-r="${r}" data-c="${cc}">${v === 'X' ? '✕' : ''}</div>`).join('')).join('');
            info();
          };
          const setCell = (el) => {
            const r = +el.dataset.r, cc = +el.dataset.c;
            if (g[r][cc] === paint) return;
            g[r][cc] = paint;
            el.classList.toggle('seat', paint === 'S');
            el.classList.toggle('blocked', paint === 'X');
            el.textContent = paint === 'X' ? '✕' : '';
            info();
          };
          gridEl.onmousedown = (e) => {
            const el = e.target.closest('.ge-cell'); if (!el) return;
            e.preventDefault();
            paint = g[+el.dataset.r][+el.dataset.c] === ptool ? '.' : ptool;
            setCell(el);
          };
          gridEl.onmouseover = (e) => { const el = e.target.closest('.ge-cell'); if (paint && el) setCell(el); };
          bodyEl.querySelector('.ge-tools').onclick = (e) => {
            const tl = e.target.closest('[data-tool]');
            if (tl) { ptool = tl.dataset.tool; $$('.ge-paint button', bodyEl).forEach((b) => b.classList.toggle('on', b === tl)); return; }
            const a = e.target.closest('[data-ge]'); if (!a) return;
            const C = g[0].length;
            switch (a.dataset.ge) {
              case 'row+': if (g.length < 20) g.push(Array(C).fill('S')); break;
              case 'row-': if (g.length > 1) g.pop(); break;
              case 'col+': if (C < 20) g.forEach((r) => r.push('S')); break;
              case 'col-': if (C > 1) g.forEach((r) => r.pop()); break;
              case 'all': g = g.map((r) => r.map(() => 'S')); break;
              case 'none': g = g.map((r) => r.map(() => '.')); break;
              case 'reset': g = Seating.normalizeGrid(Seating.buildGrid({ ...c, customGrid: null }, n)).map((r) => r.split('')); break;
            }
            drawGrid();
          };
          drawGrid();
        }

        // --- 버스: 좌석 끌어서 추가·이동·삭제 ---
        function drawBus() {
          bodyEl.innerHTML = `<p class="muted">왼쪽이 버스 앞쪽이에요. 빈칸을 누르면 좌석이 생기고, 좌석을 누르면 <b>✕ 빈자리</b>(아무도 배정 안 됨), 한 번 더 누르면 없어져요.
            좌석을 <b>끌어서 옮기거나</b>, <b class="y">＋ 좌석</b>을 빈칸으로 끌어다 놓아 추가하고, 🗑로 끌면 삭제돼요.</p>
            <div class="ge-tools">
              <span class="pal-seat" draggable="true">＋ 좌석</span>
              <span>좌석 줄</span><button class="btn sm" data-bt="row-">−</button><button class="btn sm" data-bt="row+">+</button>
              <span>폭</span><button class="btn sm" data-bt="col-">−</button><button class="btn sm" data-bt="col+">+</button>
              <button class="btn sm" data-bt="reset">기본형(${esc(c.presetId)})으로</button>
              <span class="trash">🗑 여기로 끌면 삭제</span>
              <span class="ge-info"></span></div>
            <div class="bus-edit"><div class="be-front"><span>🚪<br>출입문</span><span>🧑‍✈️<br>운전석</span></div><div class="ge-grid bus"></div></div>`;
          const gridEl = bodyEl.querySelector('.ge-grid'), trash = bodyEl.querySelector('.trash');
          let drag = null;
          const drawGrid = () => {
            const R = g.length, C = g[0].length, cells = [];
            gridEl.style.gridTemplateColumns = `repeat(${R}, 40px)`;
            for (let dr = 0; dr < C; dr++) for (let dc = 0; dc < R; dc++) {
              const r = dc, cc = C - 1 - dr, seat = g[r][cc] === 'S', blk = g[r][cc] === 'X';
              cells.push(`<div class="ge-cell ${seat ? 'seat' : blk ? 'blocked' : ''}" data-r="${r}" data-c="${cc}" ${seat ? 'draggable="true"' : ''}>${blk ? '✕' : ''}</div>`);
            }
            gridEl.innerHTML = cells.join('');
            info();
          };
          const clearOver = () => { $$('.ge-cell.over', gridEl).forEach((x) => x.classList.remove('over')); trash.classList.remove('over'); };
          gridEl.onclick = (e) => {
            const el = e.target.closest('.ge-cell'); if (!el) return;
            const r = +el.dataset.r, cc = +el.dataset.c;
            g[r][cc] = g[r][cc] === 'S' ? 'X' : g[r][cc] === 'X' ? '.' : 'S';
            drawGrid();
          };
          gridEl.ondragstart = (e) => {
            const el = e.target.closest('.ge-cell.seat'); if (!el) return;
            drag = { r: +el.dataset.r, c: +el.dataset.c };
            e.dataTransfer.setData('text/plain', 'seat');
            e.dataTransfer.effectAllowed = 'move';
          };
          bodyEl.querySelector('.pal-seat').ondragstart = (e) => {
            drag = { r: -1, c: -1 };
            e.dataTransfer.setData('text/plain', 'new');
            e.dataTransfer.effectAllowed = 'copyMove';
          };
          gridEl.ondragover = (e) => {
            const el = e.target.closest('.ge-cell');
            if (!drag || !el || el.classList.contains('seat')) return;
            e.preventDefault();
            clearOver();
            el.classList.add('over');
          };
          gridEl.ondrop = (e) => {
            const el = e.target.closest('.ge-cell');
            if (!drag || !el) return;
            e.preventDefault();
            const r = +el.dataset.r, cc = +el.dataset.c;
            if (g[r][cc] !== 'S') {
              if (drag.r >= 0) g[drag.r][drag.c] = '.';
              g[r][cc] = 'S';
            }
            drag = null;
            drawGrid();
          };
          trash.ondragover = (e) => { if (drag && drag.r >= 0) { e.preventDefault(); trash.classList.add('over'); } };
          trash.ondragleave = () => trash.classList.remove('over');
          trash.ondrop = (e) => {
            e.preventDefault();
            if (drag && drag.r >= 0) g[drag.r][drag.c] = '.';
            drag = null;
            drawGrid();
          };
          bodyEl.ondragend = () => { drag = null; clearOver(); };
          bodyEl.querySelector('.ge-tools').onclick = (e) => {
            const a = e.target.closest('[data-bt]'); if (!a) return;
            const C = g[0].length;
            switch (a.dataset.bt) {
              case 'row+': if (g.length < 20) g.splice(Math.max(0, g.length - 1), 0, g[Math.max(0, g.length - 2)].slice()); break;
              case 'row-': if (g.length > 1) g.splice(Math.max(0, g.length - 2), 1); break;
              case 'col+': if (C < 8) g.forEach((r) => r.push('.')); break;
              case 'col-': if (C > 1) g.forEach((r) => r.pop()); break;
              case 'reset': g = Seating.normalizeGrid(Seating.busGrid(c.presetId)).map((r) => r.split('')); break;
            }
            drawGrid();
          };
          drawGrid();
        }

        // --- 교과실: 모둠 책상 끌어서 격자에 맞추기 ---
        const fits = (t, skip) => t.x >= 0 && t.y >= 0 && t.x + t.w <= lab.cols && t.y + t.h <= lab.rows &&
          lab.tables.every((o, j) => j === skip || t.x >= o.x + o.w || o.x >= t.x + t.w || t.y >= o.y + o.h || o.y >= t.y + t.h);
        function drawLab() {
          const CELL = Math.max(22, Math.min(36, Math.floor(1000 / Math.max(lab.cols, 1))));
          bodyEl.innerHTML = `<p class="muted">모둠 책상을 <b>끌어서</b> 옮기면 격자 칸에 딱 맞춰져요. 위의 <b>＋ 책상</b>을 격자로 끌어다 놓으면 추가,
            🗑로 끌면 삭제, 책상의 ⟳를 누르면 가로·세로가 바뀌어요. 위쪽이 칠판 쪽이에요.</p>
            <div class="ge-tools">
              ${[[2, 1, '2인 책상'], [2, 2, '4인 모둠'], [3, 2, '6인 모둠'], [4, 2, '8인 모둠']].map(([w, h, l]) => `<span class="le-pal" data-w="${w}" data-h="${h}">＋ ${l}</span>`).join('')}
              <span>가로</span><button class="btn sm" data-lt="c-">−</button><button class="btn sm" data-lt="c+">+</button>
              <span>세로</span><button class="btn sm" data-lt="r-">−</button><button class="btn sm" data-lt="r+">+</button>
              <button class="btn sm" data-lt="reset">기본형으로</button>
              <span class="trash">🗑 여기로 끌면 삭제</span><span class="ge-info"></span></div>
            <div class="le-wrap"><div class="le-front">칠판 · 교탁</div>
              <div class="le-grid" style="width:${lab.cols * CELL}px;height:${lab.rows * CELL}px;background-size:${CELL}px ${CELL}px">
                ${lab.tables.map((t, i) => `<div class="le-table" data-i="${i}" style="left:${t.x * CELL}px;top:${t.y * CELL}px;width:${t.w * CELL}px;height:${t.h * CELL}px"><b>${i + 1}모둠</b><small>${t.w * t.h}명</small><button data-rot="${i}" title="가로·세로 바꾸기">⟳</button></div>`).join('')}
                <div class="le-ghost" hidden></div></div></div>`;
          info();
          bodyEl.onmousedown = (e) => {
            if (e.button !== 0) return;
            if (e.target.closest('[data-rot]')) return;
            const tEl = e.target.closest('.le-table'), pal = e.target.closest('.le-pal');
            if (!tEl && !pal) return;
            e.preventDefault();
            const rect = bodyEl.querySelector('.le-grid').getBoundingClientRect();
            if (tEl) {
              const i = +tEl.dataset.i, t = lab.tables[i];
              ldrag = { i, w: t.w, h: t.h, cell: CELL, offX: Math.floor((e.clientX - rect.left) / CELL) - t.x, offY: Math.floor((e.clientY - rect.top) / CELL) - t.y };
              tEl.classList.add('dragging');
            } else {
              const w = +pal.dataset.w, h = +pal.dataset.h;
              ldrag = { i: -1, w, h, cell: CELL, offX: Math.floor(w / 2), offY: Math.floor(h / 2) };
            }
            document.body.classList.add('le-dragging');
          };
          bodyEl.onclick = (e) => {
            const rot = e.target.closest('[data-rot]'); if (!rot) return;
            const i = +rot.dataset.rot, t = lab.tables[i], nt = { ...t, w: t.h, h: t.w };
            if (fits(nt, i)) { lab.tables[i] = nt; drawLab(); } else toast('돌릴 공간이 없어요. 책상을 옮긴 뒤 돌려 주세요.');
          };
          bodyEl.querySelector('.ge-tools').onclick = (e) => {
            const a = e.target.closest('[data-lt]'); if (!a) return;
            const maxX = Math.max(1, ...lab.tables.map((t) => t.x + t.w)), maxY = Math.max(1, ...lab.tables.map((t) => t.y + t.h));
            switch (a.dataset.lt) {
              case 'c+': lab.cols = Math.min(30, lab.cols + 1); break;
              case 'c-': lab.cols = Math.max(maxX, lab.cols - 1); break;
              case 'r+': lab.rows = Math.min(20, lab.rows + 1); break;
              case 'r-': lab.rows = Math.max(maxY, lab.rows - 1); break;
              case 'reset': lab = Seating.labPreset(c.presetId); break;
            }
            drawLab();
          };
        }
        const labTarget = (e) => {
          const gridEl = bodyEl.querySelector('.le-grid'), trash = bodyEl.querySelector('.trash');
          if (!gridEl || !ldrag) return null;
          const tr = trash.getBoundingClientRect();
          const overTrash = e.clientX >= tr.left && e.clientX <= tr.right && e.clientY >= tr.top && e.clientY <= tr.bottom;
          const rect = gridEl.getBoundingClientRect();
          const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
          const t = {
            x: Math.floor((e.clientX - rect.left) / ldrag.cell) - ldrag.offX,
            y: Math.floor((e.clientY - rect.top) / ldrag.cell) - ldrag.offY,
            w: ldrag.w, h: ldrag.h
          };
          return { gridEl, trash, overTrash, inside, t, ok: inside && fits(t, ldrag.i) };
        };
        const onMove = (e) => {
          if (!ldrag || tab !== 'layout') return;
          const tg = labTarget(e); if (!tg) return;
          const ghost = tg.gridEl.querySelector('.le-ghost');
          tg.trash.classList.toggle('over', tg.overTrash && ldrag.i >= 0);
          if (!tg.inside) { ghost.hidden = true; return; }
          const C = ldrag.cell;
          ghost.hidden = false;
          ghost.classList.toggle('bad', !tg.ok);
          Object.assign(ghost.style, { left: tg.t.x * C + 'px', top: tg.t.y * C + 'px', width: tg.t.w * C + 'px', height: tg.t.h * C + 'px' });
        };
        const onUp = (e) => {
          paint = null;
          if (!ldrag) return;
          const tg = labTarget(e);
          document.body.classList.remove('le-dragging');
          if (tg) {
            if (tg.overTrash && ldrag.i >= 0) lab.tables.splice(ldrag.i, 1);
            else if (tg.ok) {
              if (ldrag.i >= 0) lab.tables[ldrag.i] = { ...lab.tables[ldrag.i], x: tg.t.x, y: tg.t.y };
              else lab.tables.push(tg.t);
            } else if (tg.inside) toast('다른 책상과 겹치거나 격자 밖이에요.');
          }
          ldrag = null;
          if (tab === 'layout' && mode === 'lab') drawLab();
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        onClose(() => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          document.body.classList.remove('le-dragging');
        });

        // --- 남녀 열 지정 ---
        function drawColg() {
          const L = localLayout(), geo = geometry(L, false);
          const seats = Seating.analyze(L.grid, L.kind, L.groups).seats;
          const cnt = genderCount(students);
          const seatCols = {};
          for (const s of seats) seatCols[s.c] = (seatCols[s.c] || 0) + 1;
          const want = { 남: 0, 여: 0 };
          for (const [col, v] of Object.entries(colG)) if (seatCols[col]) want[v] += seatCols[col];
          const tables = L.kind === 'lab' ? L.tables.map((t) => `<div class="fx-table" style="${tableArea(t, geo, false)}"></div>`).join('') : '';
          const cells = seats.map((s) => {
            const v = colG[s.c] || '', p = geo.map(s.r, s.c);
            return `<div class="fx-seat ${v === '남' ? 'boy' : v === '여' ? 'girl' : ''}" style="grid-row:${p.dr + 1};grid-column:${p.dc + 1}"></div>`;
          }).join('') + blockedCells(L, geo, 'fx-blk');
          bodyEl.innerHTML = `<p class="muted">줄(열) 위의 칩을 누르세요. 누를 때마다 <b>자유 → 남 → 여</b>로 바뀌어요.
            한 줄이라도 정하면 짝꿍 성별이 <b>[줄마다 남/여]</b>로 바뀌어요.</p>
            <div class="ge-tools">
              ${Object.keys(colG).length ? '<button class="btn sm" data-cgclear>모두 자유로</button>' : ''}
              <span class="ge-info colg-info">남자 자리 <b>${want['남']}</b>석 (남학생 ${cnt.m}명) · 여자 자리 <b>${want['여']}</b>석 (여학생 ${cnt.f}명)
                ${want['남'] < cnt.m || want['여'] < cnt.f ? '<em class="warn">· 자리가 모자란 쪽은 다른 성별이 앉아요</em>' : ''}</span>
            </div>
            <div class="fx-board colg-board" style="${seatVars()}">
              <div class="fx-front">칠판</div>
              ${colStrip(L, colG, '', false)}
              <div class="fx-grid" style="grid-template-columns:${geo.colT.join(' ')};grid-template-rows:${geo.rowT.join(' ')}">${tables}${cells}</div>
            </div>`;
          bodyEl.onclick = (e) => {
            if (e.target.closest('[data-cgclear]')) { colG = {}; colgTouched = true; draw(); return; }
            const chip = e.target.closest('[data-col]'); if (!chip) return;
            const col = chip.dataset.col, v = nextColG(colG[col]);
            if (v) colG[col] = v; else delete colG[col];
            colgTouched = true;
            draw();
          };
        }

        // --- 짝꿍 지정 ---
        function drawPairs() {
          const partnerOf = (id) => { const p = pairs.find((x) => x.includes(id)); return p ? (p[0] === id ? p[1] : p[0]) : null; };
          bodyEl.innerHTML = `<p class="muted">두 학생을 차례로 누르면 짝꿍으로 지정돼요. 지정한 짝꿍은 자리 배치할 때 <b>반드시 나란히(짝 자리)</b> 앉아요.
            ${mode === 'lab' ? '교과실에서는 같은 모둠 책상의 옆자리에 앉아요.' : ''}</p>
            <div class="pr-layout">
              <div class="pick-grid">${students.map((s) => {
                const p = partnerOf(s.id);
                return `<button class="pick ${pickA === s.id ? 'on' : ''} ${p ? 'paired' : ''}" data-sid="${s.id}"><b>${esc(s.num)}</b> ${esc(s.name)}${p ? `<small>💞 ${esc(byId[p].name)}</small>` : ''}</button>`;
              }).join('') || '<p class="muted">명단에 학생이 없어요.</p>'}</div>
              <div class="pr-list"><h4>지정된 짝꿍 ${pairs.length}쌍</h4>
                ${pairs.map((p, i) => `<div class="pr-row"><span>${esc(byId[p[0]].name)}</span>💞<span>${esc(byId[p[1]].name)}</span><button class="icon-btn" data-del="${i}" title="해제">✕</button></div>`).join('') || '<p class="muted">아직 없어요.</p>'}
                ${pairs.length ? '<button class="btn sm danger-line" data-pclear style="margin-top:10px">모두 해제</button>' : ''}</div>
            </div>
            ${pickA ? `<p class="pr-hint">👉 <b>${esc(byId[pickA].name)}</b> 학생의 짝꿍을 고르세요 (다시 누르면 취소)</p>` : ''}`;
          bodyEl.onclick = (e) => {
            const del = e.target.closest('[data-del]');
            if (del) { pairs.splice(+del.dataset.del, 1); draw(); return; }
            if (e.target.closest('[data-pclear]')) { pairs = []; draw(); return; }
            const b = e.target.closest('[data-sid]'); if (!b) return;
            const sid = b.dataset.sid;
            if (!pickA) pickA = sid;
            else if (pickA === sid) pickA = null;
            else {
              pairs = pairs.filter((p) => !p.includes(pickA) && !p.includes(sid));
              pairs.push([pickA, sid]);
              const rel = roster.relations.find((x) => (x.a === pickA && x.b === sid) || (x.a === sid && x.b === pickA));
              if (rel && rel.type !== 'good') toast(`⚠️ 두 학생은 "${REL[rel.type].label}" 관계로 설정되어 있어요. 짝꿍 지정이 우선 적용돼요.`);
              pickA = null;
            }
            draw();
          };
        }

        // --- 자리 미리 지정 ---
        function drawFixed() {
          const L = localLayout(), geo = geometry(L, false);
          const seats = Seating.analyze(L.grid, L.kind, L.groups).seats;
          const keys = new Set(seats.map((s) => s.key));
          for (const k of Object.keys(fixed)) if (!keys.has(k)) delete fixed[k];
          const placed = new Set(Object.values(fixed));
          const tables = L.kind === 'lab' ? L.tables.map((t) => `<div class="fx-table" style="${tableArea(t, geo, false)}"></div>`).join('') : '';
          const cells = seats.map((s) => {
            const p = geo.map(s.r, s.c), st = byId[fixed[s.key]];
            return `<button class="fx-seat ${st ? 'has' : ''}" data-key="${s.key}" style="grid-row:${p.dr + 1};grid-column:${p.dc + 1}">${st ? esc(st.name) : ''}</button>`;
          }).join('') + blockedCells(L, geo, 'fx-blk');
          bodyEl.innerHTML = `<p class="muted">① 왼쪽에서 학생을 고르고 ② 앉힐 자리를 누르세요. 미리 지정한 자리는 배치할 때 그대로 고정돼요. 지정된 자리를 다시 누르면 비워져요.</p>
            <div class="fx-layout">
              <div><div class="pick-grid small">${students.map((s) => `<button class="pick ${pickStu === s.id ? 'on' : ''} ${placed.has(s.id) ? 'used' : ''}" data-sid="${s.id}"><b>${esc(s.num)}</b> ${esc(s.name)}</button>`).join('')}</div>
                ${placed.size ? '<button class="btn sm danger-line" data-fxclear style="margin-top:10px">모두 비우기</button>' : ''}</div>
              <div class="fx-board ${L.kind === 'bus' ? 'bus' : ''}"><div class="fx-front">${L.kind === 'bus' ? '버스 앞' : '칠판'}</div>
                <div class="fx-grid" style="grid-template-columns:${geo.colT.join(' ')};grid-template-rows:${geo.rowT.join(' ')}">${tables}${cells}</div></div>
            </div>
            ${pickStu ? `<p class="pr-hint">👉 <b>${esc(byId[pickStu].name)}</b> 학생을 앉힐 자리를 누르세요</p>` : ''}`;
          bodyEl.onclick = (e) => {
            if (e.target.closest('[data-fxclear]')) { for (const k of Object.keys(fixed)) delete fixed[k]; draw(); return; }
            const sb = e.target.closest('[data-sid]');
            if (sb) { pickStu = pickStu === sb.dataset.sid ? null : sb.dataset.sid; draw(); return; }
            const seat = e.target.closest('[data-key]'); if (!seat) return;
            const key = seat.dataset.key;
            if (pickStu) {
              for (const k of Object.keys(fixed)) if (fixed[k] === pickStu) delete fixed[k];
              fixed[key] = pickStu;
              pickStu = null;
            } else if (fixed[key]) delete fixed[key];
            else toast('먼저 왼쪽에서 학생을 골라 주세요.');
            draw();
          };
        }

        draw();
      }
    });
  }

  // ---------- 자리 배치 ----------
  function arrangeOpts(rec, roster) {
    const c = rec.config;
    return {
      grid: rec.grid, kind: rec.kind, groups: rec.groups || null, students: rec.students,
      genderMode: c.genderMode, genderOrder: c.genderOrder, colGender: c.colGender || {},
      avoidPrev: c.avoidPrev, prevPairs: new Set(rec.prevPairs || []),
      useRelations: c.useRelations && !!roster, relations: roster ? roster.relations : [], strength: c.strength,
      forcedPairs: rec.forcedPairs || []
    };
  }
  function shuffleRecord(rec, roster) {
    rec.config.useRelations = S.settings.useRelations;
    rec.config.strength = S.settings.strength;
    rec.forcedPairs = validPairs(roster);
    const fixed = rec.config.fixedEnabled ? getFixed(roster, rec.mode || 'classroom', rec.grid) : {};
    const res = Seating.arrange({ ...arrangeOpts(rec, roster), fixed });
    rec.seats = res.seats;
    rec.report = res.report;
    if (res.unplaced.length) toast(`${res.unplaced.length}명이 자리를 받지 못했어요. 좌석을 늘려 주세요.`);
  }

  async function startArrange() {
    const mode = curMode(), c = S.configs[mode], roster = activeRoster(), students = validStudents(roster);
    if (!students.length) {
      modal({
        title: '학생 명단이 비어 있어요',
        body: '<p>먼저 [학생 명단]에서 엑셀 파일을 불러오거나 학생을 추가해 주세요.</p>',
        buttons: [{ label: '닫기' }, { label: '명단으로 가기', cls: 'primary', fn: () => { ui.page = 'roster'; render(); } }]
      });
      return;
    }
    const L = buildLayout(mode, c, students.length);
    const seatCount = Seating.countSeats(L.grid);
    if (seatCount < students.length) {
      modal({
        title: '좌석이 부족해요',
        body: `<p>좌석 <b>${seatCount}</b>개, 학생 <b>${students.length}</b>명이에요.<br>${mode === 'classroom' ? '줄 수를 늘리거나 대형을 바꿔 주세요.' : '[자리 변경하기]에서 좌석이나 책상을 추가해 주세요.'}</p>`,
        buttons: [{ label: '확인' }, { label: '자리 변경하기', cls: 'primary', fn: () => { openChange(mode, 'layout'); } }]
      });
      return;
    }
    const fixed = c.fixedEnabled ? getFixed(roster, mode, L.grid) : {};
    const base = buildLayout(mode, { ...c, customGrid: null, freeGrid: null, busGrid: null, labGrid: null }, students.length);
    const session = {
      id: uid('ss'), mode, title: (c.title || '').trim() || defaultTitle(mode),
      rosterId: roster.id, rosterName: roster.name, config: clone(c),
      layout: { grid: L.grid, kind: L.kind, groups: L.groups || null, tables: L.tables || null, name: L.name, baseGrid: base.grid },
      students: snapshot(students), relations: clone(roster.relations), pairs: validPairs(roster), fixed
    };
    await api.displayOpen({ session, settings: displaySettings() });
    ui.displayOpen = true;
    ui.displayRec = null;
    toast('자리 배치 창을 열었어요. 창에서 자리 고정·짝꿍을 정하고 [🎲 결과 보기]를 누르세요.');
  }

  // ---------- 자리 배치 창 / 학생 화면 ----------
  function displaySettings() {
    const st = S.settings;
    return { theme: st.theme, genderColor: st.genderColor, seatColor: st.seatColor, nameScale: st.nameScale, revealSpeed: st.revealSpeed, useRelations: st.useRelations, strength: st.strength };
  }
  async function showOnDisplay(rec) {
    await api.displayOpen({ view: rec, settings: displaySettings() });
    ui.displayOpen = true;
    ui.displayRec = rec;
    if (ui.board) renderToolbar();
  }
  function pushDisplay(rec) {
    if (ui.displayOpen && ui.displayRec && rec && ui.displayRec.id === rec.id) {
      ui.displayRec = rec;
      api.displayUpdate({ view: rec, settings: displaySettings() });
    }
  }

  // 클릭 두 번으로 자리 맞바꾸기
  function swapStep(rec, sel, key, fixed) {
    const isFixed = (k) => !!rec.seats[k] && fixed[k] === rec.seats[k];
    if (!sel) {
      if (!rec.seats[key]) { toast('먼저 학생이 앉아 있는 자리를 누르세요.'); return { sel: null }; }
      if (isFixed(key)) { toast('📍 고정된 자리예요. 고정을 풀어야 바꿀 수 있어요.'); return { sel: null }; }
      return { sel: key };
    }
    if (sel === key) return { sel: null };
    if (isFixed(key)) { toast('📍 고정된 자리와는 바꿀 수 없어요.'); return { sel }; }
    const a = rec.seats[sel], b = rec.seats[key];
    if (b) rec.seats[sel] = b; else delete rec.seats[sel];
    rec.seats[key] = a;
    return { sel: null, swapped: true };
  }

  async function seatClick(key) {
    const b = ui.board;
    if (!b || b.revealing) return;
    if (b.mode === 'popup') { popupSeatClick(key); return; }
    if (b.mode !== 'edit') return; // 보기 전용: 눌러도 아무것도 바뀌지 않음
    if (isBlocked(b.rec, key)) { toast('✕ 빈자리에는 앉을 수 없어요.'); return; }
    const rec = b.rec, roster = rosterById(rec.rosterId);
    const fixed = rec.config && rec.config.fixedEnabled && roster ? getFixed(roster, rec.mode || 'classroom', rec.grid) : {};
    const r = swapStep(rec, ui.swapSel, key, fixed);
    ui.swapSel = r.sel;
    renderBoard();
    if (r.swapped) {
      rec.report = Seating.evaluate({ ...arrangeOpts(rec, roster), seats: rec.seats });
      rec.updatedAt = new Date().toISOString();
      pushDisplay(rec);
      if (rec.file) rec.file = await api.saveHistory(rec);
    }
  }

  // ----- 자리 배치 창 (팝업) -----
  function readyRec() {
    const s = P.session;
    return {
      id: 'ready', mode: s.mode, title: s.title, rosterId: s.rosterId, rosterName: s.rosterName,
      kind: s.layout.kind, groups: s.layout.groups, tables: s.layout.tables, layoutName: s.layout.name, grid: s.layout.grid,
      config: s.config, students: s.students, seats: { ...P.fixed }
    };
  }
  function syncFixed() {
    const s = P.session;
    api.sendDisplayEvent({ type: 'setFixed', rosterId: s.rosterId, mode: s.mode, grid: s.layout.grid, seats: { ...P.fixed } });
  }
  // 좌석표에서 좌석을 없애거나 늘렸을 때 (선생님 창에 보내서 저장)
  function setGridRows(rows) {
    const s = P.session;
    s.layout.grid = rows;
    if (s.layout.kind === 'lab') s.layout.groups = Seating.labGroups(rows, s.layout.tables || []);
    const keys = new Set(Seating.analyze(rows, s.layout.kind, s.layout.groups).seats.map((x) => x.key));
    for (const k of Object.keys(P.fixed)) if (!keys.has(k)) delete P.fixed[k];
    P.rec = null; P.sel = null;
    ui.board.rec = readyRec();
    renderBoard();
    api.sendDisplayEvent({ type: 'setLayout', rosterId: s.rosterId, mode: s.mode, grid: rows, fixed: { ...P.fixed } });
  }
  function popupToggleSeat(key) {
    const g = Seating.normalizeGrid(P.session.layout.grid).map((r) => r.split(''));
    const [r, c] = key.split('-').map(Number);
    if (!g[r] || g[r][c] === undefined) return;
    g[r][c] = g[r][c] === 'S' || g[r][c] === 'X' ? '.' : 'S';
    setGridRows(g.map((x) => x.join('')));
  }
  // ✕ 빈자리 : 좌석 ↔ 빈자리 (빈자리에는 아무도 배정되지 않아요)
  function popupBlockSeat(key) {
    const g = Seating.normalizeGrid(P.session.layout.grid).map((r) => r.split(''));
    const [r, c] = key.split('-').map(Number);
    if (!g[r] || (g[r][c] !== 'S' && g[r][c] !== 'X')) return;
    g[r][c] = g[r][c] === 'S' ? 'X' : 'S';
    setGridRows(g.map((x) => x.join('')));
  }
  const isBlocked = (rec, key) => { const [r, c] = key.split('-').map(Number); const g = Seating.normalizeGrid(rec.grid); return !!g[r] && g[r][c] === 'X'; };

  // ---------- 🙋 학생 자리 고르기 (선택권 있는 학생) ----------
  const pickFixed = () => { const o = {}; for (const [k, sid] of Object.entries(P.fixed)) if (!P.pickKeys[k]) o[k] = sid; return o; };
  function pickPlan() {
    const s = P.session;
    return {
      title: s.title, mode: s.mode, kind: s.layout.kind, grid: s.layout.grid, groups: s.layout.groups || null, tables: s.layout.tables || null,
      genderMode: s.config.genderMode, colGender: s.config.genderMode === 'column' ? { ...P.colGender } : {},
      fixed: pickFixed(), students: s.students.map((x) => x.id), sig: gridSig(s.layout.grid)
    };
  }
  function mergePicks(pick) {
    if (!pick || !P.session) return;
    P.pick = pick;
    const ids = new Set(P.session.students.map((x) => x.id));
    const keys = new Set(Seating.analyze(P.session.layout.grid, P.session.layout.kind, P.session.layout.groups).seats.map((x) => x.key));
    let changed = false;
    // 학생이 취소한 자리는 비우기
    for (const k of Object.keys(P.pickKeys)) {
      if (!(pick.picks || {})[k] || pick.picks[k] !== P.pickKeys[k]) { if (P.fixed[k] === P.pickKeys[k]) delete P.fixed[k]; delete P.pickKeys[k]; changed = true; }
    }
    for (const [k, sid] of Object.entries(pick.picks || {})) {
      if (!ids.has(sid) || !keys.has(k) || P.fixed[k] === sid) { if (P.fixed[k] === sid) P.pickKeys[k] = sid; continue; }
      for (const kk of Object.keys(P.fixed)) if (P.fixed[kk] === sid) delete P.fixed[kk];
      P.fixed[k] = sid; P.pickKeys[k] = sid; changed = true;
    }
    if (changed) { syncFixed(); if (!P.rec && ui.board) ui.board.rec = readyRec(); }
    if (ui.board) renderBoard();
  }
  function pickPoll(on) {
    clearInterval(P.pickTimer); P.pickTimer = null;
    if (on) P.pickTimer = setInterval(async () => { try { mergePicks(await api.pickGet()); } catch (e) {} }, 4000);
  }
  async function pickStart() {
    const s = P.session;
    if (s.rosterId !== HUB_ID) { toast("학생 자리 고르기는 '우리 반 (학급 허브)' 명단으로 배치할 때만 할 수 있어요."); return; }
    if (P.rec) { toast('결과를 지우고 자리 고르기를 시작해요. 다 고른 뒤 [결과 보기]를 누르세요.'); P.rec = null; ui.board.rec = readyRec(); }
    modal({
      title: '🙋 학생 자리 고르기',
      body: `<p><b>자리 선택권</b>이 있는 학생만 자기 화면(<b>자리 배치 보기</b>)에서 앉고 싶은 자리를 골라요. 한 자리를 고르면 선택권 1장을 써요.</p>
        <p class="muted">· ✕ 빈자리와 📍 미리 정한 자리는 고를 수 없어요.<br>· 줄마다 남/여를 정했다면 자기 성별 줄에서만 골라요.<br>· 학생이 고른 자리는 이 화면에 🙋로 들어오고, 그대로 고정돼요.<br>· 다 고르면 [마감] → [🎲 결과 보기]를 누르면 나머지 학생이 배치돼요.</p>`,
      buttons: [{ label: '취소' }, {
        label: '자리 고르기 시작', cls: 'primary', fn: () => {
          api.pickOpen(pickPlan()).then((r) => {
            mergePicks(r.pick); pickPoll(true);
            toast(r.withTicket ? `🙋 자리 고르기를 열었어요. 선택권이 있는 학생 ${r.withTicket}명에게 알렸어요.` : '🙋 자리 고르기를 열었어요. (지금은 선택권이 있는 학생이 없어요 — 선생님 관리실에서 줄 수 있어요)');
          }).catch((e) => toast('열지 못했어요: ' + e.message));
        }
      }]
    });
  }
  async function pickStop() {
    try { mergePicks(await api.pickGet()); const p = await api.pickClose(); P.pick = p; } catch (e) { toast('마감하지 못했어요: ' + e.message); return; }
    pickPoll(false);
    renderBoard();
    toast(`자리 고르기를 마감했어요. 학생이 고른 ${Object.keys(P.pickKeys).length}자리는 고정돼요. [🎲 결과 보기]를 누르세요.`);
  }
  const pickOpen = () => !!(P.pick && P.pick.open);
  const pickPush = () => { if (pickOpen()) api.pickUpdate(pickFixed()).catch(() => {}); };

  // ---------- 📢 학생 화면에 게시 ----------
  async function publishRec(rec) {
    if (rec.rosterId !== HUB_ID) { toast("학생 화면에는 '우리 반 (학급 허브)' 명단으로 배치한 자리표만 게시할 수 있어요."); return; }
    try {
      const r = await api.publish({ title: rec.title, mode: rec.mode || 'classroom', kind: rec.kind, grid: rec.grid, groups: rec.groups || null, tables: rec.tables || null, seats: rec.seats });
      if (window.SeatHub) window.SeatHub.pub = { title: rec.title, at: Date.now() };
      toast(`📢 학생 화면에 게시했어요. (${r.count}명) 학생들은 [자리 배치 보기]에서 자기 자리를 확인해요.`);
    } catch (e) { toast('게시하지 못했어요: ' + e.message); }
  }
  // ---------- 🔄 자리 다시 뽑기 (포인트 장터 '자리 다시 뽑기권'과 연동) ----------
  //  · 뽑기권을 가진 학생(1장 이상)만 보여요 · 학생을 고르고 [다시 뽑기] → 확인 → 1장 차감·기록 → 다시 뽑기
  //  · 아무도 안 고르고 [다시 뽑기] → "그냥 자리를 다시 뽑을까요?"
  const RR_IMG = 'img/reroll-ticket.jpg';
  async function rerollOpen() {
    const s = P.session, b = ui.board;
    if (!s || !P.rec || (b && b.revealing)) return;
    const hubOk = s.rosterId === HUB_ID;
    let list = [], err = '';
    if (hubOk) {
      try {
        const r = await api.rerollList();
        const inSession = new Set(s.students.map((x) => x.id));
        list = (r.list || []).filter((x) => x.n > 0 && inSession.has(x.sid));
        if (!r.hasItem) err = '포인트 장터에 아직 <b>자리 다시 뽑기권</b>이 없어요. (선생님 화면 → 포인트 장터 → 🎟 자리 다시 뽑기권 만들기)';
      } catch (e) { err = '뽑기권 목록을 불러오지 못했어요: ' + esc(e.message); }
    } else err = "자리 다시 뽑기권은 <b>'우리 반 (학급 허브)'</b> 명단으로 배치할 때 쓸 수 있어요.";
    let pick = null;
    const cards = list.length
      ? '<div class="rr-grid">' + list.map((x) => `<button type="button" class="rr-card" data-sid="${esc(x.sid)}"><img alt="" src="${RR_IMG}"><span class="rr-num">${esc(String(x.num))}번</span><span class="rr-name">${esc(x.name || '')}</span><span class="rr-cnt">🎟 × ${x.n}</span></button>`).join('') + '</div>'
      : `<div class="rr-empty"><img alt="" src="${RR_IMG}"><p>${err || '자리 다시 뽑기권을 가진 학생이 없어요.'}</p></div>`;
    modal({
      title: '🔄 자리 다시 뽑기', wide: true,
      body: (list.length ? '<p class="muted">뽑기권을 쓸 학생을 누른 뒤 [🎲 다시 뽑기]를 누르세요. 학생을 고르지 않으면 그냥 다시 뽑아요.</p>' : '') + cards,
      buttons: [
        { label: '닫기' },
        { label: '🎲 다시 뽑기', cls: 'primary', fn: (close) => {
          const x = pick && list.find((y) => y.sid === pick);
          close();
          if (x) {
            modal({
              title: '🎟 자리 다시 뽑기권 사용',
              body: `<div class="rr-ask"><img alt="" src="${RR_IMG}"><p><b>${esc(String(x.num))}번 ${esc(x.name || '')}</b> 학생의<br>자리 다시 뽑기권을 사용할까요?</p><p class="muted">가진 뽑기권 ${x.n}장 → ${x.n - 1}장</p></div>`,
              buttons: [{ label: '아니요' }, { label: '예, 사용할게요', cls: 'primary', fn: () => { rerollUse(x); } }]
            });
          } else {
            modal({ title: '🎲 자리 다시 뽑기', body: '<p>그냥 자리를 다시 뽑을까요?</p>', buttons: [{ label: '아니요' }, { label: '예, 다시 뽑기', cls: 'primary', fn: () => { popupStart(); } }] });
          }
          return false;
        } }
      ],
      onMount: (root) => {
        root.querySelectorAll('.rr-card').forEach((c) => (c.onclick = () => {
          pick = pick === c.dataset.sid ? null : c.dataset.sid;
          root.querySelectorAll('.rr-card').forEach((y) => y.classList.toggle('on', y.dataset.sid === pick));
        }));
      }
    });
  }
  let rrBusy = false;
  async function rerollUse(x) {
    if (rrBusy) return; rrBusy = true;
    try {
      const r = await api.rerollUse({ sid: x.sid, title: P.session ? P.session.title : '' }); // 먼저 1장 차감·기록 (실패하면 다시 뽑지 않아요)
      toast(`🎟 ${x.num}번 ${x.name || ''}의 뽑기권 1장을 썼어요. (남은 ${r.left}장) 자리를 다시 뽑아요!`);
      await popupStart();
    } catch (e) { toast('뽑기권을 쓰지 못했어요: ' + e.message); }
    finally { rrBusy = false; }
  }
  async function popupStart() {
    const s = P.session, b = ui.board;
    if (!s || (b && b.revealing)) return;
    const roster = S.rosters[0];
    let prevPairs = P.rec ? P.rec.prevPairs : [];
    if (!P.rec && s.config.avoidPrev) {
      try {
        const list = await api.listHistory();
        const last = list.find((h) => h.rosterId === s.rosterId && (h.mode || 'classroom') === s.mode);
        if (last) prevPairs = [...Seating.pairsOfRecord(await api.getHistory(last.file))];
      } catch (_) {}
    }
    const ids = new Set(s.students.map((x) => x.id));
    const base = P.rec
      ? { id: P.rec.id, file: P.rec.file, createdAt: P.rec.createdAt, updatedAt: new Date().toISOString() }
      : { id: uid('h'), createdAt: new Date().toISOString() };
    const rec = {
      ...base, mode: s.mode, title: s.title, rosterId: s.rosterId, rosterName: s.rosterName,
      kind: s.layout.kind, groups: s.layout.groups, tables: s.layout.tables, layoutName: s.layout.name, grid: s.layout.grid,
      config: { ...s.config, useRelations: S.settings.useRelations !== false, strength: S.settings.strength || 'normal' },
      prevPairs, students: s.students, forcedPairs: P.pairs.filter((p) => ids.has(p[0]) && ids.has(p[1])), seats: {}, report: null
    };
    const res = Seating.arrange({ ...arrangeOpts(rec, roster), fixed: P.fixed });
    rec.seats = res.seats;
    rec.report = res.report;
    if (res.unplaced.length) toast(`${res.unplaced.length}명이 자리를 받지 못했어요. 좌석을 늘려 주세요.`);
    P.rec = rec; P.sel = null; P.fixMode = false;
    ui.board = { rec, mode: 'popup', revealing: false, timer: null };
    renderBoard();
    runReveal(rec.config.effect);
    rec.file = await api.saveHistory(rec);
    api.sendDisplayEvent({ type: 'historySaved' });
  }
  async function popupSeatClick(key) {
    if (P.view) return;
    if (P.blockMode) { popupBlockSeat(key); return; }
    if (P.editMode) { popupToggleSeat(key); return; }
    if (isBlocked(ui.board.rec, key)) { toast('✕ 빈자리예요. [✕ 빈자리]를 눌러 좌석으로 되돌릴 수 있어요.'); return; }
    if (!P.rec) { openFixPicker(key); return; }
    if (P.fixMode) {
      const sid = P.rec.seats[key];
      if (!sid) return;
      if (P.fixed[key] === sid) delete P.fixed[key];
      else {
        for (const k of Object.keys(P.fixed)) if (P.fixed[k] === sid) delete P.fixed[k];
        P.fixed[key] = sid;
      }
      syncFixed(); pickPush();
      renderBoard();
      return;
    }
    const r = swapStep(P.rec, P.sel, key, P.fixed);
    P.sel = r.sel;
    renderBoard();
    if (r.swapped) {
      P.rec.report = Seating.evaluate({ ...arrangeOpts(P.rec, S.rosters[0]), seats: P.rec.seats });
      P.rec.updatedAt = new Date().toISOString();
      P.rec.file = await api.saveHistory(P.rec);
      api.sendDisplayEvent({ type: 'historySaved' });
    }
  }
  function openFixPicker(key) {
    const s = P.session, cur = P.fixed[key];
    const placed = new Set(Object.values(P.fixed));
    const commit = () => { for (const k of Object.keys(P.pickKeys)) if (P.fixed[k] !== P.pickKeys[k]) delete P.pickKeys[k]; ui.board.rec = readyRec(); renderBoard(); syncFixed(); pickPush(); };
    modal({
      title: '📍 이 자리에 고정할 학생', wide: true,
      body: `<p class="muted">학생을 고르면 배치할 때 이 자리에 그대로 앉아요. 이미 다른 자리에 고정된 학생(주황색)을 고르면 이 자리로 옮겨져요.</p>
        <div class="pick-grid">${s.students.map((x) => `<button class="pick ${x.id === cur ? 'on' : ''} ${placed.has(x.id) && x.id !== cur ? 'used' : ''}" data-sid="${x.id}"><b>${esc(x.num)}</b> ${esc(x.name)}</button>`).join('')}</div>`,
      buttons: [...(cur ? [{ label: '고정 해제', cls: 'danger-line', fn: () => { delete P.fixed[key]; commit(); } }] : []), { label: '닫기' }],
      onMount: (root, close) => root.querySelectorAll('[data-sid]').forEach((btn) => {
        btn.onclick = () => {
          const sid = btn.dataset.sid;
          for (const k of Object.keys(P.fixed)) if (P.fixed[k] === sid) delete P.fixed[k];
          P.fixed[key] = sid;
          commit();
          close();
        };
      })
    });
  }
  function openPairsModal() {
    const s = P.session;
    const byId = Object.fromEntries(s.students.map((x) => [x.id, x]));
    let pairs = P.pairs.filter((p) => byId[p[0]] && byId[p[1]]).map((p) => p.slice());
    let pickA = null;
    modal({
      title: '💞 짝꿍 지정 — 어느 자리에 앉더라도 함께 짝으로', wide: true,
      body: '<div class="pm-body"></div>',
      buttons: [{ label: '취소' }, {
        label: '저장', cls: 'primary', fn: () => {
          P.pairs = pairs;
          S.rosters[0].pairs = pairs;
          api.sendDisplayEvent({ type: 'setPairs', rosterId: s.rosterId, pairs });
          renderToolbar();
          toast(P.rec ? `짝꿍 ${pairs.length}쌍을 저장했어요. [다시 배치]를 누르면 반영돼요.` : `짝꿍 ${pairs.length}쌍을 저장했어요.`);
        }
      }],
      onMount: (root) => {
        const el = root.querySelector('.pm-body');
        const partnerOf = (id) => { const p = pairs.find((x) => x.includes(id)); return p ? (p[0] === id ? p[1] : p[0]) : null; };
        const draw = () => {
          el.innerHTML = `<p class="muted">두 학생을 차례로 누르면 짝꿍으로 지정돼요. 배치할 때 어떤 자리가 되더라도 <b>두 학생은 반드시 나란히(짝 자리)</b> 앉아요.</p>
            <div class="pr-layout">
              <div class="pick-grid">${s.students.map((x) => {
                const p = partnerOf(x.id);
                return `<button class="pick ${pickA === x.id ? 'on' : ''} ${p ? 'paired' : ''}" data-sid="${x.id}"><b>${esc(x.num)}</b> ${esc(x.name)}${p ? `<small>💞 ${esc(byId[p].name)}</small>` : ''}</button>`;
              }).join('')}</div>
              <div class="pr-list"><h4>지정된 짝꿍 ${pairs.length}쌍</h4>
                ${pairs.map((p, i) => `<div class="pr-row"><span>${esc(byId[p[0]].name)}</span>💞<span>${esc(byId[p[1]].name)}</span><button class="icon-btn" data-del="${i}" title="해제">✕</button></div>`).join('') || '<p class="muted">아직 없어요.</p>'}
                ${pairs.length ? '<button class="btn sm danger-line" data-pclear style="margin-top:10px">모두 해제</button>' : ''}</div>
            </div>
            ${pickA ? `<p class="pr-hint">👉 <b>${esc(byId[pickA].name)}</b> 학생의 짝꿍을 고르세요 (다시 누르면 취소)</p>` : ''}`;
        };
        el.onclick = (e) => {
          const del = e.target.closest('[data-del]');
          if (del) { pairs.splice(+del.dataset.del, 1); draw(); return; }
          if (e.target.closest('[data-pclear]')) { pairs = []; draw(); return; }
          const btn = e.target.closest('[data-sid]'); if (!btn) return;
          const sid = btn.dataset.sid;
          if (!pickA) pickA = sid;
          else if (pickA === sid) pickA = null;
          else {
            pairs = pairs.filter((p) => !p.includes(pickA) && !p.includes(sid));
            pairs.push([pickA, sid]);
            const rel = (s.relations || []).find((x) => (x.a === pickA && x.b === sid) || (x.a === sid && x.b === pickA));
            if (rel && rel.type !== 'good') toast(`⚠️ 두 학생은 "${REL[rel.type].label}" 관계로 설정되어 있어요. 짝꿍 지정이 우선 적용돼요.`);
            pickA = null;
          }
          draw();
        };
        draw();
      }
    });
  }
  function renderPopupToolbar() {
    const b = ui.board, tb = $('#board-toolbar'), s = P.session;
    const ready = !P.view && !P.rec;
    document.body.classList.toggle('p-ready', ready && !P.editMode);
    $('#big-start').hidden = !ready || b.revealing || P.editMode;
    if (P.view) {
      tb.innerHTML = `<div class="tb-title">${esc(b.rec.title)} <small>배치 기록 · 보기 전용</small></div>
        <div class="tb-right"><button class="tb-btn" data-act="pToolbar">🙈 버튼 숨기기</button></div>`;
      return;
    }
    const fixedN = Object.keys(P.fixed).length;
    const seatN = Seating.countSeats(s.layout.grid), stuN = s.students.length;
    const editBtn = `<button class="tb-btn ${P.editMode ? 'on' : ''}" data-act="pEditMode">✏️ 좌석 편집</button><button class="tb-btn ${P.blockMode ? 'on' : ''}" data-act="pBlockMode">✕ 빈자리</button>`;
    const hubOk = s.rosterId === HUB_ID;
    const pickN = P.pick && P.pick.open ? Object.keys(P.pick.picks || {}).length : 0;
    const pickBtn = !hubOk ? '' : pickOpen()
      ? `<span class="tb-badge pick">🙋 자리 고르는 중 · ${pickN}명 골랐어요</span><button class="tb-btn yellow" data-act="pPickClose">⏹ 자리 고르기 마감</button>`
      : '<button class="tb-btn" data-act="pPick">🙋 학생 자리 고르기</button>';
    const pubBtn = hubOk ? '<button class="tb-btn" data-act="pPublish">📢 학생 화면에 게시</button>' : '';
    const colBtn = s.layout.kind === 'bus' ? ''
      : `<button class="tb-btn ${P.colMode ? 'on' : ''}" data-act="pColMode">👫 줄마다 남/여</button>`;
    let right;
    if (b.revealing) right = '<button class="tb-btn primary" data-act="bSkip">건너뛰기 ⏭</button>';
    else if (P.blockMode) {
      const xn = (s.layout.grid.join('').match(/X/g) || []).length;
      right = `<span class="tb-hint">좌석을 누르면 <b>✕ 빈자리</b>가 되고, 다시 누르면 좌석으로 돌아와요. 빈자리에는 아무도 배정되지 않아요.</span>
        <span class="tb-badge ${seatN < stuN ? 'warn' : ''}">앉을 자리 ${seatN} / 학생 ${stuN} · 빈자리 ${xn}</span>
        <button class="tb-btn start" data-act="pBlockMode">✅ 끝내기</button>`;
    } else if (P.editMode) {
      right = `<span class="tb-hint">좌석을 누르면 없애고, 빈칸 ＋를 누르면 좌석이 생겨요</span>
        <span class="tb-badge ${seatN < stuN ? 'warn' : ''}">좌석 ${seatN} / 학생 ${stuN}</span>
        <span class="tb-hint">줄</span><button class="tb-btn sq" data-act="pGrid" data-g="row-">−</button><button class="tb-btn sq" data-act="pGrid" data-g="row+">＋</button>
        <span class="tb-hint">칸</span><button class="tb-btn sq" data-act="pGrid" data-g="col-">−</button><button class="tb-btn sq" data-act="pGrid" data-g="col+">＋</button>
        <button class="tb-btn" data-act="pGrid" data-g="reset">처음 대형으로</button>
        <button class="tb-btn start" data-act="pEditMode">✅ 편집 끝내기</button>`;
    } else if (P.colMode) {
      right = `<span class="tb-hint">열을 누를 때마다 자유 → 남 → 여 로 바뀌어요</span>
        ${Object.keys(P.colGender).length ? '<button class="tb-btn" data-act="pColClear">모두 자유로</button>' : ''}
        <button class="tb-btn start" data-act="pColMode">✅ 끝내기</button>`;
    } else if (ready) {
      right = `<span class="tb-hint">📍 자리를 누르면 그 자리에 고정할 학생을 정해요</span>
        ${pickBtn}
        ${editBtn}${colBtn}
        <button class="tb-btn" data-act="pPairs">💞 짝꿍 지정 (${P.pairs.length}쌍)</button>
        ${fixedN ? `<button class="tb-btn" data-act="pFixClear">📍 고정 해제 (${fixedN})</button>` : ''}
        <button class="tb-btn start" data-act="pStart">🎲 결과 보기</button>`;
    } else {
      right = `<span class="tb-hint">${P.fixMode ? '📍 고정하거나 풀 학생의 자리를 누르세요' : P.sel ? '👉 바꿀 다른 자리를 누르세요' : '두 자리를 차례로 누르면 서로 바뀌어요'}</span>
        <button class="tb-btn ${P.fixMode ? 'on' : ''}" data-act="pFixMode">📍 ${P.fixMode ? '고정 설정 끝내기' : `자리 고정 (${fixedN})`}</button>
        <button class="tb-btn" data-act="pPairs">💞 짝꿍 (${P.pairs.length})</button>
        ${editBtn}${colBtn}
        <button class="tb-btn yellow" data-act="pReroll">🔄 자리 다시 뽑기</button>
        <button class="tb-btn" data-act="bReport">🔍 점검</button>
        ${pubBtn}
        <button class="tb-btn" data-act="bPng" title="이미지로 저장">🖼</button>
        <button class="tb-btn" data-act="bXlsx" title="엑셀로 저장">📊</button>
        <button class="tb-btn" data-act="bPrint" title="인쇄">🖨</button>
        <button class="tb-btn" data-act="pToolbar" title="학생에게 보여줄 때 버튼 숨기기">🙈</button>`;
    }
    tb.innerHTML = `<div class="tb-title">${esc(s.title)} <small>${esc(s.rosterName)} · ${esc(s.layout.name)} · ${s.students.length}명</small></div>
      <div class="tb-right">${right}</div>`;
  }

  // ---------- 자리표 화면 ----------
  async function openBoard(rec, mode, fromHistory) {
    ui.board = { rec, mode, fromHistory: !!fromHistory, revealing: false, displayRevealing: false, timer: null };
    ui.swapSel = null;
    $('#app').hidden = true;
    $('#board').hidden = false;
    renderBoard();
    if (!IS_DISPLAY) { ui.displayOpen = await api.displayIsOpen(); renderToolbar(); }
  }
  async function closeBoard() {
    if (!ui.board) return;
    stopReveal();
    if (isFs) await api.setFullscreen(false);
    ui.board = null;
    $('#board').hidden = true;
    $('#app').hidden = false;
    if (ui.page === 'history') loadHistory();
    render();
  }

  function renderBoard() {
    const b = ui.board; if (!b) return;
    const rec = b.rec, teacher = !!S.settings.teacherView;
    const geo = geometry(rec, teacher), { grid, R } = geo;
    const byId = {}; rec.students.forEach((s) => { byId[s.id] = s; });
    const roster = rosterById(rec.rosterId);
    const recMode = rec.mode || 'classroom';
    const editing = b.mode === 'edit';
    const popup = b.mode === 'popup';
    const lockable = editing && rec.config && rec.config.fixedEnabled && !!roster;
    const fixed = popup ? P.fixed : lockable ? getFixed(roster, recMode, grid) : {};
    const sel = popup ? P.sel : editing ? ui.swapSel : null;
    const seatEdit = popup && P.editMode;
    const clickable = popup || editing;
    const aisles = rec.kind === 'bundan' ? new Set(Seating.aisleColumns(grid)) : new Set();
    const rowRank = {}; let k = 0;
    for (let r = 0; r < R; r++) if (grid[r].includes('S')) rowRank[r] = ++k;
    const colorOn = !!S.settings.genderColor;

    const cells = [];
    if (rec.kind === 'lab' && rec.tables) {
      rec.tables.forEach((t, i) => cells.push(`<div class="lab-table" style="${tableArea(t, geo, teacher)}"><span>${i + 1}모둠</span></div>`));
    }
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < geo.C; c++) {
        const p = geo.map(r, c), pos = `grid-row:${p.dr + 1};grid-column:${p.dc + 1}`;
        if (grid[r][c] === 'S') {
          const key = r + '-' + c, st = byId[rec.seats[key]];
          const locked = !!st && fixed[key] === st.id;
          const gcls = colorOn && st ? (st.gender === '남' ? 'boy' : st.gender === '여' ? 'girl' : '') : '';
          let inner = st ? `<span class="sn">${esc(st.num)}</span><span class="nm">${esc(st.name)}</span>` : '';
          if (st && lockable) inner += `<button class="lock-btn" data-act="bLock" data-key="${key}" title="${locked ? '고정 풀기' : '이 자리에 고정'}">${locked ? '🔒' : '📌'}</button>`;
          if (popup && locked) inner += `<span class="pin">${P.pickKeys[key] === st.id ? '🙋' : '📍'}</span>`;
          const blockable = popup && P.blockMode;
          cells.push(`<div class="seat ${st ? 'filled' : 'empty'} ${gcls} ${locked ? 'locked' : ''} ${popup && P.pickKeys[key] && st && P.pickKeys[key] === st.id ? 'picked' : ''} ${sel === key ? 'selected' : ''} ${clickable ? 'clickable' : ''} ${seatEdit || blockable ? 'editable' : ''}" data-key="${key}" style="${pos}" ${seatEdit ? 'title="누르면 이 좌석을 없애요"' : ''}>${inner}</div>`);
        } else if (grid[r][c] === 'X') {
          const bm = popup && (P.blockMode || seatEdit);
          cells.push(`<div class="seat blocked ${bm ? 'clickable' : ''}" data-key="${r + '-' + c}" style="${pos}" title="빈자리 — 아무도 배정되지 않아요"><span class="bx">✕</span><span class="bl">빈자리</span></div>`);
        } else if (seatEdit) {
          cells.push(`<div class="seat addcell clickable" data-key="${r + '-' + c}" style="${pos}" title="누르면 좌석이 생겨요"><span class="plus">＋</span></div>`);
        } else if (aisles.has(c) && rowRank[r]) {
          cells.push(`<div class="row-num" style="${pos}"><span>${rowRank[r]}</span></div>`);
        }
      }
    }
    const scale = { small: 0.8, normal: 1, large: 1.2 }[S.settings.nameScale] || 1;
    const vars = `--ns:${scale};${seatVars()}`;
    const gridStyle = seatEdit
      ? `grid-template-columns:repeat(${geo.C},minmax(0,1fr));grid-template-rows:repeat(${geo.R},minmax(0,1fr))`
      : `grid-template-columns:${geo.colT.join(' ')};grid-template-rows:${geo.rowT.join(' ')}`;
    const strip = popup && P.colMode && rec.kind !== 'bus' ? colStrip(rec, P.colGender, 'pColSet', teacher) : '';
    const title = esc(rec.title);
    let html;
    if (rec.kind === 'bus') {
      html = `<div class="board-inner bus-mode ${teacher ? 'teacher' : ''}" style="${vars}">
        <div class="bus-title"><span>🚌 ${title}</span></div>
        <div class="bus-area"><div class="bus-body">
          <div class="bus-front"><div class="bus-door">🚪 출입문</div><div class="bus-driver">🧑‍✈️ 운전석</div></div>
          <div class="seat-grid bus-grid" id="seat-grid" style="${gridStyle}">${cells.join('')}</div>
          <i class="wheel wl1"></i><i class="wheel wl2"></i><i class="wheel wl3"></i><i class="wheel wl4"></i>
        </div></div></div>`;
    } else {
      html = `<div class="board-inner ${teacher ? 'teacher' : ''}" style="${vars}">
        <div class="chalk-area"><div class="chalkboard"><span class="cb-label">칠&nbsp;&nbsp;&nbsp;판</span><span class="cb-title">${title}</span></div><div class="title-plate"><span class="hl">${title}</span></div></div>
        <div class="seat-stack" style="max-width:${geo.C * 190}px">${strip}
          <div class="seat-grid" id="seat-grid" style="${gridStyle};max-height:${R * (rec.kind === 'lab' ? 115 : 135)}px">${cells.join('')}</div>
        </div>
      </div>`;
    }
    $('#board-stage').innerHTML = html;
    renderToolbar();
    $('#btn-view').classList.toggle('on', teacher);
  }

  function renderToolbar() {
    const b = ui.board; if (!b) return;
    if (IS_DISPLAY) { renderPopupToolbar(); return; }
    const rec = b.rec, tb = $('#board-toolbar');
    const roster = rosterById(rec.rosterId);
    const tools = `${rec.rosterId === HUB_ID ? '<button class="tb-btn" data-act="bPublish">📢 학생 화면에 게시</button>' : ''}<button class="tb-btn" data-act="bReport">🔍 배치 점검</button>
      <button class="tb-btn" data-act="bPng">🖼 이미지</button>
      <button class="tb-btn" data-act="bXlsx">📊 엑셀</button>
      <button class="tb-btn" data-act="bPrint">🖨 인쇄</button>`;
    const dispBtn = `<button class="tb-btn ${ui.displayOpen ? 'on' : ''}" data-act="bDisplay">📺 ${ui.displayOpen ? '학생 화면에 보내기' : '학생 화면 띄우기'}</button>${ui.displayOpen ? '<button class="tb-btn" data-act="bDisplayClose" title="학생 화면 닫기">✕</button>' : ''}`;
    let right;
    if (b.revealing || b.displayRevealing) {
      right = `<span class="tb-hint">${b.displayRevealing ? '학생 화면에서 자리를 공개하고 있어요…' : ''}</span><button class="tb-btn primary" data-act="bSkip">건너뛰기 ⏭</button>`;
    } else if (b.mode === 'view') {
      right = `<span class="tb-badge">👀 보기 전용</span>${dispBtn}<button class="tb-btn yellow" data-act="bEdit">✏️ 자리 수정</button>${tools}`;
    } else {
      right = `<span class="tb-hint">${ui.swapSel ? '👉 바꿀 다른 자리를 누르세요' : '두 자리를 차례로 누르면 서로 바뀌어요'}</span>
        ${b.fromHistory ? '<button class="tb-btn primary" data-act="bEditDone">✅ 수정 완료</button>' : ''}
        ${dispBtn}${roster ? '<button class="tb-btn yellow" data-act="bShuffle">🔀 다시 섞기</button>' : ''}${tools}`;
    }
    tb.innerHTML = `<button class="tb-btn" data-act="bClose" ${b.revealing ? 'disabled' : ''}>← 나가기</button>
      <div class="tb-title">${esc(rec.title)} <small>${esc(rec.rosterName)} · ${esc(rec.layoutName)} · ${rec.students.length}명</small></div>
      <div class="tb-right">${right}</div>`;
  }

  function stopReveal() {
    const b = ui.board; if (!b) return;
    if (b.timer) { clearInterval(b.timer); b.timer = null; }
    b.revealing = false;
  }
  function runReveal(effect) {
    const b = ui.board;
    if (!b || !effect || effect === 'none') return;
    const cards = $$('#seat-grid .seat.filled');
    if (!cards.length) return;
    b.revealing = true;
    renderToolbar();
    const done = () => {
      clearInterval(b.timer); b.timer = null;
      setTimeout(() => {
        if (ui.board === b && b.revealing) {
          stopReveal(); renderBoard();
          if (IS_DISPLAY) api.sendDisplayEvent({ type: 'revealDone' });
        }
      }, 700);
    };
    if (effect === 'sequential') {
      cards.forEach((el) => el.classList.add('covered'));
      const order = Seating.shuffle(cards.slice());
      const delay = { slow: 650, normal: 330, fast: 140 }[S.settings.revealSpeed] || 330;
      let i = 0;
      b.timer = setInterval(() => {
        if (i >= order.length) { done(); return; }
        const el = order[i++];
        el.classList.remove('covered');
        el.classList.add('flip');
      }, delay);
    } else {
      const names = b.rec.students.map((s) => s.name);
      const pending = new Set(cards);
      cards.forEach((el) => { el.dataset.real = el.querySelector('.nm').textContent; el.classList.add('rolling'); });
      const t0 = Date.now();
      b.timer = setInterval(() => {
        for (const el of pending) el.querySelector('.nm').textContent = names[Math.floor(Math.random() * names.length)];
        if (Date.now() - t0 > 1400) {
          const settle = Seating.shuffle([...pending]).slice(0, Math.max(1, Math.ceil(pending.size * 0.15)));
          for (const el of settle) {
            el.querySelector('.nm').textContent = el.dataset.real;
            el.classList.remove('rolling');
            el.classList.add('pop');
            pending.delete(el);
          }
        }
        if (!pending.size) done();
      }, 70);
    }
  }

  function openReport() {
    const rec = ui.board.rec, c = rec.config;
    const r = Seating.evaluate({ ...arrangeOpts(rec, rosterById(rec.rosterId)), seats: rec.seats });
    const line = (ok, label, list, okText, badText, info) => `<div class="rep-line ${info ? 'info' : ok ? 'ok' : 'warn'}">
      <span class="rep-ic">${info ? '💛' : ok ? '✅' : '⚠️'}</span>
      <div><b>${label}</b><p>${ok && !info ? okText : badText}</p>
      ${list && list.length ? `<details><summary>이름 보기</summary><p>${list.map(esc).join(', ')}</p></details>` : ''}</div></div>`;
    const rows = [];
    if (r.forcedTotal) {
      rows.push(line(!r.forcedBroken.length, '💞 지정한 짝꿍', r.forcedBroken, `${r.forcedTotal}쌍 모두 짝으로 앉았어요.`, `${r.forcedBroken.length}쌍이 짝이 되지 못했어요. (고정 자리와 겹치는 경우 등)`));
    }
    if (c.genderMode === 'column') {
      rows.push(line(!r.colMismatch.length, '👫 줄마다 남/여', r.colMismatch,
        '지정한 열에 맞는 성별이 앉았어요.', `${r.colMismatch.length}명이 지정한 열과 다른 성별이에요. (남녀 인원 차이 때문일 수 있어요)`));
    }
    if (c.genderMode === 'opposite' || c.genderMode === 'same') {
      rows.push(line(!r.genderPairs.length, `짝꿍 성별 (${c.genderMode === 'opposite' ? '이성' : '동성'})`, r.genderPairs,
        '모든 짝이 규칙대로 앉았어요.', `${r.genderPairs.length}쌍이 규칙과 달라요. (남녀 인원 차이 때문일 수 있어요)`));
    }
    if (c.genderMode === 'opposite') {
      rows.push(line(!r.orderSeats, `앉는 순서 (${c.genderOrder === 'FM' ? '여남' : '남여'})`, null, '순서대로 앉았어요.', `${r.orderSeats}자리가 순서와 달라요.`));
    }
    if (c.avoidPrev) {
      rows.push(line(!r.prevRepeats.length, '직전 짝꿍 반복', r.prevRepeats,
        (rec.prevPairs || []).length ? '직전 짝꿍과 다시 짝이 된 학생이 없어요.' : '비교할 직전 배치 기록이 없었어요.', `${r.prevRepeats.length}쌍이 다시 짝이 되었어요.`));
    }
    if (c.useRelations) {
      rows.push(line(!r.apart.length, '⛔ 꼭 떨어뜨리기', r.apart, '모두 충분히 떨어져 앉았어요.', `${r.apart.length}쌍이 가까이 앉았어요.`));
      rows.push(line(!r.badPairs.length && !r.badNear.length, '👎 나쁨 관계', [...r.badPairs, ...r.badNear], '짝이나 바로 옆에 앉은 경우가 없어요.', `짝 ${r.badPairs.length}쌍, 이웃 ${r.badNear.length}쌍이 가까이 앉았어요.`));
      rows.push(line(true, '👍 좋음 관계', r.good, '', `${r.good.length}쌍이 가까이 앉았어요.`, true));
    }
    if (rec.students.some((s) => s.front)) {
      rows.push(line(!r.frontMissed.length, '앞자리 필요 학생', r.frontMissed, '모두 앞쪽 두 줄 안에 앉았어요.', `${r.frontMissed.length}명이 앞쪽 두 줄 밖에 앉았어요.`));
    }
    if (!rows.length) rows.push('<p class="muted">점검할 조건이 없어요. (짝꿍 지정 · 성별 규칙 · 직전 짝꿍 · 친구 관계 반영이 모두 꺼져 있어요)</p>');
    modal({
      title: '🔍 배치 점검 (선생님 전용)',
      body: `<p class="muted">학생 화면에는 보이지 않아요. 그래도 교실 화면이 공유 중이라면 [이름 보기]는 누르지 마세요.</p>${rows.join('')}`,
      buttons: [{ label: '닫기', cls: 'primary' }]
    });
  }

  // 🖼 이미지 저장 : 자리표를 캔버스에 그려서 PNG로 내려받기
  async function exportPng() {
    const rec = ui.board.rec, teacher = !!S.settings.teacherView;
    try { await document.fonts.load('40px Jua'); } catch (e) {}
    const geo = geometry(rec, teacher), { grid, R, C } = geo;
    const bus = rec.kind === 'bus';
    const DR = bus ? C : R, DC = bus ? R : C;
    const w8 = (t) => (/\.(\d+)fr/.test(t) ? +('0.' + /\.(\d+)fr/.exec(t)[1]) : 1);
    const colW = geo.colT.map(w8), rowW = geo.rowT.map(w8);
    const CELL = 150, ROW = bus ? 100 : 110, PAD = 40, TOP = 150;
    const xs = [PAD]; colW.forEach((w) => xs.push(xs[xs.length - 1] + w * CELL));
    const ys = [TOP]; rowW.forEach((w) => ys.push(ys[ys.length - 1] + w * ROW));
    const W = xs[xs.length - 1] + PAD, H = ys[ys.length - 1] + PAD + (teacher && !bus ? 110 : 0);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff8e7'; g.fillRect(0, 0, W, H);
    const board = (y) => { g.fillStyle = '#2f5d50'; g.fillRect(PAD, y, W - PAD * 2, 70); g.fillStyle = '#fff'; g.font = '36px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bus ? (teacher ? '버스 앞쪽 →' : '← 버스 앞쪽') : '칠    판', W / 2, y + 36); };
    g.fillStyle = '#4a3420'; g.font = '40px Jua, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(rec.title, PAD, 20);
    if (teacher && !bus) board(H - PAD - 80); else board(70);
    const byId = {}; rec.students.forEach((x) => { byId[x.id] = x; });
    const colorOn = !!S.settings.genderColor, sc = S.settings.seatColor || {};
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const v = grid[r][c]; if (v !== 'S' && v !== 'X') continue;
      const p = geo.map(r, c), x = xs[p.dc] + 6, y = ys[p.dr] + 6, w = xs[p.dc + 1] - xs[p.dc] - 12, h = ys[p.dr + 1] - ys[p.dr] - 12;
      if (v === 'X') { g.fillStyle = '#e9e2d4'; rr(x, y, w, h, 12); g.fill(); g.fillStyle = '#a99c86'; g.font = '34px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✕', x + w / 2, y + h / 2); continue; }
      const st = byId[rec.seats[r + '-' + c]];
      g.fillStyle = !st ? '#f1ece2' : colorOn && st.gender === '남' ? (sc.boy || '#9DCBFF') : colorOn && st.gender === '여' ? (sc.girl || '#FFB9D3') : (sc.base || '#FFE45C');
      rr(x, y, w, h, 12); g.fill(); g.strokeStyle = '#4a3420'; g.lineWidth = 3; g.stroke();
      if (st) {
        g.fillStyle = '#4a3420'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '22px Jua, sans-serif'; g.fillText(String(st.num), x + w / 2, y + h * 0.28);
        g.font = (st.name.length > 3 ? 30 : 36) + 'px Jua, sans-serif'; g.fillText(st.name, x + w / 2, y + h * 0.64);
      }
    }
    cv.toBlob(async (blob) => { await api.exportBytes(rec.title + '.png', new Uint8Array(await blob.arrayBuffer())); toast('이미지로 저장했어요. (다운로드 폴더)'); }, 'image/png');
  }

  async function exportXlsx() {
    const rec = ui.board.rec, teacher = !!S.settings.teacherView;
    const geo = geometry(rec, teacher), { grid, R, C } = geo;
    const DR = rec.kind === 'bus' ? C : R, DC = rec.kind === 'bus' ? R : C;
    const byId = {}; rec.students.forEach((s) => { byId[s.id] = s; });
    const body = Array.from({ length: DR }, () => Array(DC).fill(''));
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      if (grid[r][c] === 'X') { const p = geo.map(r, c); body[p.dr][p.dc] = '✕ 빈자리'; continue; }
      if (grid[r][c] !== 'S') continue;
      const st = byId[rec.seats[r + '-' + c]], p = geo.map(r, c);
      body[p.dr][p.dc] = st ? `${st.num}. ${st.name}` : '(빈자리)';
    }
    const front = rec.kind === 'bus' ? (teacher ? '[ 버스 앞쪽은 오른쪽 ]' : '[ 버스 앞쪽은 왼쪽 ]') : '[ 칠   판 ]';
    const aoa = teacher && rec.kind !== 'bus' ? [[rec.title], [], ...body, [], [front]] : [[rec.title], [front], [], ...body];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const frontRow = teacher && rec.kind !== 'bus' ? aoa.length - 1 : 1;
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: DC - 1 } }, { s: { r: frontRow, c: 0 }, e: { r: frontRow, c: DC - 1 } }];
    ws['!cols'] = Array.from({ length: DC }, (_, e) => ({ wch: body.some((row) => row[e]) ? 13 : 3 }));

    const an = Seating.analyze(grid, rec.kind, rec.groups);
    const where = {};
    for (const s of an.seats) {
      const sid = rec.seats[s.key];
      if (!sid) continue;
      if (rec.kind === 'lab' && rec.groups) where[sid] = `${(rec.groups[s.key] || 0) + 1}모둠`;
      else where[sid] = `앞에서 ${s.frontRank + 1}째 줄 · 왼쪽에서 ${an.seats.filter((x) => x.r === s.r && x.c <= s.c).length}번째`;
    }
    const list = rec.students.slice().sort((a, b) => a.num - b.num).map((s) => [s.num, s.name, s.gender, where[s.id] || '']);
    const ws2 = XLSX.utils.aoa_to_sheet([['번호', '이름', '성별', '자리'], ...list]);
    ws2['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 6 }, { wch: 26 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '자리표');
    XLSX.utils.book_append_sheet(wb, ws2, '학생별 자리');
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
    const p = await api.exportBytes(rec.title + '.xlsx', bytes);
    toast('엑셀로 저장했어요. (다운로드 폴더)');
  }

  // ---------- 버튼 동작 ----------
  const ACT = {
    nav(t) {
      ui.page = t.dataset.page;
      if (ui.page === 'history') loadHistory();
      if (ui.page === 'settings') loadBackups();
      $('#main').scrollTop = 0;
      render();
    },
    set(t) {
      const mode = curMode(), c = S.configs[mode], k = t.dataset.key, v = t.dataset.val;
      if (k === 'kind') {
        if (c.kind === v) return;
        c.kind = v;
        c.presetId = v === 'free' ? '' : Seating.PRESETS[v][0].id;
        c.rows = 0; c.groupsPerRow = 0; c.customGrid = null;
      } else if (k === 'presetId') {
        c.presetId = v;
        if (mode === 'classroom') { c.rows = 0; c.groupsPerRow = 0; c.customGrid = null; }
        if (mode === 'bus') c.busGrid = null;
        if (mode === 'lab') { c.lab = null; c.labGrid = null; }
      } else {
        c[k] = v;
        if (k === 'genderOrder') c.genderMode = 'opposite';
      }
      save(); render();
    },
    toggle(t) { const c = cfg(), k = t.dataset.key; c[k] = !c[k]; save(); render(); },
    count(t) {
      const c = cfg(), meta = Seating.layoutMeta(c, validStudents(activeRoster()).length), d = +t.dataset.delta;
      if (t.dataset.key === 'rows') c.rows = Math.max(1, Math.min(20, meta.rows + d));
      else c.groupsPerRow = Math.max(1, Math.min(8, meta.perRow + d));
      save(); render();
    },
    countAuto(t) { const c = cfg(); if (t.dataset.key === 'rows') c.rows = 0; else c.groupsPerRow = 0; save(); render(); },
    pickRoster(t) { S.activeRosterId = t.dataset.id; save(); render(); },
    clearCustom() {
      const mode = curMode(), c = S.configs[mode];
      if (mode === 'classroom') c.customGrid = null;
      if (mode === 'bus') c.busGrid = null;
      if (mode === 'lab') { c.lab = null; c.labGrid = null; }
      save(); render();
    },
    openChange(t) { openChange(curMode(), t.dataset.tab); },
    colgSet(t) {
      const c = cfg(), col = t.dataset.col, v = nextColG(c.colGender[col]);
      if (v) c.colGender[col] = v; else delete c.colGender[col];
      c.genderMode = 'column';
      save(); render();
    },
    colgClear() { cfg().colGender = {}; save(); render(); },
    start() { startArrange(); },
    relToggle() { S.settings.useRelations = !S.settings.useRelations; save(); render(); },
    relStrength(t) { S.settings.strength = t.dataset.val; save(); render(); },

    // 명단
    rosterSelect(t) { ui.rosterId = t.dataset.id; render(); },
    rosterAdd() {
      const r = newRoster(`${S.rosters.length + 1}번 명단`);
      S.rosters.push(r); ui.rosterId = r.id; save(); render();
    },
    rosterDup() {
      const src = curRoster(), map = {};
      const r = newRoster((src.name + ' 복사본').slice(0, 20));
      r.students = src.students.map((s) => { const id = uid('s'); map[s.id] = id; return { ...s, id }; });
      r.relations = src.relations.filter((x) => map[x.a] && map[x.b]).map((x) => ({ ...x, a: map[x.a], b: map[x.b] }));
      r.pairs = (src.pairs || []).filter((p) => map[p[0]] && map[p[1]]).map((p) => [map[p[0]], map[p[1]]]);
      S.rosters.push(r); ui.rosterId = r.id; save(); render();
      toast('명단을 복제했어요.');
    },
    rosterDel() {
      const r = curRoster();
      if (hubLocked(r)) return;
      confirmBox('명단 삭제', `<b>"${esc(r.name)}"</b> 명단(학생 ${r.students.length}명, 친구 관계·짝꿍 포함)을 삭제할까요?<br><span class="muted">배치 기록은 그대로 남아요.</span>`, '삭제', () => {
        S.rosters = S.rosters.filter((x) => x !== r);
        if (!S.rosters.length) S.rosters.push(newRoster('1번 명단'));
        if (!rosterById(S.activeRosterId)) S.activeRosterId = S.rosters[0].id;
        ui.rosterId = S.rosters[0].id;
        save(); render();
      });
    },
 stuGender(t) { if (hubLocked(curRoster())) return; const s = curStudent(t); s.gender = s.gender === t.dataset.g ? '' : t.dataset.g; save(); render(); },
    stuFront(t) { const s = curStudent(t); s.front = !s.front; save(); render(); },
    stuDel(t) {
      const r = curRoster(), s = curStudent(t);
      if (hubLocked(r)) return;
      r.students = r.students.filter((x) => x !== s);
      r.relations = r.relations.filter((x) => x.a !== s.id && x.b !== s.id);
      r.pairs = (r.pairs || []).filter((p) => !p.includes(s.id));
      save(); render();
    },
    stuAdd() {
      const r = curRoster();
      if (hubLocked(r)) return;
      const s = { id: uid('s'), num: Math.max(0, ...r.students.map((x) => +x.num || 0)) + 1, name: '', gender: '', front: false };
      r.students.push(s); save(); render();
      const inp = $(`tr[data-sid="${s.id}"] input[data-change="stuName"]`);
      if (inp) { inp.focus(); inp.scrollIntoView({ block: 'center' }); }
    },
    stuSort() { curRoster().students.sort((a, b) => a.num - b.num); save(); render(); },
    stuClear() {
      const r = curRoster();
      if (hubLocked(r)) return;
      confirmBox('학생 전체 삭제', `<b>"${esc(r.name)}"</b>의 학생 ${r.students.length}명과 친구 관계·짝꿍을 모두 지울까요?`, '전체 삭제', () => {
        r.students = []; r.relations = []; r.pairs = []; r.fixedBy = {}; save(); render();
      });
    },
    async importFile() {
      const f = await api.openExcel();
      if (f) handleImport(f.name, f.bytes);
    },
    async template() {
      const p = await api.saveAs('학생명단_양식.xlsx', RosterImport.templateBytes());
      if (p) toast('양식 파일을 저장했어요. (다운로드 폴더)');
    },

    // 친구 관계
    relRoster(t) { ui.relRosterId = t.dataset.id; ui.relA = null; render(); },
    relPickA(t) { ui.relA = t.dataset.id; render(); },
    relTool(t) { ui.relTool = t.dataset.tool; render(); },
    relApply(t) {
      const r = rosterById(ui.relRosterId), a = ui.relA, b = t.dataset.id;
      const idx = r.relations.findIndex((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      const cur = idx >= 0 ? r.relations[idx].type : null;
      if (idx >= 0) r.relations.splice(idx, 1);
      if (ui.relTool !== 'none' && cur !== ui.relTool) r.relations.push({ a, b, type: ui.relTool });
      save(); render();
    },
    relDel(t) { rosterById(ui.relRosterId).relations.splice(+t.dataset.i, 1); save(); render(); },
    relClear() {
      confirmBox('관계 모두 지우기', '이 명단의 친구 관계를 모두 지울까요?', '지우기', () => {
        rosterById(ui.relRosterId).relations = []; save(); render();
      });
    },

    // 기록
    async histView(t) {
      const rec = await api.getHistory(t.dataset.file);
      if (!rec) { toast('기록을 열 수 없어요.'); return; }
      rec.file = t.dataset.file;
      rec.mode = rec.mode || 'classroom';
      rec.config = { ...COMMON, useRelations: true, strength: 'normal', ...(rec.config || {}) };
      openBoard(rec, 'view', true);
    },
    histDel(t) {
      confirmBox('기록 삭제', '이 배치 기록을 삭제할까요? (휴지통으로 이동해요)', '삭제', async () => {
        await api.deleteHistory(t.dataset.file); loadHistory(); render();
      });
    },
    openFolder(t) { api.openFolder(t.dataset.key); },

    // 설정
    setting(t) {
      S.settings[t.dataset.key] = t.dataset.val;
      save(); render();
      if (ui.displayRec) pushDisplay(ui.displayRec);
    },
    settingToggle(t) {
      const k = t.dataset.key; S.settings[k] = !S.settings[k];
      save(); render();
      if (ui.displayRec) pushDisplay(ui.displayRec);
    },
    colorPreset(t) {
      S.settings.seatColor[t.dataset.key] = t.dataset.val;
      save(); render();
      if (ui.displayRec) pushDisplay(ui.displayRec);
    },
    colorReset() {
      S.settings.seatColor = { ...DEFAULT_SETTINGS.seatColor };
      save(); render();
      if (ui.displayRec) pushDisplay(ui.displayRec);
    },
    async backupNow() {
      clearTimeout(saveTimer); saveTimer = null;
      await api.saveStore(S);
      const name = await api.backupNow();
      toast(name ? '백업했어요.' : '백업할 데이터가 없어요.');
      loadBackups();
    },
    backupRestore(t) {
      confirmBox('백업으로 되돌리기', `<b>${esc(t.dataset.name)}</b> 시점으로 되돌릴까요?<br><span class="muted">지금 상태도 먼저 백업해 둬요.</span>`, '되돌리기', async () => {
        clearTimeout(saveTimer); saveTimer = null;
        await api.saveStore(S);
        const d = await api.restoreBackup(t.dataset.name);
        if (!d) { toast('백업 파일을 읽을 수 없어요.'); return; }
        S = migrate(d);
        await api.saveStore(S);
        loadBackups(); render();
        toast('백업 시점으로 되돌렸어요.');
      });
    },
    async shortcut() {
      const r = await api.createShortcut();
      toast(r.ok ? '바탕화면에 아이콘을 만들었어요.' : (r.msg || '아이콘을 만들지 못했어요.'));
    },

    // 자리 배치 창 (팝업)
    pStart() { popupStart(); },
    pReroll() { rerollOpen(); },
    pPairs() { openPairsModal(); },
    pFixMode() { P.fixMode = !P.fixMode; P.sel = null; P.editMode = false; P.colMode = false; P.blockMode = false; renderBoard(); },
    pFixClear() { P.fixed = {}; P.pickKeys = {}; ui.board.rec = readyRec(); renderBoard(); syncFixed(); pickPush(); },
    pBlockMode() {
      if (pickOpen()) { toast('자리 고르기를 마감한 뒤에 바꿀 수 있어요.'); return; }
      const on = !P.blockMode;
      if (on && P.rec) { P.rec = null; ui.board.rec = readyRec(); toast('빈자리를 정할 수 있게 배치를 지웠어요. 다 정한 뒤 [결과 보기]를 누르세요.'); }
      P.blockMode = on; P.sel = null;
      if (on) { P.fixMode = false; P.colMode = false; P.editMode = false; }
      renderBoard();
    },
    pPick() { pickStart(); },
    pPickClose() { pickStop(); },
    pPublish() { if (P.rec) publishRec(P.rec); },
    bPublish() { publishRec(ui.board.rec); },
    pEditMode() {
      if (pickOpen()) { toast('자리 고르기를 마감한 뒤에 바꿀 수 있어요.'); return; }
      const on = !P.editMode;
      if (on && P.rec) { P.rec = null; ui.board.rec = readyRec(); toast('좌석을 바꿀 수 있게 배치를 지웠어요. 다 고친 뒤 [결과 보기]를 누르세요.'); }
      P.editMode = on; P.sel = null;
      if (on) { P.fixMode = false; P.colMode = false; P.blockMode = false; }
      renderBoard();
    },
    pGrid(t) {
      const s = P.session;
      if (t.dataset.g === 'reset') { setGridRows((s.layout.baseGrid || s.layout.grid).slice()); return; }
      const g = Seating.normalizeGrid(s.layout.grid).map((r) => r.split(''));
      const C = g[0].length;
      switch (t.dataset.g) {
        case 'row+': if (g.length < 20) g.push(g[g.length - 1].slice()); break;
        case 'row-': if (g.length > 1) g.pop(); break;
        case 'col+': if (C < 20) g.forEach((r) => r.push('.')); break;
        case 'col-': if (C > 1) g.forEach((r) => r.pop()); break;
      }
      setGridRows(g.map((r) => r.join('')));
    },
    pColMode() {
      if (pickOpen()) { toast('자리 고르기를 마감한 뒤에 바꿀 수 있어요.'); return; }
      P.colMode = !P.colMode; P.sel = null;
      if (P.colMode) { P.editMode = false; P.fixMode = false; P.blockMode = false; }
      renderBoard();
    },
    pColSet(t) {
      const col = t.dataset.col, v = nextColG(P.colGender[col]);
      if (v) P.colGender[col] = v; else delete P.colGender[col];
      const first = P.session.config.genderMode !== 'column';
      P.session.config.genderMode = 'column';
      P.session.config.colGender = P.colGender;
      renderBoard();
      if (first) toast('짝꿍 성별이 [줄마다 남/여]로 바뀌었어요. [결과 보기]를 누르면 반영돼요.');
      api.sendDisplayEvent({ type: 'setColGender', mode: P.session.mode, colGender: { ...P.colGender } });
    },
    pColClear() {
      P.colGender = {};
      P.session.config.colGender = {};
      renderBoard();
      api.sendDisplayEvent({ type: 'setColGender', mode: P.session.mode, colGender: {} });
    },
    pToolbar() { document.body.classList.toggle('tb-hidden'); },

    // 자리표 화면
    bClose() { closeBoard(); },
    bSkip() {
      const b = ui.board;
      if (b.displayRevealing) {
        api.displayCommand({ type: 'skip' });
        b.displayRevealing = false;
        renderToolbar();
      } else { stopReveal(); renderBoard(); }
    },
    async bShuffle() {
      const rec = ui.board.rec, roster = rosterById(rec.rosterId);
      if (!roster) { toast('원래 명단이 삭제되어 다시 섞을 수 없어요.'); return; }
      const students = validStudents(roster);
      if (Seating.countSeats(rec.grid) < students.length) { toast('좌석이 학생 수보다 적어요. 자리 변경하기에서 좌석을 늘려 주세요.'); return; }
      rec.students = snapshot(students);
      rec.rosterName = roster.name;
      shuffleRecord(rec, roster);
      rec.updatedAt = new Date().toISOString();
      ui.swapSel = null;
      renderBoard();
      runReveal(rec.config.effect);
      pushDisplay(rec);
      rec.file = await api.saveHistory(rec);
    },
    bEdit() {
      ui.board.mode = 'edit';
      ui.swapSel = null;
      renderBoard();
      toast('자리 수정 모드예요. 바꿀 두 자리를 차례로 누르면 서로 바뀌고 바로 저장돼요.');
    },
    bEditDone() { ui.board.mode = 'view'; ui.swapSel = null; renderBoard(); toast('수정한 자리표를 저장했어요.'); },
    async bDisplay() { await showOnDisplay(ui.board.rec); },
    async bDisplayClose() { await api.displayClose(); ui.displayOpen = false; ui.displayRec = null; renderToolbar(); },
    bLock(t, e) {
      e.stopPropagation();
      const rec = ui.board.rec, roster = rosterById(rec.rosterId);
      if (!roster || ui.board.mode !== 'edit') return;
      const mode = rec.mode || 'classroom';
      const key = t.dataset.key, sid = rec.seats[key];
      const seats = { ...getFixed(roster, mode, rec.grid) };
      if (seats[key] === sid) delete seats[key];
      else {
        for (const k of Object.keys(seats)) if (seats[k] === sid) delete seats[k];
        seats[key] = sid;
      }
      setFixed(roster, mode, rec.grid, seats);
      renderBoard();
      toast(seats[key] ? '자리를 고정했어요. [다시 섞기]를 해도 이 자리는 그대로예요.' : '고정을 풀었어요.');
    },
    bReport() { openReport(); },
    bPng() { exportPng(); },
    bXlsx() { exportXlsx(); },
    bPrint() { window.print(); },
    bFs() { api.setFullscreen(!isFs); },
    bView() {
      S.settings.teacherView = !S.settings.teacherView;
      save(); renderBoard();
      if (!IS_DISPLAY) toast(S.settings.teacherView ? '교사 시점: 앞쪽(칠판)이 아래로 가도록 돌려서 보여요.' : '학생 시점: 앞쪽(칠판)이 위쪽에 보여요.');
    }
  };

  const CHG = {
 rosterName(t) { const r = curRoster(); if (hubLocked(r)) return; r.name = t.value.trim().slice(0, 20) || r.name; save(); render(); },
    stuNum(t) { if (hubLocked(curRoster())) return; const s = curStudent(t); const v = parseInt(t.value, 10); if (v > 0) s.num = v; else t.value = s.num; save(); },
    stuName(t) { if (hubLocked(curRoster())) return; const s = curStudent(t); s.name = t.value.trim().slice(0, 20); save(); },
    seatColor(t) {
      S.settings.seatColor[t.dataset.key] = t.value;
      save(); render();
      if (ui.displayRec) pushDisplay(ui.displayRec);
    }
  };

  function onClick(e) {
    const t = e.target.closest('[data-act]');
    if (!t) {
      const seat = e.target.closest('#seat-grid .seat');
      if (seat) seatClick(seat.dataset.key);
      return;
    }
    if (t.disabled) return;
    const fn = ACT[t.dataset.act];
    if (fn) fn(t, e);
  }

  function bindFileDrop() {
    const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    let depth = 0;
    document.addEventListener('dragenter', (e) => { if (hasFiles(e) && !ui.board) { depth++; $('#main').classList.add('file-over'); } });
    document.addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; $('#main').classList.remove('file-over'); } });
    document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener('drop', async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      $('#main').classList.remove('file-over');
      if (ui.board) return;
      const f = e.dataTransfer.files[0];
      if (!f) return;
      if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { toast('엑셀(xlsx, xls) 또는 CSV 파일만 불러올 수 있어요.'); return; }
      if (ui.page !== 'roster') { ui.page = 'roster'; render(); }
      handleImport(f.name, new Uint8Array(await f.arrayBuffer()));
    });
  }

  function bindFullscreenButtons() {
    $('#btn-fs').innerHTML = ICON.expand;
    $('#btn-view').innerHTML = ICON.eye;
    api.onFullscreenChanged((v) => { isFs = v; $('#btn-fs').innerHTML = v ? ICON.shrink : ICON.expand; });
  }

  // ---------- 시작 (선생님 창) ----------
  async function init() {
    window.SeatToast = toast;
    S = migrate(await api.getStore());
    syncHubRoster();
    // 뒤에서 시트와 맞춘 뒤 : 다른 컴퓨터에서 바꾼 게 더 최신이면 그것으로, 명단은 학급 허브와 다시 맞추기
    window.SeatOnServer = (store) => {
      if (store) S = migrate(store);
      syncHubRoster(); save();
      if (!ui.board && !$('.modal-back')) render();
    };
    PATHS = await api.getPaths();
    ui.rosterId = S.activeRosterId;
    ui.page = S.mode || 'classroom';
    document.addEventListener('click', onClick);
    document.addEventListener('change', (e) => {
      const t = e.target.closest('[data-change]');
      if (t && CHG[t.dataset.change]) CHG[t.dataset.change](t);
    });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'cfg-title') { cfg().title = e.target.value.slice(0, 20); save(); }
    });
    document.addEventListener('keydown', (e) => {
      if (ui.board && e.key === 'F11') { e.preventDefault(); api.setFullscreen(!isFs); }
    });
    bindFileDrop();
    bindFullscreenButtons();
    api.onDisplayEvent((ev) => {
      // 자리 배치 창에서 정한 고정 자리·짝꿍을 이 창의 데이터에 저장 (저장은 항상 이 창이 담당)
      if (ev.type === 'setFixed') {
        const r = rosterById(ev.rosterId);
        if (r && S.configs[ev.mode]) {
          setFixed(r, ev.mode, ev.grid, ev.seats);
          if (Object.keys(ev.seats).length) S.configs[ev.mode].fixedEnabled = true;
          save();
          if (!ui.board && !$('.modal-back')) render();
        }
      }
      if (ev.type === 'setLayout') {
        const c = S.configs[ev.mode], r = rosterById(ev.rosterId);
        if (c) {
          if (ev.mode === 'bus') c.busGrid = ev.grid;
          else if (ev.mode === 'lab') c.labGrid = ev.grid;
          else if (c.kind === 'free') c.freeGrid = ev.grid;
          else c.customGrid = ev.grid;
          if (r) setFixed(r, ev.mode, ev.grid, ev.fixed || {});
          save();
          if (!ui.board && !$('.modal-back')) render();
        }
      }
      if (ev.type === 'setColGender') {
        const c = S.configs[ev.mode];
        if (c) {
          c.colGender = ev.colGender;
          c.genderMode = 'column';
          save();
          if (!ui.board && !$('.modal-back')) render();
        }
      }
      if (ev.type === 'setPairs') {
        const r = rosterById(ev.rosterId);
        if (r) { r.pairs = ev.pairs; save(); if (!ui.board && !$('.modal-back')) render(); }
      }
      if (ev.type === 'historySaved' && ui.page === 'history' && !ui.board) loadHistory();
      if (ev.type === 'revealDone' && ui.board) { ui.board.displayRevealing = false; renderToolbar(); }
      if (ev.type === 'closed') {
        ui.displayOpen = false; ui.displayRec = null;
        if (ui.board) { ui.board.displayRevealing = false; renderToolbar(); }
      }
    });
    ui.displayOpen = await api.displayIsOpen();
    save();
    render();
  }

  // ---------- 시작 (자리 배치 창) ----------
  async function initDisplay() {
    S = { settings: { ...DEFAULT_SETTINGS }, rosters: [] };
    document.body.classList.add('display-mode');
    document.title = '자리바꾸기 - 자리 배치';
    $('#app').hidden = true;
    $('#board').hidden = false;
    $('#btn-tools').hidden = false;
    applyTheme();
    bindFullscreenButtons();
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'F11') { e.preventDefault(); api.setFullscreen(!isFs); }
      if (e.key === 'Escape' && isFs && !$('.modal-back')) api.setFullscreen(false);
    });
    const apply = (st) => {
      stopReveal();
      if (!st || (!st.session && !st.view)) {
        $('#board-toolbar').innerHTML = '';
        $('#big-start').hidden = true;
        $('#board-stage').innerHTML = '<div class="display-empty">🪑 자리 배치 창<br><small>선생님 창에서 [자리 배치 시작]을 누르면 여기에 좌석이 보여요.</small></div>';
        return;
      }
      const teacherView = !!S.settings.teacherView;
      S.settings = { ...DEFAULT_SETTINGS, ...st.settings, teacherView };
      applyTheme();
      P.sel = null; P.fixMode = false; P.editMode = false; P.colMode = false; P.rec = null;
      if (st.view) {
        P.view = true; P.session = null; S.rosters = [];
        ui.board = { rec: st.view, mode: 'popup-view', revealing: false, timer: null };
      } else {
        const s = st.session;
        P.view = false; P.session = s;
        P.fixed = { ...(s.fixed || {}) };
        P.pairs = (s.pairs || []).map((p) => p.slice());
        P.colGender = { ...(s.config.colGender || {}) };
        S.rosters = [{ id: s.rosterId, name: s.rosterName, students: s.students, relations: s.relations || [], pairs: P.pairs, fixedBy: {} }];
        ui.board = { rec: readyRec(), mode: 'popup', revealing: false, timer: null };
        P.pick = null; P.pickKeys = {}; pickPoll(false);
        if (s.rosterId === HUB_ID) api.pickGet().then((pk) => { if (pk && pk.open && pk.sig === gridSig(s.layout.grid)) { mergePicks(pk); pickPoll(true); } }).catch(() => {});
      }
      renderBoard();
    };
    window.SeatToast = toast;
    api.onDisplayState(apply);
    apply(await api.displayGetState());
  }

  if (IS_DISPLAY) initDisplay(); else init();
})();

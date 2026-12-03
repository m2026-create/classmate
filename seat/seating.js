// 자리 대형 만들기 + 자리 배정 알고리즘
// 좌석판(grid)은 문자열 배열: 'S' = 좌석, 'X' = 빈자리(책상은 있지만 아무도 배정하지 않음), '.' = 통로/빈칸.
// 0번째 줄이 앞쪽(칠판·운전석 쪽)입니다.
(function () {
  const PRESETS = {
    bundan: [
      { id: '2-2-2', groups: [2, 2, 2] },
      { id: '2-3-2', groups: [2, 3, 2] },
      { id: '2-2-2-2', groups: [2, 2, 2, 2] },
      { id: '1-1-1', groups: [1, 1, 1] },
      { id: '3-3', groups: [3, 3] },
      { id: '1-1-1-1-1', groups: [1, 1, 1, 1, 1] }
    ],
    moduem: [
      { id: '4인', w: 2, h: 2 },
      { id: '6인', w: 3, h: 2 },
      { id: '3인', w: 3, h: 1 },
      { id: '5인', w: 5, h: 1 }
    ]
  };

  // ---------- 버스 ----------
  const BUS_PRESETS = [
    { id: '45인승', rows: 10, line: 'SS.SS', back: 'SSSSS' },
    { id: '41인승', rows: 9, line: 'SS.SS', back: 'SSSSS' },
    { id: '28인승', rows: 8, line: 'SS.S', back: 'SSSS' },
    { id: '25인승', rows: 5, line: 'SS.SS', back: 'SSSSS' }
  ];
  function busGrid(id) {
    const p = BUS_PRESETS.find(x => x.id === id) || BUS_PRESETS[0];
    return [...Array(p.rows).fill(p.line), p.back];
  }

  // ---------- 교과실 (모둠 책상 배치) ----------
  function makeLab(perRow, nRows, w, h, count, gapX, gapY) {
    const tables = [];
    for (let r = 0; r < nRows; r++) for (let c = 0; c < perRow; c++) {
      if (tables.length < count) tables.push({ x: c * (w + gapX), y: r * (h + gapY), w, h });
    }
    return { cols: perRow * w + (perRow - 1) * gapX, rows: nRows * h + (nRows - 1) * gapY, tables };
  }
  const LAB_PRESETS = [
    { id: '4인 모둠 8개', args: [4, 2, 2, 2, 8, 2, 1] },
    { id: '6인 모둠 5개', args: [3, 2, 3, 2, 5, 2, 1] },
    { id: '6인 모둠 6개', args: [3, 2, 3, 2, 6, 2, 1] },
    { id: '2인 실험대 16개', args: [4, 4, 2, 1, 16, 1, 1] }
  ];
  function labPreset(id) {
    const p = LAB_PRESETS.find(x => x.id === id) || LAB_PRESETS[0];
    return makeLab(...p.args);
  }
  // 좌석판 + 모둠 책상 → 좌석별 모둠 번호 (좌석을 직접 편집했을 때도 모둠을 다시 계산)
  function labGroups(grid, tables) {
    const g = normalizeGrid(grid), out = {};
    for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] !== 'S') continue;
      const i = (tables || []).findIndex(t => c >= t.x && c < t.x + t.w && r >= t.y && r < t.y + t.h);
      if (i >= 0) out[r + '-' + c] = i;   // 책상 밖 좌석은 모둠 없음(혼자)
    }
    return out;
  }

  // 모둠 책상 → 좌석판 + 좌석별 모둠 번호
  function labGrid(lab) {
    const rows = Array.from({ length: lab.rows }, () => Array(lab.cols).fill('.'));
    const groups = {};
    lab.tables.forEach((t, i) => {
      for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) {
        if (y < lab.rows && x < lab.cols) { rows[y][x] = 'S'; groups[y + '-' + x] = i; }
      }
    });
    return { grid: rows.map(r => r.join('')), groups };
  }

  function findPreset(kind, id) {
    const list = PRESETS[kind] || [];
    return list.find(p => p.id === id) || list[0];
  }

  // 줄 수 / 한 줄 모둠 수 (0 = 학생 수에 맞춰 자동)
  function layoutMeta(cfg, n) {
    n = Math.max(1, n || 1);
    if (cfg.kind === 'bundan') {
      const p = findPreset('bundan', cfg.presetId);
      const per = p.groups.reduce((a, b) => a + b, 0);
      return { rows: cfg.rows || Math.max(1, Math.ceil(n / per)), perRow: 0 };
    }
    if (cfg.kind === 'moduem') {
      const p = findPreset('moduem', cfg.presetId);
      const total = Math.max(1, Math.ceil(n / (p.w * p.h)));
      const autoPer = p.w >= 5 ? 2 : p.w >= 3 ? 3 : 4;
      const perRow = cfg.groupsPerRow || Math.min(total, autoPer);
      return { rows: cfg.rows || Math.max(1, Math.ceil(total / perRow)), perRow };
    }
    return { rows: 0, perRow: 0 };
  }

  // 교실 대형 설정 + 학생 수 → 좌석판
  function buildGrid(cfg, n) {
    n = Math.max(1, n || 1);
    if (cfg.customGrid && cfg.customGrid.length) return cfg.customGrid.slice();
    if (cfg.kind === 'bundan') {
      const p = findPreset('bundan', cfg.presetId);
      const line = p.groups.map(g => 'S'.repeat(g)).join('.');
      return Array.from({ length: layoutMeta(cfg, n).rows }, () => line);
    }
    if (cfg.kind === 'moduem') {
      const p = findPreset('moduem', cfg.presetId);
      const { rows: groupRows, perRow } = layoutMeta(cfg, n);
      const cols = perRow * p.w + (perRow - 1);
      const out = [];
      for (let gr = 0; gr < groupRows; gr++) {
        for (let h = 0; h < p.h; h++) out.push(Array(perRow).fill('S'.repeat(p.w)).join('.'));
        if (gr < groupRows - 1) out.push('.'.repeat(cols));
      }
      return out;
    }
    if (cfg.freeGrid && cfg.freeGrid.length) return cfg.freeGrid.slice();
    const cols = 6, rows = Math.max(1, Math.ceil(n / cols));
    return Array.from({ length: rows }, () => 'S'.repeat(cols));
  }

  function normalizeGrid(grid) {
    const cols = Math.max(1, ...grid.map(r => r.length));
    return grid.map(r => r.padEnd(cols, '.'));
  }

  function countSeats(grid) {
    return grid.reduce((a, r) => a + (r.match(/S/g) || []).length, 0);
  }

  // 좌석 목록과 이웃 관계 계산 (groupMap이 있으면 모둠 책상 단위로 짝·모둠을 판단)
  function analyze(grid, kind, groupMap) {
    grid = normalizeGrid(grid);
    const R = grid.length, C = grid[0].length;
    const seats = [];
    const at = {};
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      if (grid[r][c] === 'S') { at[r + '-' + c] = seats.length; seats.push({ key: r + '-' + c, r, c }); }
    }
    const seatRows = [...new Set(seats.map(s => s.r))].sort((a, b) => a - b);
    const rank = {}; seatRows.forEach((r, i) => rank[r] = i);
    for (const s of seats) {
      s.frontRank = rank[s.r];
      let start = s.c; while (start - 1 >= 0 && grid[s.r][start - 1] === 'S') start--;
      let end = s.c; while (end + 1 < C && grid[s.r][end + 1] === 'S') end++;
      // (빈자리 X 는 짝이 없는 칸으로 봐요)
      s.runPos = s.c - start; s.runLen = end - start + 1;
    }
    let gid = 0;
    if (groupMap) {
      seats.forEach((s, i) => { s.group = groupMap[s.key] !== undefined ? groupMap[s.key] : 1000 + i; });
      gid = new Set(seats.map(s => s.group)).size;
    } else {
      const group = new Array(seats.length).fill(-1);
      for (let i = 0; i < seats.length; i++) {
        if (group[i] >= 0) continue;
        const stack = [i]; group[i] = gid;
        while (stack.length) {
          const k = stack.pop(), s = seats[k];
          for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const j = at[(s.r + dr) + '-' + (s.c + dc)];
            if (j !== undefined && group[j] < 0) { group[j] = gid; stack.push(j); }
          }
        }
        gid++;
      }
      seats.forEach((s, i) => s.group = group[i]);
    }

    const pairs = [], near = [], zone = [];
    const groupKind = kind === 'moduem' || kind === 'lab';
    for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) {
      const a = seats[i], b = seats[j];
      const dr = Math.abs(a.r - b.r), dc = Math.abs(a.c - b.c), cheb = Math.max(dr, dc);
      if (dr === 0 && dc === 1 && (!groupMap || a.group === b.group)) pairs.push([i, j]);
      else if (cheb === 1) near.push([i, j]);
      if (cheb <= 2 || (groupKind && a.group === b.group)) zone.push([i, j]);
    }
    return { grid, rows: R, cols: C, seats, at, pairs, near, zone, groupCount: gid };
  }

  function aisleColumns(grid) {
    grid = normalizeGrid(grid);
    const cols = [];
    for (let c = 0; c < grid[0].length; c++) if (grid.every(r => r[c] !== 'S' && r[c] !== 'X')) cols.push(c);
    return cols;
  }

  const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;

  function pairsOfRecord(record) {
    const set = new Set();
    if (!record || !record.grid || !record.seats) return set;
    const an = analyze(record.grid, record.kind, record.groups);
    for (const [i, j] of an.pairs) {
      const a = record.seats[an.seats[i].key], b = record.seats[an.seats[j].key];
      if (a && b) set.add(pairKey(a, b));
    }
    return set;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  const GENDER = { '남': 1, '여': 2 };

  /**
   * opts: { grid, kind, groups, students:[{id,name,gender,front}], fixed:{seatKey:studentId},
   *         forcedPairs:[[idA,idB]], genderMode, genderOrder, avoidPrev, prevPairs:Set,
   *         useRelations, relations:[{a,b,type}], strength }
   */
  function arrange(opts) {
    const an = analyze(opts.grid, opts.kind, opts.groups);
    const students = opts.students.slice();
    const idIndex = {}; students.forEach((s, i) => idIndex[s.id] = i);
    const N = students.length;

    const fixedSeat = new Array(an.seats.length).fill(-1);
    const fixedStudent = new Set();
    for (const [key, sid] of Object.entries(opts.fixed || {})) {
      const k = an.at[key];
      if (k === undefined || idIndex[sid] === undefined || fixedStudent.has(sid) || fixedSeat[k] >= 0) continue;
      fixedSeat[k] = idIndex[sid]; fixedStudent.add(sid);
    }

    const freeStudents = shuffle(students.map((s, i) => i).filter(i => !fixedStudent.has(students[i].id)));
    const freeSeatOrder = an.seats.map((s, k) => k).filter(k => fixedSeat[k] < 0);
    const usedFree = freeSeatOrder.slice(0, freeStudents.length);
    const unplaced = freeStudents.slice(usedFree.length).map(i => students[i].id);
    const placedFree = freeStudents.slice(0, usedFree.length);

    const occ = new Array(an.seats.length).fill(-1);
    an.seats.forEach((s, k) => { if (fixedSeat[k] >= 0) occ[k] = fixedSeat[k]; });
    usedFree.forEach((k, i) => occ[k] = placedFree[i]);
    const posOf = new Array(N).fill(-1);
    const syncPos = (k) => { if (occ[k] >= 0) posOf[occ[k]] = k; };
    occ.forEach((s, k) => syncPos(k));

    const g = students.map(s => GENDER[s.gender] || 0);
    const front = students.map(s => !!s.front);
    const rel = new Map();
    if (opts.useRelations) {
      for (const r of opts.relations || []) {
        const a = idIndex[r.a], b = idIndex[r.b];
        if (a === undefined || b === undefined) continue;
        rel.set(a * 10000 + b, r.type); rel.set(b * 10000 + a, r.type);
      }
    }
    const prev = new Set();
    if (opts.avoidPrev && opts.prevPairs) {
      for (const pk of opts.prevPairs) {
        const [x, y] = pk.split('|'); const a = idIndex[x], b = idIndex[y];
        if (a !== undefined && b !== undefined) { prev.add(a * 10000 + b); prev.add(b * 10000 + a); }
      }
    }
    // 선생님이 지정한 짝꿍
    const partner = new Array(N).fill(-1);
    for (const [x, y] of opts.forcedPairs || []) {
      const a = idIndex[x], b = idIndex[y];
      if (a === undefined || b === undefined || a === b || partner[a] >= 0 || partner[b] >= 0) continue;
      partner[a] = b; partner[b] = a;
    }

    const m = { weak: 0.5, normal: 1, strong: 2 }[opts.strength] || 1;
    const W = {
      gender: 600, order: 250, prev: 320, front: 400, force: 4500,
      badPair: 520 * m, badNear: 160 * m, goodPair: -110 * m, goodNear: -45 * m, apart: 2600 * Math.max(1, m)
    };

    // 좌석마다 기대하는 성별 (이성 짝 순서 / 남녀 열 지정)
    const colG = opts.colGender || {};
    const expect = an.seats.map(s => {
      if (opts.genderMode === 'column') return GENDER[colG[s.c]] || 0;
      if (opts.genderMode !== 'opposite' || s.runLen < 2) return 0;
      const first = opts.genderOrder === 'FM' ? 2 : 1, second = first === 1 ? 2 : 1;
      return s.runPos % 2 === 0 ? first : second;
    });
    const expectW = opts.genderMode === 'column' ? W.gender * 6 : W.order; // 줄마다 남/여 지정은 인원이 맞으면 반드시 지켜요

    const pairsOf = an.seats.map(() => []), nearOf = an.seats.map(() => []), zoneOf = an.seats.map(() => []);
    const pairSet = new Set();
    for (const [i, j] of an.pairs) { pairsOf[i].push(j); pairsOf[j].push(i); pairSet.add(i * 10000 + j); pairSet.add(j * 10000 + i); }
    for (const [i, j] of an.near) { nearOf[i].push(j); nearOf[j].push(i); }
    for (const [i, j] of an.zone) { zoneOf[i].push(j); zoneOf[j].push(i); }

    function pairTerm(s, t) {
      let c = 0;
      if (g[s] && g[t]) {
        if (opts.genderMode === 'opposite' && g[s] === g[t]) c += W.gender;
        if (opts.genderMode === 'same' && g[s] !== g[t]) c += W.gender;
      }
      const key = s * 10000 + t;
      if (prev.has(key)) c += W.prev;
      const r = rel.get(key);
      if (r === 'bad') c += W.badPair; else if (r === 'good') c += W.goodPair;
      return c;
    }
    function seatCost(k) {
      const s = occ[k]; if (s < 0) return 0;
      let c = 0;
      if (expect[k] && g[s] && g[s] !== expect[k] && partner[s] < 0) c += expectW;
      if (front[s] && an.seats[k].frontRank >= 2) c += W.front * (an.seats[k].frontRank - 1);
      if (partner[s] >= 0) {
        const l = posOf[partner[s]];
        if (l < 0 || !pairSet.has(k * 10000 + l)) c += W.force;
      }
      for (const l of pairsOf[k]) {
        const t = occ[l];
        if (t >= 0 && partner[s] !== t) c += pairTerm(s, t);
      }
      if (rel.size) {
        for (const l of nearOf[k]) {
          const t = occ[l]; if (t < 0) continue;
          const r = rel.get(s * 10000 + t);
          if (r === 'bad') c += W.badNear; else if (r === 'good') c += W.goodNear;
        }
        for (const l of zoneOf[k]) {
          const t = occ[l];
          if (t >= 0 && partner[s] !== t && rel.get(s * 10000 + t) === 'apart') c += W.apart;
        }
      }
      return c;
    }
    const totalCost = () => an.seats.reduce((a, s, k) => a + seatCost(k), 0);
    const affected = (a, b) => {
      const set = new Set([a, b]);
      for (const k of [a, b]) { const s = occ[k]; if (s >= 0 && partner[s] >= 0 && posOf[partner[s]] >= 0) set.add(posOf[partner[s]]); }
      return [...set];
    };
    const swap = (a, b) => { [occ[a], occ[b]] = [occ[b], occ[a]]; syncPos(a); syncPos(b); };

    const movable = usedFree.slice();
    if (movable.length >= 2) {
      let best = occ.slice(), bestCost = Infinity;
      const iters = 3000 + movable.length * 1000;
      for (let run = 0; run < 3; run++) {
        if (run > 0) {
          const pool = shuffle(movable.map(k => occ[k]));
          movable.forEach((k, i) => occ[k] = pool[i]);
          occ.forEach((s, k) => syncPos(k));
        }
        const T0 = 400, T1 = 0.5;
        for (let it = 0; it < iters; it++) {
          const T = T0 * Math.pow(T1 / T0, it / iters);
          const a = movable[Math.floor(Math.random() * movable.length)];
          const b = movable[Math.floor(Math.random() * movable.length)];
          if (a === b) continue;
          // 두 자리 + 두 학생의 지정 짝꿍 자리까지 비용 변화를 봄
          const touched = affected(a, b);
          const before = touched.reduce((x, k) => x + seatCost(k), 0);
          swap(a, b);
          const delta = touched.reduce((x, k) => x + seatCost(k), 0) - before;
          if (!(delta <= 0 || Math.random() < Math.exp(-delta / T))) swap(a, b);
        }
        const exact = totalCost();
        if (exact < bestCost) { bestCost = exact; best = occ.slice(); }
      }
      for (let k = 0; k < occ.length; k++) occ[k] = best[k];
    }

    const seats = {};
    an.seats.forEach((s, k) => { if (occ[k] >= 0) seats[s.key] = students[occ[k]].id; });
    return { seats, unplaced, report: evaluate({ ...opts, seats }) };
  }

  // 배치 결과 점검 (교사용)
  function evaluate(opts) {
    const an = analyze(opts.grid, opts.kind, opts.groups);
    const byId = {}; opts.students.forEach(s => byId[s.id] = s);
    const who = (k) => byId[opts.seats[an.seats[k].key]];
    const relMap = new Map();
    for (const r of opts.relations || []) relMap.set(pairKey(r.a, r.b), r.type);
    const forced = new Set((opts.forcedPairs || []).filter(([a, b]) => byId[a] && byId[b]).map(([a, b]) => pairKey(a, b)));
    const colG = opts.colGender || {};
    const rep = { genderPairs: [], orderSeats: 0, colMismatch: [], prevRepeats: [], badPairs: [], badNear: [], apart: [], good: [], frontMissed: [], forcedTotal: forced.size, forcedBroken: [] };
    const nm = (a, b) => `${a.name} · ${b.name}`;
    const pairedKeys = new Set();

    for (const [i, j] of an.pairs) {
      const a = who(i), b = who(j); if (!a || !b) continue;
      const pk = pairKey(a.id, b.id);
      pairedKeys.add(pk);
      if (forced.has(pk)) continue;
      if (a.gender && b.gender) {
        if (opts.genderMode === 'opposite' && a.gender === b.gender) rep.genderPairs.push(nm(a, b));
        if (opts.genderMode === 'same' && a.gender !== b.gender) rep.genderPairs.push(nm(a, b));
      }
      if (opts.avoidPrev && opts.prevPairs && opts.prevPairs.has(pk)) rep.prevRepeats.push(nm(a, b));
    }
    for (const pk of forced) {
      if (!pairedKeys.has(pk)) { const [a, b] = pk.split('|'); rep.forcedBroken.push(nm(byId[a], byId[b])); }
    }
    if (opts.useRelations) {
      const pairSet = new Set(an.pairs.map(([i, j]) => i + ',' + j));
      const nearSet = new Set(an.near.map(([i, j]) => i + ',' + j));
      for (const [i, j] of an.zone) {
        const a = who(i), b = who(j); if (!a || !b) continue;
        const t = relMap.get(pairKey(a.id, b.id)); if (!t) continue;
        const isPair = pairSet.has(i + ',' + j), isNear = nearSet.has(i + ',' + j);
        if (t === 'apart') rep.apart.push(nm(a, b));
        else if (t === 'bad' && isPair) rep.badPairs.push(nm(a, b));
        else if (t === 'bad' && isNear) rep.badNear.push(nm(a, b));
        else if (t === 'good' && (isPair || isNear)) rep.good.push(nm(a, b));
      }
    }
    an.seats.forEach((s, k) => {
      const st = who(k); if (!st) return;
      if (st.front && s.frontRank >= 2) rep.frontMissed.push(st.name);
      if (opts.genderMode === 'column' && colG[s.c] && st.gender && st.gender !== colG[s.c]) rep.colMismatch.push(st.name);
      if (opts.genderMode === 'opposite' && s.runLen >= 2 && st.gender) {
        const first = opts.genderOrder === 'FM' ? '여' : '남', second = first === '남' ? '여' : '남';
        if (st.gender !== (s.runPos % 2 === 0 ? first : second)) rep.orderSeats++;
      }
    });
    return rep;
  }

  window.Seating = {
    PRESETS, BUS_PRESETS, LAB_PRESETS, findPreset, layoutMeta, buildGrid, busGrid, labPreset, labGrid, labGroups,
    normalizeGrid, countSeats, analyze, aisleColumns, arrange, evaluate, pairsOfRecord, pairKey, shuffle
  };
})();

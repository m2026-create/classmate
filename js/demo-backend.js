/* 체험 모드 전용 (config.js 의 API_URL 이 비어 있을 때만 불러와요)
   실제 서버(Code.gs)와 같은 코드를 이 브라우저 안에서 돌리고, 자료는 이 기기(localStorage)에만 저장해요.
   ※ 자동으로 만든 파일이에요. 고치려면 backend/Code.gs 를 고친 뒤 build.py 를 다시 실행하세요. */
// Fake Google Apps Script environment (runs Code.gs inside the page).
// Sheets data persists in localStorage so several pages share it (= several devices).
(function () {
  const KEY = "__fakeSheets";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
  const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
  window.__gasCalls = [];
  window.__gasFailNext = 0;

  function sheetObj(name) {
    const get = () => load()[name];
    const mutate = (fn) => { const d = load(); fn(d[name]); save(d); };
    function range(r, c, nr, nc) {
      return {
        setNumberFormat(f) {
          if (f !== "@") return this;
          // 열마다 '몇 번째 줄까지 일반 텍스트인지' 기록 (이어지는 범위만)
          mutate((sh) => { for (let j = 0; j < nc; j++) { const k = c + j, cur = sh.fmt[k] || 0; if (r <= cur + 1) sh.fmt[k] = Math.max(cur, r + nr - 1); } });
          return this;
        },
        setFontWeight() { return this; },
        setValues(vals) {
          if (vals.length !== nr || vals.some((row) => row.length !== nc)) throw new Error("The number of rows or columns in the data does not match the range");
          mutate((sh) => {
            for (let i = 0; i < nr; i++) {
              sh.rows[r + i - 1] = sh.rows[r + i - 1] || [];
              for (let j = 0; j < nc; j++) {
                let v = vals[i][j];
                const text = (r + i) <= (sh.fmt[c + j] || 0);
                if (typeof v === "string") {
                  if (v.startsWith("'")) v = v.slice(1);          // apostrophe → literal text
                  else if (v.startsWith("=")) v = "#FORMULA!";    // would become a formula (bad)
                  else if (!text && /^\d+(\.\d+)?(e\+?\d+)?$/i.test(v)) v = Number(v); // Sheets auto-converts (2E45 → 2e45)
                  else if (!text && /^(true|false)$/i.test(v)) v = v.toLowerCase() === "true";
                }
                sh.rows[r + i - 1][c + j - 1] = v;
              }
            }
          });
          return this;
        },
        getValues() {
          const sh = get(), out = [];
          for (let i = 0; i < nr; i++) {
            const row = [];
            for (let j = 0; j < nc; j++) {
              const v = (sh.rows[r + i - 1] || [])[c + j - 1];
              row.push(v === undefined || v === null ? "" : v);
            }
            out.push(row);
          }
          return out;
        },
        clearContent() {
          mutate((sh) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (sh.rows[r + i - 1]) sh.rows[r + i - 1][c + j - 1] = ""; });
          return this;
        },
      };
    }
    return {
      getName: () => name,
      getMaxRows() { return get().maxRows || 1000; },
      insertRowsAfter(after, n) { mutate((sh) => { sh.maxRows = (sh.maxRows || 1000) + n; }); return this; },
      getLastRow() {
        const rows = get().rows;
        for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].some((v) => v !== "" && v !== null && v !== undefined)) return i + 1;
        return 0;
      },
      getRange(r, c, nr, nc) {
        if (!(r >= 1 && c >= 1 && nr >= 1 && nc >= 1)) throw new Error("Invalid range " + [r, c, nr, nc]);
        return range(r, c, nr || 1, nc || 1);
      },
      setFrozenRows() {},
    };
  }

  window.SpreadsheetApp = {
    getActiveSpreadsheet() {
      return {
        getSheetByName(name) { return load()[name] ? sheetObj(name) : null; },
        insertSheet(name) { const d = load(); d[name] = { rows: [], fmt: {} }; save(d); return sheetObj(name); },
        deleteSheet(sh) { const d = load(); delete d[sh.getName()]; save(d); },
        getName() { return "학급 관리"; },
        copy(name) { window.__gasCopies = (window.__gasCopies || 0) + 1; return { getUrl: () => "https://docs.google.com/spreadsheets/d/demo-copy" }; },
      };
    },
  };
  window.LockService = { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) };
  window.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => localStorage.getItem("__prop_" + k),
      setProperty: (k, v) => localStorage.setItem("__prop_" + k, String(v)),
      deleteProperty: (k) => localStorage.removeItem("__prop_" + k),
    }),
  };
  const MEMC = new Map(); // 체험 모드 캐시는 메모리에만
  window.CacheService = {
    getScriptCache: () => ({
      get: (k) => (MEMC.has(k) ? MEMC.get(k) : null),
      put: (k, v) => { MEMC.set(k, String(v)); },
      getAll: (ks) => { const o = {}; ks.forEach((k) => { if (MEMC.has(k)) o[k] = MEMC.get(k); }); return o; },
      putAll: (o) => { for (const k in o) MEMC.set(k, String(o[k])); },
      remove: (k) => MEMC.delete(k),
      removeAll: (ks) => ks.forEach((k) => MEMC.delete(k)),
    }),
  };

  function runner(succ, fail) {
    return new Proxy({}, {
      get(_, prop) {
        if (prop === "withSuccessHandler") return (f) => runner(f, fail);
        if (prop === "withFailureHandler") return (f) => runner(succ, f);
        return (...args) => {
          const a = JSON.parse(JSON.stringify(args));
          setTimeout(() => {
            if (window.__gasFailNext > 0) {
              window.__gasFailNext--;
              window.__gasCalls.push("FAIL " + prop);
              fail && fail(new Error("Too many simultaneous invocations: Spreadsheets"));
              return;
            }
            let out;
            try {
              if (typeof window[prop] !== "function" || !(prop === "api" || /^api_/.test(prop))) throw new Error("Script function not found: " + prop);
              out = window[prop].apply(null, a);
              window.__gasCalls.push(prop);
            } catch (e) {
              fail && fail(e);
              return;
            }
            succ && succ(out === undefined ? undefined : JSON.parse(JSON.stringify(out)));
          }, 60);
        };
      },
    });
  }
  window.google = { script: { run: runner(null, null) } };
})();

;(function () {
  var ContentService = { MimeType: { JSON: 'json' }, createTextOutput: function (s) { return { setMimeType: function () { return this; }, getContent: function () { return s; } }; } };
/* =====================================================================
   🏫 우리반 학급 허브 — 데이터 서버 (구글 앱스 스크립트, Code.gs)
   ---------------------------------------------------------------------
   · 학생 정보와 기록은 이 스크립트가 붙어 있는 '구글 시트'에만 저장돼요.
   · 화면(깃허브·베셀)은 이 서버에 요청만 보내요. 비밀번호·포인트는 모두 여기서 확인해요.

   📌 설치 순서
     1) 새 구글 시트 → 확장 프로그램 → Apps Script
     2) Code.gs 내용을 모두 지우고 이 파일을 붙여 넣고 저장
     3) 함수 목록에서 setup 선택 → 실행 → 권한 승인 (처음 한 번)
     4) 배포 → 새 배포 → 유형: 웹 앱
          다음 사용자로 실행: 나 / 액세스 권한: 모든 사용자 → 배포
     5) 나온 '웹 앱 URL'(…/exec)을 화면 파일의 config.js 에 붙여 넣기
     ※ 이 파일을 고친 뒤에는 배포 → 배포 관리 → ✏️ → 버전: 새 버전 → 배포
   ===================================================================== */

/* ---------- 표(시트) 구조 : [열 이름, 형식(s 글자 / n 숫자 / b 참거짓)] ---------- */
var T = {
  students:  [["id","s"],["num","n"],["name","s"],["pwHash","s"],["active","b"],["createdAt","n"],["lastLogin","n"],["avatar","s"],["gender","s"]],
  settings:  [["key","s"],["value","s"]],
  ledger:    [["id","s"],["sid","s"],["amount","n"],["kind","s"],["reason","s"],["ref","s"],["undone","b"],["at","n"]],
  events:    [["id","s"],["title","s"],["desc","s"],["reward","s"],["goal","n"],["perMax","n"],["startAt","n"],["endAt","n"],["status","s"],["createdAt","n"],["closedAt","n"],["postedAt","n"],["postUntil","n"]],
  contribs:  [["id","s"],["eventId","s"],["sid","s"],["amount","n"],["refunded","b"],["at","n"]],
  music:     [["id","s"],["sid","s"],["name","s"],["title","s"],["url","s"],["videoId","s"],["story","s"],["status","s"],["played","b"],["playedAt","n"],["paid","n"],["createdAt","n"],["note","s"],["minutes","n"]],
  // 1인 1역할 : tool = check(명단 체크) · tasks(할 일 체크) · device(기기 대여)
  roles:     [["id","s"],["name","s"],["icon","s"],["tool","s"],["label","s"],["items","s"],["devices","n"],["slots","n"],["male","n"],["female","n"],["desc","s"],["active","b"],["order","n"],["basePt","n"],["dailyPt","n"],["rule","s"],["roster","s"],["signWhen","s"],["fixed","s"],["missionName","s"],["missionPt","n"],["missionMax","n"]],
  assigns:   [["roleId","s"],["sid","s"],["at","n"]],
  roleLogs:  [["id","s"],["roleId","s"],["sid","s"],["date","s"],["kind","s"],["data","s"],["at","n"],["termId","s"]],
  devices:   [["roleId","s"],["no","n"],["holder","s"],["at","n"]],
  // 역할 기간 : status = apply(지원 받는 중) · active(배정 끝, 하는 중) · done(끝, 포인트 지급)
  terms:     [["id","s"],["title","s"],["status","s"],["startDate","s"],["endDate","s"],["createdAt","n"],["assignedAt","n"],["closedAt","n"],["result","s"]],
  apps:      [["termId","s"],["sid","s"],["c1","s"],["c2","s"],["c3","s"],["at","n"]],
  evals:     [["termId","s"],["sid","s"],["roleId","s"],["scores","s"],["at","n"]],
  notes:     [["id","s"],["sid","s"],["text","s"],["kind","s"],["read","b"],["at","n"]],
  marks:     [["sid","s"],["roleId","s"],["score","n"],["veryBad","b"],["at","n"]],
  // 자리 바꾸기 : 큰 자료(JSON)를 잘라서 저장 — blobs(선생님 자료·백업) / seatLive(학생이 보는 게시·자리 고르기)
  blobs:     [["key","s"],["i","n"],["v","s"]],
  seatLive:  [["key","s"],["i","n"],["v","s"]],
  seatBk:    [["key","s"],["i","n"],["v","s"]],
  seatHist:  [["id","s"],["mode","s"],["title","s"],["rosterId","s"],["rosterName","s"],["layoutName","s"],["count","n"],["createdAt","s"],["updatedAt","s"],["body","s"]],
  seatTickets: [["sid","s"],["n","n"],["at","n"]],
  // 🛒 포인트 장터 : 품목(stock -1 = 수량 제한 없음) · 산 기록(status own 받을 것 / given 받음 / refunded 환불) · 품목 그림(잘라서 저장)
  shopItems: [["id","s"],["name","s"],["desc","s"],["price","n"],["stock","n"],["active","b"],["order","n"],["imgV","n"],["createdAt","n"],["kind","s"]],
  shopBuys:  [["id","s"],["sid","s"],["itemId","s"],["name","s"],["qty","n"],["price","n"],["total","n"],["status","s"],["at","n"],["givenAt","n"],["used","n"]],
  // 🎟 자리 다시 뽑기권을 쓴 기록 (누가 · 몇 장 남았는지 · 어느 자리표에서)
  rerollLog: [["id","s"],["sid","s"],["buyId","s"],["left","n"],["title","s"],["at","n"]],
  // 🙋 학생 포인트 신청 : kind = present(발표 횟수) | etc(다른 사유) · status = pending / ok / no / undone
  ptReqs: [["id","s"],["sid","s"],["kind","s"],["count","n"],["reason","s"],["amount","n"],["status","s"],["at","n"],["doneAt","n"],["ledgerId","s"]],
  shopImg:   [["key","s"],["i","n"],["v","s"]]
};
var LOG_TABLES = ["ledger", "contribs", "music", "roleLogs", "notes", "shopBuys", "rerollLog", "ptReqs"];
var CHUNK = 40000; // 시트 한 칸에 5만 자까지 들어가요
var ROLE_MINUTES = 30; // 역할 관리 화면에 비밀번호로 들어간 뒤 유지되는 시간(분)
var DATA_WARN = 20000, DATA_DANGER = 50000; // 기록 줄 수 기준
var DEFAULT_PW = "0000";

/* ---------- 화면에서 오는 요청 ---------- */
function doPost(e) {
  var req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (x) {}
  return ContentService.createTextOutput(JSON.stringify(api(req))).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, app: "class-hub", time: Date.now() })).setMimeType(ContentService.MimeType.JSON);
}

/* =====================================================================
   표 읽기·쓰기
   ===================================================================== */
/* ---------------------------------------------------------------------
   ⚡ 빠르게 읽기 : 시트를 매번 다 읽지 않고, 구글 캐시(CacheService)에 표 사본을 둬요.
   · 진짜 자료는 언제나 시트에 있어요 (쓰기는 바로 시트에 저장).
   · 캐시는 6시간 지나거나 지워지면 시트에서 다시 읽어요. (시트를 손으로 고쳤다면 설정 → '시트에서 다시 읽기')
   · TV2 : { s: 스키마, k: 캐시 열쇠, n: 다음 번호, v: 전체 버전, t: { 표이름: [버전, 조각 수, 줄 수] } }
   --------------------------------------------------------------------- */
var SCHEMA_V = "hub-2026-12-14a";
var BUILD = "2026-12-14a"; // 화면 파일과 짝이 맞는지 확인용 (고칠 때마다 바뀜)
var _cache = {}, _tv = null, _dirty = {}, _miss = {}, _sh = {}, _inLock = false, _pend = {}, _next = {};
function cache_() { return CacheService.getScriptCache(); }
function tvLoad_(fresh) {
  if (_tv && !fresh) return _tv;
  var tv = null;
  try { var raw = cache_().get("TV2"); tv = raw ? JSON.parse(raw) : null; } catch (e) { tv = null; }
  if (!tv || tv.s !== SCHEMA_V) {
    var p = props_();
    if (p.getProperty("schema") !== SCHEMA_V) { schemaSync_(); p.setProperty("schema", SCHEMA_V); }
    tv = { s: SCHEMA_V, k: rand_(6), n: 1, v: Number(p.getProperty("version") || "0"), t: {} };
    try { cache_().put("TV2", JSON.stringify(tv), 21600); } catch (e) {}
  }
  _tv = tv;
  return tv;
}
function saveTv_() { try { cache_().put("TV2", JSON.stringify(_tv), 21600); } catch (e) {} }
function ck_(name, ver, i) { return "C:" + _tv.k + ":" + name + ":" + ver + ":" + i; }
// 처음 한 번(또는 버전이 바뀌었을 때)만 : 시트 탭 · 머리글 맞추기
function schemaSync_() {
  Object.keys(T).forEach(function (name) {
    var cols = T[name], sh = sh_(name);
    var head = sh.getRange(1, 1, 1, cols.length).getValues()[0];
    if (String(head[cols.length - 1] || "") !== cols[cols.length - 1][0]) sh.getRange(1, 1, 1, cols.length).setValues([cols.map(function (c) { return c[0]; })]);
  });
}
function sh_(name) {
  if (_sh[name]) return _sh[name];
  var cols = T[name], ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat("@"); // 일반 텍스트
    sh.getRange(1, 1, 1, cols.length).setValues([cols.map(function (c) { return c[0]; })]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  _sh[name] = sh;
  return sh;
}
function parse_(type, v) {
  if (type === "n") return v === "" || v === null || v === undefined ? null : Number(v);
  if (type === "b") return v === true || String(v).toLowerCase() === "true";
  return v === null || v === undefined ? "" : String(v);
}
function cell_(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  var s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s; // 수식이 되지 않게
}
function readSheet_(name) {
  var cols = T[name], sh = sh_(name), n = sh.getLastRow() - 1, out = [];
  if (n > 0) {
    var vals = sh.getRange(2, 1, n, cols.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (vals[i][0] === "" || vals[i][0] === null) continue;
      var o = { _row: i + 2 };
      for (var j = 0; j < cols.length; j++) o[cols[j][0]] = parse_(cols[j][1], vals[i][j]);
      out.push(o);
    }
  }
  return out;
}
function fromCache_(name) {
  var e = _tv.t[name];
  if (!e) return null;
  var keys = [];
  for (var i = 0; i < e[1]; i++) keys.push(ck_(name, e[0], i));
  var got;
  try { got = keys.length ? cache_().getAll(keys) : {}; } catch (x) { return null; }
  var str = "";
  for (var j = 0; j < keys.length; j++) { if (got[keys[j]] == null) return null; str += got[keys[j]]; }
  var cols = T[name], out = [];
  try {
    (str ? JSON.parse(str) : []).forEach(function (r) {
      var o = { _row: r[0] };
      for (var c = 0; c < cols.length; c++) o[cols[c][0]] = r[c + 1];
      out.push(o);
    });
  } catch (x) { return null; }
  return out;
}
function putTable_(name, list) {
  var cols = T[name];
  // 시트에 저장된 모양 그대로 (빈칸·숫자·참거짓을 시트에서 읽을 때와 똑같이)
  var norm = function (type, v) { var t = cell_(v); if (t.charAt(0) === "'") t = t.slice(1); return parse_(type, t); };
  var str = JSON.stringify(list.map(function (o) { return [o._row].concat(cols.map(function (c) { return norm(c[1], o[c[0]]); })); }));
  var ver = _tv.n++, parts = {}, n = 0;
  for (var i = 0; i * 90000 < str.length; i++) { parts[ck_(name, ver, i)] = str.slice(i * 90000, (i + 1) * 90000); n++; }
  try { if (n) cache_().putAll(parts, 21600); _tv.t[name] = [ver, n, list.length]; }
  catch (x) { delete _tv.t[name]; }
}
function rows_(name) {
  if (_cache[name]) return _cache[name];
  tvLoad_();
  var out = fromCache_(name);
  if (!out) { out = readSheet_(name); _miss[name] = _tv.t[name] ? _tv.t[name][0] : -1; }
  _cache[name] = out;
  return out;
}
function markDirty_(name) {
  _dirty[name] = 1;
  if (!_inLock) { tvLoad_(true); delete _tv.t[name]; saveTv_(); } // (자물쇠 밖에서 썼다면 캐시를 비워 다음에 시트에서 읽게)
}
// 읽기만 한 요청 : 시트에서 읽은 표를 캐시에 넣어 둬요 (잠깐 자물쇠를 잡을 수 있을 때만)
function populate_() {
  var names = Object.keys(_miss);
  if (!names.length || _inLock) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(150)) return;
  try {
    tvLoad_(true);
    names.forEach(function (n) { var e = _tv.t[n]; if ((!e || e[0] === _miss[n]) && _cache[n]) putTable_(n, _cache[n]); });
    saveTv_();
  } catch (x) {} finally { lock.releaseLock(); }
}
// 쓰기 요청 끝 : 바뀐 표를 캐시에 넣고 버전 올리기 (자물쇠 안)
function commit_() {
  flush_();
  Object.keys(_dirty).forEach(function (n) { putTable_(n, _cache[n] || readSheet_(n)); });
  Object.keys(_miss).forEach(function (n) { if (_dirty[n] || !_cache[n]) return; var e = _tv.t[n]; if (!e || e[0] === _miss[n]) putTable_(n, _cache[n]); });
  if (Object.keys(_dirty).length) { _tv.v++; props_().setProperty("version", String(_tv.v)); }
  saveTv_();
}
function tver_(name) { tvLoad_(); var e = _tv.t[name]; return e ? e[0] : 0; } // (표를 읽지 않고 버전만)
function count_(name) { tvLoad_(); var e = _tv.t[name]; if (_cache[name]) return _cache[name].length; if (e) return e[2]; return Math.max(0, sh_(name).getLastRow() - 1); }
// 시트를 손으로 고쳤을 때 : 캐시 비우기
function cacheReset_() { tvLoad_(true); _tv.k = rand_(6); _tv.t = {}; saveTv_(); _cache = {}; }

function toRow_(name, o) { return T[name].map(function (c) { return cell_(o[c[0]]); }); }
function insert_(name, objs) {
  if (!objs.length) return;
  var list = rows_(name);
  if (_next[name] == null) _next[name] = sh_(name).getLastRow() + 1; // (표마다 한 번만 확인)
  objs.forEach(function (o) { o._row = _next[name]++; list.push(o); pend_(name, o); });
  if (!_inLock) flush_(); // (자물쇠 밖에서 쓰는 드문 경우는 바로 씀)
  markDirty_(name);
}
// ⚡ 시트에 쓰기는 요청이 끝날 때 한꺼번에 (여러 줄을 바꿔도 시트에는 몇 번만 씀)
function save_(name, o) { pend_(name, o); if (!_inLock) flush_(); markDirty_(name); }
function pend_(name, o) { (_pend[name] = _pend[name] || {})[o._row] = o; }
function flush_() {
  Object.keys(_pend).forEach(function (name) {
    var rows = _pend[name], keys = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }), sh = sh_(name), w = T[name].length;
    // ⚡ 시트 줄은 '일반 텍스트'로 미리 넉넉히 만들어 둬요 → 쓸 때마다 서식을 바꾸지 않아서 빨라요
    var max = sh.getMaxRows(), need = keys[keys.length - 1];
    if (need > max) { var add = need - max + 1000; sh.insertRowsAfter(max, add); sh.getRange(max + 1, 1, add, w).setNumberFormat("@"); }
    for (var i = 0; i < keys.length;) {
      var j = i; while (j + 1 < keys.length && keys[j + 1] === keys[j] + 1) j++;
      sh.getRange(keys[i], 1, j - i + 1, w).setValues(keys.slice(i, j + 1).map(function (r) { return toRow_(name, rows[r]); }));
      i = j + 1;
    }
  });
  _pend = {}; _next = {};
}
function rewrite_(name, list) {
  delete _pend[name];
  var sh = sh_(name), cols = T[name], last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, cols.length).clearContent();
  if (list.length) {
    var rng = sh.getRange(2, 1, list.length, cols.length);
    rng.setNumberFormat("@");
    rng.setValues(list.map(function (o) { return toRow_(name, o); }));
  }
  list.forEach(function (o, i) { o._row = i + 2; });
  _next[name] = list.length + 2;
  _cache[name] = list;
  markDirty_(name);
}
function clean_(o) { var c = {}; for (var k in o) if (k !== "_row" && k !== "pwHash") c[k] = o[k]; return c; }

function settings_() { var o = {}; rows_("settings").forEach(function (r) { o[r.key] = r.value; }); return o; }
function setSetting_(key, value) {
  var list = rows_("settings");
  for (var i = 0; i < list.length; i++) if (list[i].key === key) { list[i].value = String(value); save_("settings", list[i]); return; }
  insert_("settings", [{ key: key, value: String(value) }]);
}

/* ---------- 도구 ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function rand_(n) { var a = "abcdefghijkmnpqrstuvwxyz23456789", s = ""; for (var i = 0; i < n; i++) s += a.charAt(Math.floor(Math.random() * a.length)); return s; }
function shuffle_(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function secret_() { var p = props_(), s = p.getProperty("secret"); if (!s) { s = rand_(40); p.setProperty("secret", s); } return s; }
function id_() { return Date.now().toString(36) + rand_(6); }
function now_() { return Date.now(); }
function hash_(str) { // 비밀번호는 원래 글자 대신 해시로만 저장
  function h(s, seed) {
    var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (var i = 0; i < s.length; i++) { var ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  return h(str, 1) + h(str, 7);
}
function pwHash_(sid, pw) { return hash_(secret_() + "|pw|" + sid + "|" + pw); }
function studentToken_(s) { return s.id + "." + hash_(secret_() + "|tok|" + s.id + "|" + s.pwHash).slice(0, 24); }
function teacherToken_(h) { return "T." + hash_(secret_() + "|t|" + h).slice(0, 32); }
function version_() { return tvLoad_().v; }
function bump_() { tvLoad_(true); _tv.v++; props_().setProperty("version", String(_tv.v)); saveTv_(); }
function fails_(k) { return Number(CacheService.getScriptCache().get("f:" + k) || "0"); }
function fail_(k) { CacheService.getScriptCache().put("f:" + k, String(fails_(k) + 1), 600); }
function clearFail_(k) { CacheService.getScriptCache().put("f:" + k, "0", 1); }
function UErr(code, msg) { var e = new Error(msg); e.uCode = code; return e; }
function need_(c, msg) { if (!c) throw UErr("BAD", msg); }
function str_(v, max) { return String(v == null ? "" : v).trim().slice(0, max || 100); }
function int_(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }
function bool_(v, d) { return v === undefined || v === null || v === "" ? d : v === true || v === "true"; }

/* =====================================================================
   하나뿐인 창구 : api({action, token, data})
   ===================================================================== */
function api(req) {
  _cache = {}; _tv = null; _dirty = {}; _miss = {}; _sh = {}; _inLock = false; _pend = {}; _next = {};
  req = req || {};
  var out = api0_(req);
  populate_();
  return out;
}
function api0_(req) {
  var a = req.action, d = req.data || {};
  try {
    if (PUB[a]) return { data: PUB[a](d) };
    if (STU[a]) {
      if (!studentFrom_(req.token)) return { error: "AUTH_S", message: "다시 로그인해 주세요." };
      settleEvents_();
      var sres = locked_(function () { _cache = {}; var me = studentFrom_(req.token); if (!me) throw UErr("AUTH_S", "다시 로그인해 주세요."); return STU[a](me, d); }, !STU_WRITE[a]);
      // 쓰기 뒤에 '내 정보'도 같이 보내 → 학생 화면이 한 번 더 묻지 않아도 돼요
      if (STU_WRITE[a] && req.wantMe) { var me2 = studentFrom_((sres && sres.token) || req.token); return { data: sres, me: me2 ? STU.me(me2) : null }; }
      return { data: sres };
    }
    if (TEA[a]) {
      if (!isTeacher_(req.token)) return { error: "AUTH_T", message: "선생님 비밀번호로 다시 들어와 주세요." };
      settleEvents_();
      if (TEA_READ[a]) return { data: TEA[a](d) };
      var tres = locked_(function () { _cache = {}; return TEA[a](d); });
      // 쓰기 뒤에 바뀐 자료만 같이 보내 → 선생님 화면이 다시 묻지 않아도 돼요
      return req.tv ? { data: tres, state: TEA.tState({ since: -1, tv: req.tv }) } : { data: tres };
    }
    return { error: "NO_ACTION", message: "알 수 없는 요청이에요: " + a };
  } catch (e) {
    if (e.uCode) return { error: e.uCode, message: e.message };
    console.error(e && e.stack || e);
    return { error: "SERVER", message: "서버 오류가 났어요: " + (e && e.message) };
  }
}

// 쓰기 작업은 한 번에 하나씩 (동시에 눌러도 포인트가 꼬이지 않게)
function locked_(fn, readOnly) {
  if (readOnly || _inLock) return fn();
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  _inLock = true;
  try {
    _cache = {}; _dirty = {}; _miss = {}; _pend = {}; _next = {}; tvLoad_(true); // 자물쇠 안에서는 항상 최신으로
    var r = fn();
    commit_();
    return r;
  } finally { _inLock = false; _dirty = {}; _miss = {}; _pend = {}; _next = {}; lock.releaseLock(); }
}

function studentFrom_(token) {
  if (!token || String(token).indexOf(".") < 0 || String(token).indexOf("T.") === 0) return null;
  var sid = String(token).split(".")[0];
  var s = rows_("students").filter(function (x) { return x.id === sid && x.active; })[0];
  return s && studentToken_(s) === token ? s : null;
}
function isTeacher_(token) { var h = settings_().teacherPwHash; return !!(h && token && token === teacherToken_(h)); }
function student_(id) { return rows_("students").filter(function (s) { return s.id === id; })[0]; }

function balance_(sid) {
  return rows_("ledger").reduce(function (s, x) { return x.sid === sid ? s + (x.amount || 0) : s; }, 0);
}
function gender_(g) {
  g = String(g || "").trim().toUpperCase();
  if (/^(M|MALE|BOY|남|남자)$/.test(g)) return "M";
  if (/^(F|FEMALE|GIRL|여|여자)$/.test(g)) return "F";
  return "";
}
function dayStr_(ts) {
  try { return Utilities.formatDate(new Date(ts || Date.now()), "Asia/Seoul", "yyyy-MM-dd"); }
  catch (e) { return new Date((ts || Date.now()) + 9 * 3600000).toISOString().slice(0, 10); }
}
function role_(id) { return rows_("roles").filter(function (r) { return r.id === id; })[0]; }
function roleItems_(r) { try { return JSON.parse(r.items || "[]"); } catch (e) { return []; } }
function roleView_(r) { var o = clean_(r); o.items = roleItems_(r); o.roster = roleRoster_(r); o.signWhen = signWhen_(r); o.tools = roleTools_(r); o.fixed = roleFixed_(r); return o; }
// 📌 고정 인원 : 지원 전에 선생님이 미리 정한 학생 (쉬는 학생은 빼요)
function roleFixed_(r) {
  var a = []; try { a = JSON.parse(r.fixed || "[]"); } catch (e) {}
  if (!Array.isArray(a)) return [];
  var on = {}; rows_("students").forEach(function (s) { if (s.active) on[s.id] = s; });
  return a.map(String).filter(function (id, k, x) { return on[id] && x.indexOf(id) === k; });
}
function fixedRoleOf_(sid) { return rows_("roles").filter(function (r) { return r.active && roleFixed_(r).indexOf(sid) >= 0; })[0] || null; }
// 명단 체크 대상 (비어 있으면 반 전체)
function roleRoster_(r) { try { var a = JSON.parse(r.roster || "[]"); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
// 선생님께 검사받는 때 (기기 대여는 기본 '오후')
function signWhen_(r) { return r.signWhen || (hasTool_(r, "device") ? "오후" : ""); }
// 역할마다 켜고 끄는 기능 : check(명단 체크) · tasks(할 일 체크) · device(디벗 보관 확인)
var TOOLS_ = ["check", "tasks", "device", "mission"]; // mission : 🏅 임무 완료! 포인트 받기 (하루 여러 번)
function roleTools_(r) { var a = String(r.tool || "").split(",").filter(function (t) { return TOOLS_.indexOf(t) >= 0; }); return a.length ? a : ["check"]; }
function hasTool_(r, t) { return roleTools_(r).indexOf(t) >= 0; }
// 예전 모양 기록도 새 모양 {check, tasks, device}으로
function dayData_(l) {
  var x = {}; try { x = JSON.parse(l.data || "{}"); } catch (e) {}
  if (l.kind === "save") return x;
  if (l.kind === "check") return { check: x };
  if (l.kind === "tasks") return { tasks: { items: x.items || [], done: x.done || [] } };
  return {};
}
function myRoleIds_(sid) {
  return rows_("assigns").filter(function (a) { return a.sid === sid; }).map(function (a) { return a.roleId; })
    .filter(function (id) { var r = role_(id); return r && r.active; });
}
function roleToken_(s, roleId, exp) { return s.id + "." + roleId + "." + exp + "." + hash_(secret_() + "|role|" + s.id + "|" + roleId + "|" + exp + "|" + s.pwHash).slice(0, 20); }
// 역할 관리 화면 권한 확인 : 그 역할을 맡은 학생 + 비밀번호로 들어온 지 30분 이내
function roleGate_(me, roleId, rtok) {
  var r = role_(roleId);
  if (!r || !r.active || myRoleIds_(me.id).indexOf(roleId) < 0) throw UErr("NOT_MINE", "이 역할의 관리 화면에는 들어갈 수 없어요.");
  var parts = String(rtok || "").split(".");
  var exp = Number(parts[2] || 0);
  if (parts.length !== 4 || parts[0] !== me.id || parts[1] !== roleId || exp < now_() || roleToken_(me, roleId, exp) !== rtok) throw UErr("ROLE_PW", "비밀번호를 다시 눌러 주세요.");
  return r;
}
function ensureDevices_(r) {
  if (!hasTool_(r, "device")) return;
  var n = Math.max(1, Math.min(60, int_(r.devices, 28)));
  var have = rows_("devices").filter(function (d) { return d.roleId === r.id; });
  var news = [];
  for (var i = 1; i <= n; i++) if (!have.some(function (d) { return d.no === i; })) news.push({ roleId: r.id, no: i, holder: "", at: now_() });
  insert_("devices", news);
  if (have.some(function (d) { return d.no > n && !d.holder; })) rewrite_("devices", rows_("devices").filter(function (d) { return !(d.roleId === r.id && d.no > n && !d.holder); }));
}
var DEFAULT_ROLES = [
  { name: "급식당번", icon: "bowl", tool: "tasks", label: "배식 받은 친구", items: ["배식대 준비하기", "친구들 배식 돕기", "식판·잔반 정리하기"], slots: 2, male: 1, female: 1, desc: "점심시간 배식과 정리를 맡아요" },
  { name: "우유당번", icon: "milk", tool: "check", label: "우유", slots: 2, male: 1, female: 1, desc: "우유를 나눠 주고 받은 친구를 체크해요" },
  { name: "과학실매니저", icon: "flask", tool: "tasks", label: "함께 정리한 친구", items: ["실험 도구 정리하기", "실험대 닦기", "창문·전등 확인하기"], slots: 2, male: -1, female: -1, desc: "과학실을 깨끗하고 안전하게 지켜요" },
  { name: "디벗관리자", icon: "tablet", tool: "device", devices: 28, slots: 2, male: 1, female: 1, desc: "디벗이 제자리에 보관됐는지 확인해요" },
  { name: "과제도우미", icon: "clip", tool: "check", label: "과제", slots: 2, male: -1, female: -1, desc: "과제를 낸 친구를 체크해요" }
];
function seedRoles_() {
  if (rows_("roles").length) return 0;
  var list = DEFAULT_ROLES.map(function (x, i) {
    return { id: id_() + i, name: x.name, icon: x.icon, tool: x.tool, label: x.label || "", items: JSON.stringify(x.items || []), devices: x.devices || 0,
             slots: x.slots, male: x.male, female: x.female, desc: x.desc, active: true, order: i + 1,
             basePt: 10, dailyPt: 1, rule: "매일 할 일을 마치고 선생님께 검사받으면 1포인트!\n역할 기간이 끝나면 기본 10포인트를 받아요.\n선생님 평가에 따라 포인트를 더 받을 수 있어요." };
  });
  insert_("roles", list);
  list.forEach(ensureDevices_);
  return list.length;
}
/* ---------- 역할 기간 · 지원 · 배정 ---------- */
function phase_() { var p = settings_().rolePhase; return p === "apply" ? "apply" : "none"; } // 지원 받는 중인지
function curTerm_() { return rows_("terms").filter(function (t) { return t.status === "apply" || t.status === "active"; }).sort(function (a, b) { return b.createdAt - a.createdAt; })[0] || null; }
function criteria_() { try { var c = JSON.parse(settings_().roleCriteria || "[]"); return Array.isArray(c) ? c : []; } catch (e) { return []; } }
// 메시지·포인트를 모아서 한 번에 시트에 써요 (학생이 많아도 빠르게)
var _nb = null, _pb = null;
function note_(sid, text, kind) { var o = { id: id_(), sid: sid, text: str_(text, 200), kind: kind || "", read: false, at: now_() }; if (_nb) _nb.push(o); else insert_("notes", [o]); }
function batch_(fn) { _nb = []; _pb = []; try { var r = fn(); insert_("ledger", _pb); insert_("notes", _nb); return r; } finally { _nb = null; _pb = null; } }
function weekdays_(from, to) { // from~to 사이 평일 수 (오늘 포함)
  var n = 0, d = dayStr_(from), end = dayStr_(to), t = from, guard = 0;
  while (d <= end && guard++ < 400) { var w = new Date(d + "T12:00:00Z").getUTCDay(); if (w !== 0 && w !== 6) n++; t += 864e5; d = dayStr_(t); }
  return n;
}
function doneDays_(termId, sid, roleId) {
  var days = {};
  rows_("roleLogs").forEach(function (l) { if (l.kind === "done" && l.termId === termId && l.sid === sid && (!roleId || l.roleId === roleId)) days[l.date] = 1; });
  return Object.keys(days).length;
}
// 수동 배정만 했을 때도 '하는 중' 기간을 하나 만들어요 (기록·포인트 정산용)
function ensureActiveTerm_() {
  var t = curTerm_();
  if (t || !rows_("assigns").length) return t;
  t = { id: id_(), title: dayStr_() + " 역할", status: "active", startDate: dayStr_(), endDate: "", createdAt: now_(), assignedAt: now_(), closedAt: null, result: "" };
  insert_("terms", [t]);
  return t;
}
/* ---------- 역할 평가 (👍 잘했어요 · 👎 아쉬워요 · ⛔ 매우 못함) ----------
   역할마다 학생별 점수 : 👍 +1, 👎 -1 (서로 하나씩 지워져요, -2 ~ +2)
     +1 : 그 역할에 지원하면 뽑힐 확률 2배      -1 : 확률 절반
     +2 : 그 역할에 지원하면 꼭 돼요 → 쓰고 나면 0으로
     -2 : 그 역할은 될 수 없어요   → 지원해서 막히고 나면 0으로
   ⛔ : 선생님이 풀어 줄 때까지 그 역할에 지원할 수 없어요 */
var MARK = { good: 1, bad: -1 };
function mark_(sid, roleId, make) {
  var m = rows_("marks").filter(function (x) { return x.sid === sid && x.roleId === roleId; })[0];
  if (!m && make) { m = { sid: sid, roleId: roleId, score: 0, veryBad: false, at: now_() }; insert_("marks", [m]); }
  return m || null;
}
function blocked_(sid, roleId) { var m = mark_(sid, roleId); return !!(m && (m.veryBad || m.score <= -2)); }
// 역할 끝 : 평가 표시 → 기본 포인트 지급 → 메시지 → 배정 비우기
function finishTerm_(t, base, marks) {
  base = base || {}; marks = marks || {};
  var asg = rows_("assigns"), out = [], tt = t ? " (" + t.title + ")" : "";
  asg.forEach(function (a) {
    var r = role_(a.roleId), s = student_(a.sid);
    if (!r || !s) return;
    var b = base[a.sid] != null && base[a.sid] !== "" ? Math.max(0, int_(base[a.sid], 0)) : Math.max(0, r.basePt || 0);
    var mk = ["good", "bad", "vbad"].indexOf(marks[a.sid]) >= 0 ? marks[a.sid] : "";
    if (mk) {
      var m = mark_(a.sid, r.id, true);
      if (mk === "vbad") m.veryBad = true;
      else m.score = Math.max(-2, Math.min(2, (m.score || 0) + MARK[mk]));
      m.at = now_(); save_("marks", m);
    }
    if (b > 0) { addPoints_(a.sid, b, "role", "역할 기본포인트: " + r.name + tt, t ? t.id : ""); note_(a.sid, "🎉 역할 기본포인트 지급 완료 (+" + b + "포인트) · " + r.name, "pay"); }
    else note_(a.sid, "👏 " + r.name + " 역할을 마쳤어요. 수고했어요!", "pay");
    if (mk === "good") note_(a.sid, "👍 선생님이 '" + r.name + "' 역할을 잘했다고 평가했어요! 다음에 이 역할에 지원하면 뽑힐 확률이 높아져요.", "mark");
    out.push({ sid: a.sid, num: s.num, name: s.name, roleId: r.id, role: r.name, base: b, mark: mk, done: t ? doneDays_(t.id, a.sid, r.id) : 0 });
  });
  if (t) {
    t.status = "done"; t.closedAt = now_();
    t.result = JSON.stringify({ members: out, days: t.assignedAt ? weekdays_(t.assignedAt, now_()) : 0 });
    save_("terms", t);
  }
  rewrite_("assigns", []);
  return out;
}
// 1·2·3지망 순서로 우선 배정 → 넘치면 추첨(평가 반영) → 남은 자리는 골고루 (성비 지킴)
function assignByPref_(t) {
  var roles = rows_("roles").filter(function (r) { return r.active; }).sort(function (a, b) { return a.order - b.order; });
  var studs = shuffle_(rows_("students").filter(function (s) { return s.active; }));
  var cap = {}, total = 0, FX = {}, fxUsed = {};
  roles.forEach(function (r) { FX[r.id] = roleFixed_(r).filter(function (id) { if (fxUsed[id]) return false; fxUsed[id] = 1; return true; }); });
  roles.forEach(function (r) { cap[r.id] = Math.max(r.slots, FX[r.id].length); total += cap[r.id]; });
  // 자리가 학생보다 많으면 큰 역할부터 한 자리씩 줄여 골고루 (고정 인원 밑으로는 안 줄여요)
  while (total > studs.length && total > 0) {
    var big = shuffle_(roles.filter(function (r) { return cap[r.id] > FX[r.id].length; })).sort(function (a, b) { return cap[b.id] - cap[a.id]; })[0];
    if (!big) break;
    cap[big.id]--; total--;
  }
  var mem = {}, given = {}, apps = {}, MK = {}, used = [], sure = 0, stopped = 0;
  roles.forEach(function (r) { mem[r.id] = []; });
  rows_("apps").filter(function (a) { return a.termId === t.id; }).forEach(function (a) { apps[a.sid] = [a.c1, a.c2, a.c3]; });
  rows_("marks").forEach(function (m) { MK[m.sid + "|" + m.roleId] = m; });
  var mk = function (sid, rid) { return MK[sid + "|" + rid] || { score: 0, veryBad: false }; };
  var blocked = function (sid, rid) { var m = mk(sid, rid); return m.veryBad || m.score <= -2; };
  var quota = function (r) {
    var m = Math.min(Math.max(0, r.male), cap[r.id]), f = Math.min(Math.max(0, r.female), cap[r.id] - m);
    var cm = mem[r.id].filter(function (s) { return s.gender === "M"; }).length, cf = mem[r.id].filter(function (s) { return s.gender === "F"; }).length;
    var needM = Math.max(0, m - cm), needF = Math.max(0, f - cf);
    return { needM: needM, needF: needF, any: cap[r.id] - mem[r.id].length - needM - needF, left: cap[r.id] - mem[r.id].length };
  };
  var canTake = function (r, s) { var q = quota(r); if (q.left <= 0) return false; return q.any > 0 || (s.gender === "M" && q.needM > 0) || (s.gender === "F" && q.needF > 0); };
  var put = function (r, s, rank) { mem[r.id].push(s); given[s.id] = { roleId: r.id, rank: rank }; };
  // 📌 고정 인원 먼저 → 남은 자리·성비만 지원으로 채워요
  var SB = {}; studs.forEach(function (s) { SB[s.id] = s; });
  roles.forEach(function (r) { FX[r.id].forEach(function (id) { if (SB[id]) put(r, SB[id], "fix"); }); });
  var weight = function (sc) { return sc >= 1 ? 2 : sc <= -1 ? 0.5 : 1; };
  for (var k = 0; k < 3; k++) {
    shuffle_(roles.slice()).forEach(function (r) {
      var cands = studs.filter(function (s) { return !given[s.id] && apps[s.id] && apps[s.id][k] === r.id; });
      var pool = [];
      cands.forEach(function (s) {
        var m = mk(s.id, r.id);
        if (m.veryBad) return;
        if (m.score <= -2) { if (m._row) used.push(m); stopped++; return; } // 👎👎 : 이 역할은 안 돼요 (쓰고 나면 초기화)
        pool.push(s);
      });
      // 👍👍 먼저 (꼭 돼요) → 나머지는 평가에 따라 확률을 바꿔 추첨
      var first = shuffle_(pool.filter(function (s) { return mk(s.id, r.id).score >= 2; }));
      var rest = pool.filter(function (s) { return mk(s.id, r.id).score < 2; })
        .map(function (s) { return { s: s, key: Math.pow(Math.random(), 1 / weight(mk(s.id, r.id).score)) }; })
        .sort(function (a, b) { return b.key - a.key; }).map(function (x) { return x.s; });
      first.forEach(function (s) { if (canTake(r, s)) { put(r, s, k + 1); used.push(mk(s.id, r.id)); sure++; } });
      rest.forEach(function (s) { if (canTake(r, s)) put(r, s, k + 1); });
    });
  }
  var rest = function () { return studs.filter(function (s) { return !given[s.id]; }); };
  // 성별이 정해진 빈자리 먼저 (⛔·👎👎 역할은 피해요)
  roles.forEach(function (r) {
    ["M", "F"].forEach(function (g) {
      rest().filter(function (s) { return s.gender === g && !blocked(s.id, r.id); }).forEach(function (s) { var q = quota(r); if ((g === "M" ? q.needM : q.needF) > 0) put(r, s, 0); });
    });
  });
  // 남은 자리 : 사람이 적은 역할부터 한 명씩
  var short = [], loop = 0;
  while (rest().length && loop++ < 500) {
    var open = roles.filter(function (r) { return quota(r).any > 0; });
    open.sort(function (a, b) { return mem[a.id].length / cap[a.id] - mem[b.id].length / cap[b.id]; });
    var done = false;
    for (var i = 0; i < open.length && !done; i++) {
      var who = rest().filter(function (s) { return !blocked(s.id, open[i].id); })[0];
      if (who) { put(open[i], who, 0); done = true; }
    }
    if (!done) break;
  }
  // 성별 맞는 학생이 모자라면 아무나 (알려 줌)
  roles.forEach(function (r) {
    var who;
    while (quota(r).left > 0 && (who = rest().filter(function (s) { return !blocked(s.id, r.id); })[0])) { var q = quota(r); short.push(r.name + (q.needM ? " 남" : q.needF ? " 여" : "")); put(r, who, 0); }
  });
  rewrite_("assigns", Object.keys(given).map(function (sid) { return { roleId: given[sid].roleId, sid: sid, at: now_() }; }));
  used.forEach(function (m) { if (m._row) { m.score = 0; m.at = now_(); save_("marks", m); } }); // 혜택·불이익을 받은 평가는 초기화
  var by = { 1: 0, 2: 0, 3: 0, 0: 0, fix: 0 };
  Object.keys(given).forEach(function (sid) { by[given[sid].rank]++; });
  return { given: given, byChoice: by, none: rest().map(function (s) { return s.id; }), short: short, applied: Object.keys(apps).length, sure: sure, stopped: stopped };
}
function roleInfo_(r) {
  var fx = roleFixed_(r), st = {}; rows_("students").forEach(function (s) { st[s.id] = s; });
  var fm = fx.filter(function (id) { return st[id].gender === "M"; }).length, ff = fx.filter(function (id) { return st[id].gender === "F"; }).length;
  return { id: r.id, name: r.name, icon: r.icon, tool: r.tool, desc: r.desc, slots: r.slots, male: r.male, female: r.female, basePt: r.basePt || 0, dailyPt: r.dailyPt || 0, rule: r.rule || "",
           missionPt: hasTool_(r, "mission") ? r.missionPt || 0 : 0, missionName: hasTool_(r, "mission") ? r.missionName || "" : "",
           fixedN: fx.length, open: Math.max(0, r.slots - fx.length), maleOpen: Math.max(0, (r.male || 0) - fm), femaleOpen: Math.max(0, (r.female || 0) - ff) };
}

/* ---------- 자리 바꾸기 : 잘라서 저장하는 큰 자료 ---------- */
function blobGet_(table, key) {
  var parts = rows_(table).filter(function (r) { return r.key === key; }).sort(function (a, b) { return a.i - b.i; });
  if (!parts.length) return null;
  try { return JSON.parse(parts.map(function (r) { return String(r.v).slice(1); }).join("")); } catch (e) { return null; }
}
function blobPut_(table, key, obj) {
  var str = JSON.stringify(obj), keep = rows_(table).filter(function (r) { return r.key !== key; }), add = [];
  for (var i = 0; i * CHUNK < str.length; i++) add.push({ key: key, i: i, v: "~" + str.slice(i * CHUNK, (i + 1) * CHUNK) }); // 맨 앞 ~ : 수식으로 바뀌지 않게
  rewrite_(table, keep.concat(add));
  return str.length;
}
function blobDel_(table, key) { rewrite_(table, rows_(table).filter(function (r) { return r.key !== key; })); }
function tickets_(sid) { var t = rows_("seatTickets").filter(function (x) { return x.sid === sid; })[0]; return t ? t.n || 0 : 0; }
function setTickets_(sid, n) {
  var t = rows_("seatTickets").filter(function (x) { return x.sid === sid; })[0];
  if (t) { t.n = Math.max(0, n); t.at = now_(); save_("seatTickets", t); }
  else insert_("seatTickets", [{ sid: sid, n: Math.max(0, n), at: now_() }]);
}
function Utilities_fmt_(t) { var d = new Date(t + 9 * 3600000); return d.toISOString().slice(0, 16).replace("T", " "); }
function seatKeyOk_(grid, key) { var m = /^(\d+)-(\d+)$/.exec(key || ""); return !!(m && grid[+m[1]] && grid[+m[1]].charAt(+m[2]) === "S"); }

// 🛒 장터 품목 (학생에게 보내는 모양 · 그림은 따로)
function shopView_(it) { return { id: it.id, name: it.name, desc: it.desc || "", price: it.price || 0, stock: it.stock == null ? -1 : it.stock, imgV: it.imgV || 0, kind: it.kind || "" }; }
// 🎟 자리 다시 뽑기권 : 장터 품목 중 kind = "reroll" · 산 기록마다 (산 수량 - 쓴 수량) 만큼 남아 있어요
function rerollIds_() { var o = {}; rows_("shopItems").forEach(function (x) { if (x.kind === "reroll") o[x.id] = 1; }); return o; }
function rerollLeft_(b) { return Math.max(0, (b.qty || 0) - (b.used || 0)); }
function rerollRows_(sid) {
  var ids = rerollIds_();
  return rows_("shopBuys").filter(function (b) { return ids[b.itemId] && b.status === "own" && (!sid || b.sid === sid) && rerollLeft_(b) > 0; })
    .sort(function (a, b) { return a.at - b.at; });
}
function imgOk_(d) { return typeof d === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(d) && d.length <= 200000; }

function addPoints_(sid, amount, kind, reason, ref) {
  var row = { id: id_(), sid: sid, amount: amount, kind: kind, reason: reason || "", ref: ref || "", undone: false, at: now_() };
  if (_pb) _pb.push(row); else insert_("ledger", [row]);
  return row;
}
var PT_REASONS_DEF = ["발표", "숙제", "도움 주기", "봉사", "칭찬", "규칙 지키기", "약속 안 지킴"];
function ptReasons_(st) {
  try { var a = JSON.parse(st.ptReasons || "null"); if (Array.isArray(a)) return a.map(function (x) { return str_(x, 20); }).filter(String).slice(0, 20); } catch (e) {}
  return PT_REASONS_DEF.slice();
}
// 👑 학급 회장 : 선생님이 고른 학생(들) · 권한은 '발표 포인트 주기'만
function presIds_() { try { var a = JSON.parse(settings_().presidents || "[]"); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
function isPres_(sid) { return presIds_().indexOf(String(sid)) >= 0; }
var REQ_KEEP = 7 * 864e5; // 신청 기록은 일주일 동안 보여요
function reqView_(r) { return { id: r.id, sid: r.sid, kind: r.kind, count: r.count || 0, reason: r.reason || "", amount: r.amount || 0, status: r.status, at: r.at, doneAt: r.doneAt || 0 }; }
function reqLive_(r, now) { return r.status === "pending" || (now - (r.doneAt || r.at)) < REQ_KEEP; }
function presInfo_(me) {
  var st = settingsPublic_(), my = String(me.id);
  return {
    on: st.presOn, pt: st.reqPresentPt,
    roster: rows_("students").filter(function (s) { return s.active; }).sort(function (a, b) { return a.num - b.num; }).map(function (s) { return { id: s.id, num: s.num, name: s.name || "", av: s.avatar === "girl" || (!s.avatar && s.gender === "F") ? "girl" : "boy" }; }),
    log: rows_("ledger").filter(function (l) { return l.ref === my && String(l.reason || "").indexOf("👑 회장 발표 체크") === 0; })
      .sort(function (a, b) { return b.at - a.at; }).slice(0, 40).map(function (l) { return { sid: l.sid, amount: l.amount, reason: l.reason, at: l.at, undone: !!l.undone }; })
  };
}
function settingsPublic_() {
  var st = settings_();
  return {
    className: st.className || "",
    // 학생이 이름·번호를 바꾸는 건 선생님이 켰을 때만 (기본: 처음 한 번 정하면 잠김)
    allowNumChange: bool_(st.stuNumEdit, false),
    allowNameChange: bool_(st.stuNameEdit, false),
    musicPrice: Math.max(0, int_(st.musicPrice, 5)),
    musicLimit: Math.max(0, int_(st.musicLimit, 0)),
    musicAuto: bool_(st.musicAuto, false),
    musicPerMin: Math.max(0, int_(st.musicPerMin, 0)),        // 1분당 포인트 (0 = 재생 시간 고르기 안 함)
    musicMaxMin: Math.max(1, Math.min(10, int_(st.musicMaxMin, 4))), // 학생이 고를 수 있는 최대 분
    musicOpen: bool_(st.musicOpen, true),
    pointName: st.pointName || "포인트",
    ptReasons: ptReasons_(st),                                   // 포인트 지급 '자주 쓰는 문구' (선생님이 정해요)
    reqOn: bool_(st.reqOn, true),                                // 🙋 학생 포인트 신청 받기
    reqPresentPt: Math.max(1, Math.min(100, int_(st.reqPresentPt, 1))), // 발표 1번당 포인트
    reqMax: Math.max(1, Math.min(1000, int_(st.reqMax, 10))),    // 다른 사유로 한 번에 신청할 수 있는 최대 포인트
    presOn: bool_(st.presOn, true),                              // 👑 학급 회장 발표 포인트 주기 켜기
    presidents: presIds_()                                       // 👑 학급 회장 (학생 id)
  };
}

/* =====================================================================
   이벤트 : 학생들이 포인트를 모아 목표 달성 / 실패·취소하면 돌려주기
   ===================================================================== */
function eventTotal_(eventId) {
  return rows_("contribs").reduce(function (s, c) { return c.eventId === eventId && !c.refunded ? s + c.amount : s; }, 0);
}
function refundEvent_(ev, status, why) {
  var t = now_(), n = 0, sum = 0;
  rows_("contribs").forEach(function (c) {
    if (c.eventId !== ev.id || c.refunded) return;
    addPoints_(c.sid, c.amount, "refund", "이벤트 " + why + " 환불: " + ev.title, ev.id);
    c.refunded = true; save_("contribs", c);
    n++; sum += c.amount;
  });
  ev.status = status; ev.closedAt = t; save_("events", ev);
  return { refunds: n, points: sum };
}
// 마감이 지났는데 목표를 못 채운 이벤트는 자동으로 '실패' + 환불
function settleEvents_() {
  var now = now_();
  var due = rows_("events").filter(function (e) { return e.status === "open" && e.endAt && e.endAt < now; });
  if (!due.length) return;
  locked_(function () {
    _cache = {};
    rows_("events").forEach(function (e) {
      if (e.status === "open" && e.endAt && e.endAt < now) {
        if (eventTotal_(e.id) >= e.goal) { e.status = "success"; e.closedAt = now; save_("events", e); }
        else refundEvent_(e, "failed", "실패");
      }
    });
  });
  _cache = {};
}
function eventView_(e, sid) {
  var list = rows_("contribs").filter(function (c) { return c.eventId === e.id && !c.refunded; });
  var people = {};
  list.forEach(function (c) { people[c.sid] = (people[c.sid] || 0) + c.amount; });
  var o = clean_(e);
  o.total = list.reduce(function (s, c) { return s + c.amount; }, 0);
  o.people = Object.keys(people).length;
  if (sid) o.mine = people[sid] || 0;
  return o;
}

/* =====================================================================
   로그인 전
   ===================================================================== */
var PUB = {
  ver: function () { return { v: tvLoad_().v, build: BUILD }; },
  // 장터 품목 그림 (학생 정보 아님) : ids → { id: dataURL }
  shopImgs: function (d) {
    var out = {}; (d.ids || []).slice(0, 60).forEach(function (id) { var b = blobGet_("shopImg", String(id)); if (b && b.d) out[id] = b.d; });
    return { imgs: out };
  }, // 화면들이 '새 소식 있나?'만 가볍게 확인 (숫자 하나)
  boot: function () {
    var st = settings_();
    return { className: st.className || "", hasTeacher: !!st.teacherPwHash, pointName: st.pointName || "포인트", build: BUILD };
  },
  studentLogin: function (d) {
    var num = int_(d.num, -1), key = "login:" + num;
    if (fails_(key) >= 10) throw UErr("LOCKED", "비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 하거나 선생님께 말씀드려요.");
    var s = rows_("students").filter(function (x) { return x.num === num && x.active; })[0];
    if (!s || s.pwHash !== pwHash_(s.id, String(d.pw || ""))) {
      fail_(key);
      throw UErr("BAD_LOGIN", "번호나 비밀번호가 맞지 않아요.");
    }
    clearFail_(key);
    return locked_(function () {
      _cache = {};
      var me = student_(s.id);
      if (!me.lastLogin || now_() - me.lastLogin > 3600000) { me.lastLogin = now_(); save_("students", me); } // 한 시간에 한 번만 기록
      return { token: studentToken_(me) };
    });
  },
  teacherSetup: function (d) {
    return locked_(function () {
      _cache = {};
      if (settings_().teacherPwHash) throw UErr("EXISTS", "이미 선생님 비밀번호가 있어요.");
      var pw = String(d.pw || "");
      need_(pw.length >= 4, "선생님 비밀번호는 4자 이상으로 정해 주세요.");
      var h = hash_(secret_() + "|teacher|" + pw);
      setSetting_("teacherPwHash", h);
      setSetting_("className", str_(d.className, 20));
      seedRoles_();
      return { token: teacherToken_(h) };
    });
  },
  teacherLogin: function (d) {
    if (fails_("teacher") >= 15) throw UErr("LOCKED", "비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.");
    var h = settings_().teacherPwHash;
    if (!h) throw UErr("NO_TEACHER", "아직 선생님 비밀번호가 없어요.");
    if (h !== hash_(secret_() + "|teacher|" + String(d.pw || ""))) { fail_("teacher"); throw UErr("BAD_PW", "비밀번호가 맞지 않아요."); }
    clearFail_("teacher");
    return { token: teacherToken_(h) };
  }
};

// 역할 하루 기록 저장 : {check:{label,checked,unchecked}, tasks:{items,done}, device:{count,stored}}
function saveDay_(me, r, d) {
  var tools = roleTools_(r), only = roleRoster_(r), data = {};
  if (tools.indexOf("check") >= 0) {
    var actives = rows_("students").filter(function (s) { return s.active && (!only.length || only.indexOf(s.id) >= 0); }).sort(function (a, b) { return a.num - b.num; }).map(function (s) { return s.id; });
    var set = (d.checked || []).map(String);
    data.check = { label: r.label || r.name, checked: actives.filter(function (id) { return set.indexOf(id) >= 0; }), unchecked: actives.filter(function (id) { return set.indexOf(id) < 0; }) };
  }
  if (tools.indexOf("tasks") >= 0) {
    var items = roleItems_(r);
    data.tasks = { items: items, done: (d.done || []).map(Number).filter(function (i, k, a) { return i >= 0 && i < items.length && a.indexOf(i) === k; }) };
  }
  if (tools.indexOf("device") >= 0) {
    var n = Math.max(1, r.devices || 28);
    data.device = { count: n, stored: (d.stored || []).map(Number).filter(function (i, k, a) { return i >= 1 && i <= n && a.indexOf(i) === k; }).sort(function (a, b) { return a - b; }) };
  }
  var t = curTerm_();
  insert_("roleLogs", [{ id: id_(), roleId: r.id, sid: me.id, date: dayStr_(), kind: "save", data: JSON.stringify(data), at: now_(), termId: t ? t.id : "" }]);
}

/* =====================================================================
   학생 기능
   ===================================================================== */
var STU_WRITE = { presPay: 1, ptReqAdd: 1, ptReqCancel: 1, shopBuy: 1, roleStamp: 1, roleSign: 1, updateProfile: 1, changePw: 1, contribute: 1, musicRequest: 1, roleSave: 1, roleApply: 1, notesRead: 1, seatPick: 1, seatUnpick: 1 };
var STU = {
  me: function (me) {
    var now = now_();
    var events = rows_("events").filter(function (e) { return e.status === "open" || (e.closedAt && now - e.closedAt < 14 * 864e5); })
      .sort(function (a, b) { return (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || b.createdAt - a.createdAt; })
      .map(function (e) { return eventView_(e, me.id); });
    return {
      v: tvLoad_().v, // 학생 화면의 '새 소식 확인' 기준점
      me: { id: me.id, num: me.num, name: me.name, avatar: me.avatar || (me.gender === "F" ? "girl" : "boy"), gender: me.gender || "", mustChange: me.pwHash === pwHash_(me.id, DEFAULT_PW) },
      roles: myRoleIds_(me.id).map(function (id) { return roleInfo_(role_(id)); }),
      phase: phase_(),
      seat: (function () { var p = blobGet_("seatLive", "pick"), open = !!(p && p.open);
        return { open: open, picked: open && Object.keys(p.picks || {}).some(function (k) { return p.picks[k] === me.id; }), tickets: tickets_(me.id) }; })(),
      banners: rows_("events").filter(function (e) { return e.status === "success" && e.postUntil && e.postUntil > now; })
        .sort(function (a, b) { return b.postedAt - a.postedAt; }).map(function (e) { var v = eventView_(e); return { id: e.id, title: e.title, desc: e.desc, reward: e.reward, goal: e.goal, total: v.total, people: v.people, postUntil: e.postUntil }; }),
      applied: (function () { var t = curTerm_(); return !!(t && t.status === "apply" && rows_("apps").some(function (a) { return a.termId === t.id && a.sid === me.id; })); })(),
      notes: rows_("notes").filter(function (n) { return n.sid === me.id && !n.read; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 20).map(clean_),
      settings: settingsPublic_(),
      balance: balance_(me.id),
      events: events,
      shop: { items: rows_("shopItems").filter(function (x) { return x.active; }).sort(function (a, b) { return a.order - b.order || a.createdAt - b.createdAt; }).map(shopView_),
              mine: rows_("shopBuys").filter(function (b) { return b.sid === me.id && b.status !== "refunded"; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 80).map(clean_) },
      music: rows_("music").filter(function (m) { return m.sid === me.id; }).map(function (m) { m = clean_(m); delete m.note; return m; }).sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 10),
      recent: rows_("ledger").filter(function (l) { return l.sid === me.id; }).map(clean_).sort(function (a, b) { return b.at - a.at; }).slice(0, 5),
      ptReqs: rows_("ptReqs").filter(function (r) { return r.sid === me.id && reqLive_(r, now); }).sort(function (a, b) { return b.at - a.at; }).slice(0, 30).map(reqView_),
      pres: isPres_(me.id) ? presInfo_(me) : null
    };
  },
  // 👑 회장 : 체크한 발표 횟수 × 선생님이 정한 발표 포인트를 지급 (금액은 서버에서 계산)
  presPay: function (me, d) {
    need_(isPres_(me.id), "학급 회장만 할 수 있어요.");
    var st = settingsPublic_();
    if (!st.presOn) throw UErr("CLOSED", "선생님이 지금은 회장 발표 포인트를 꺼 두었어요.");
    var pt = st.reqPresentPt, counts = d.counts || {}, list = [];
    Object.keys(counts).forEach(function (sid) {
      var c = int_(counts[sid], 0), s = student_(sid);
      if (c < 1) return;
      need_(c <= 10, "한 학생에게 한 번에 10번까지만 줄 수 있어요.");
      need_(s && s.active, "없는 학생이 있어요.");
      list.push({ s: s, c: c });
    });
    need_(list.length, "발표한 친구를 먼저 체크해 주세요.");
    need_(list.length <= 60, "너무 많아요.");
    var total = 0, who = (me.name || me.num + "번");
    batch_(function () {
      list.forEach(function (x) {
        addPoints_(x.s.id, x.c * pt, "give", "👑 회장 발표 체크: 발표 " + x.c + "번 × " + pt + " (" + who + ")", me.id);
        total += x.c * pt;
      });
    });
    return { message: "👑 " + list.length + "명에게 발표 " + st.pointName + " 모두 " + total + " 지급했어요!", count: list.length, total: total };
  },
  // 🙋 포인트 신청 : 발표 횟수 또는 다른 사유 + 포인트
  ptReqAdd: function (me, d) {
    var st = settingsPublic_();
    if (!st.reqOn) throw UErr("CLOSED", "지금은 포인트 신청을 받지 않아요.");
    var mine = rows_("ptReqs").filter(function (r) { return r.sid === me.id && r.status === "pending"; });
    if (mine.length >= 5) throw UErr("TOO_MANY", "기다리는 신청이 5개 있어요. 선생님이 확인한 뒤에 더 신청해요.");
    var row = { id: id_(), sid: me.id, status: "pending", at: now_(), doneAt: 0, ledgerId: "" };
    if (d.kind === "present") {
      var c = int_(d.count, 0);
      need_(c >= 1 && c <= 30, "발표 횟수는 1~30번으로 적어 주세요.");
      row.kind = "present"; row.count = c; row.reason = "발표 " + c + "번"; row.amount = c * st.reqPresentPt;
    } else {
      var why = str_(d.reason, 40), a = int_(d.amount, 0);
      need_(why.length >= 2, "사유를 2글자 이상 적어 주세요.");
      need_(a >= 1 && a <= st.reqMax, st.pointName + "는 1~" + st.reqMax + " 사이로 적어 주세요.");
      row.kind = "etc"; row.count = 0; row.reason = why; row.amount = a;
    }
    insert_("ptReqs", [row]);
    return { message: "🙋 " + row.reason + " · " + row.amount + " " + st.pointName + " 신청했어요! 선생님이 확인하면 들어와요.", req: reqView_(row) };
  },
  ptReqCancel: function (me, d) {
    var r = rows_("ptReqs").filter(function (x) { return x.id === d.id && x.sid === me.id; })[0];
    need_(r && r.status === "pending", "이미 선생님이 확인한 신청이에요.");
    rewrite_("ptReqs", rows_("ptReqs").filter(function (x) { return x.id !== r.id; }));
    return { message: "신청을 취소했어요." };
  },
  // 역할 관리 화면 들어가기 : 내 비밀번호를 한 번 더 확인
  roleEnter: function (me, d) {
    var key = "role:" + me.id;
    if (fails_(key) >= 10) throw UErr("LOCKED", "비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해 보세요.");
    if (myRoleIds_(me.id).indexOf(d.roleId) < 0) throw UErr("NOT_MINE", "이 역할의 관리 화면에는 들어갈 수 없어요.");
    if (me.pwHash !== pwHash_(me.id, String(d.pw || ""))) { fail_(key); throw UErr("BAD_PW", "비밀번호가 맞지 않아요."); }
    clearFail_(key);
    var exp = now_() + ROLE_MINUTES * 60000;
    return { rtok: roleToken_(me, d.roleId, exp), exp: exp };
  },
  roleData: function (me, d) {
    var r = roleGate_(me, d.roleId, d.rtok), today = dayStr_(), only = roleRoster_(r);
    var roster = rows_("students").filter(function (s) { return s.active && (!only.length || only.indexOf(s.id) >= 0); }).sort(function (a, b) { return a.num - b.num; })
      .map(function (s) { return { id: s.id, num: s.num, name: s.name }; }); // (성별은 보내지 않아요 : 필요한 것만)
    // 날마다 0시에 새로 시작 : 오늘 기록만
    var logs = rows_("roleLogs").filter(function (l) { return l.roleId === r.id && l.date === today; }).sort(function (a, b) { return b.at - a.at; });
    var data = logs.filter(function (l) { return ["save", "check", "tasks"].indexOf(l.kind) >= 0; });
    var st = {};
    rows_("students").forEach(function (s) { st[s.id] = s; });
    var nm = function (id) { var s = st[id]; return s ? s.num + " " + s.name : ""; };
    var signs = logs.filter(function (l) { return l.kind === "sign"; });
    var mine = signs.filter(function (l) { return l.sid === me.id; })[0];
    var stamps = logs.filter(function (l) { return l.kind === "stamp"; });
    return { role: roleView_(r), today: today, roster: roster, last: data[0] ? dayData_(data[0]) : null, lastAt: data[0] ? data[0].at : null,
             sign: mine ? { at: mine.at, pts: (JSON.parse(mine.data || "{}").pts || 0) } : null,
             signBy: signs.filter(function (l) { return l.sid !== me.id; }).map(function (l) { return nm(l.sid); }).filter(String),
             stamps: stamps.filter(function (l) { return l.sid === me.id; }).map(function (l) { var x = {}; try { x = JSON.parse(l.data || "{}"); } catch (e) {} return { at: l.at, pts: x.pts || 0, memo: x.memo || "" }; }).reverse() };
  },
  // 오늘 관리 저장 (켜 둔 기능마다)
  roleSave: function (me, d) {
    var r = roleGate_(me, d.roleId, d.rtok);
    saveDay_(me, r, d);
    return { message: "저장했어요!" };
  },
  // ✍️ 선생님께 검사받기 : 선생님이 학생 기기에서 선생님 비밀번호로 서명 (하루 한 번)
  roleSign: function (me, d) {
    var r = roleGate_(me, d.roleId, d.rtok), today = dayStr_();
    if (fails_("tsign") >= 10) throw UErr("LOCKED", "비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.");
    var h = settings_().teacherPwHash;
    if (!h || h !== hash_(secret_() + "|teacher|" + String(d.pw || ""))) { fail_("tsign"); throw UErr("BAD_PW", "선생님 비밀번호가 맞지 않아요."); }
    clearFail_("tsign");
    if (rows_("roleLogs").some(function (l) { return l.kind === "sign" && l.roleId === r.id && l.sid === me.id && l.date === today; })) return { message: "오늘은 이미 검사받았어요 ✅" };
    if (d.save) saveDay_(me, r, d.save); // 지금 화면 그대로 저장하고
    var t = curTerm_(), tid = t ? t.id : "", pts = Math.max(0, r.dailyPt || 0), now = now_();
    insert_("roleLogs", [{ id: id_(), roleId: r.id, sid: me.id, date: today, kind: "sign", data: JSON.stringify({ pts: pts }), at: now, termId: tid },
                         { id: id_(), roleId: r.id, sid: me.id, date: today, kind: "done", data: JSON.stringify({ pts: pts, signed: true }), at: now, termId: tid }]);
    if (pts > 0) addPoints_(me.id, pts, "role", "역할 완료(선생님 검사): " + r.name + " (" + today.slice(5).replace("-", "/") + ")", tid);
    return { message: "✍️ 선생님 검사 완료! " + r.name + (pts > 0 ? " +" + pts + "포인트" : "") };
  },
  // 🛒 장터에서 사기 : 수량만큼 (보유 갯수가 정해진 품목은 남은 만큼만)
  shopBuy: function (me, d) {
    var it = rows_("shopItems").filter(function (x) { return x.id === String(d.itemId || ""); })[0];
    need_(it && it.active, "지금은 살 수 없는 물건이에요.");
    var q = int_(d.qty, 0);
    need_(q >= 1 && q <= 30, "수량은 1~30개 사이로 골라 주세요.");
    if (it.stock >= 0 && it.stock < q) throw UErr("SOLD_OUT", it.stock ? "남은 수량이 " + it.stock + "개뿐이에요." : "다 팔렸어요 😢");
    var total = (it.price || 0) * q;
    if (total > 0 && balance_(me.id) < total) throw UErr("NOT_ENOUGH", "포인트가 부족해요. (" + total + " 필요)");
    if (it.stock >= 0) { it.stock -= q; save_("shopItems", it); }
    var id = id_();
    if (total > 0) addPoints_(me.id, -total, "shop", "🛒 장터: " + it.name + " × " + q, id);
    insert_("shopBuys", [{ id: id, sid: me.id, itemId: it.id, name: it.name, qty: q, price: it.price || 0, total: total, status: "own", at: now_(), givenAt: null }]);
    return { message: it.kind === "reroll" ? "🎟 " + it.name + " " + q + "장을 샀어요! 자리 배치 결과가 나오면 선생님께 말하고 쓸 수 있어요." : "🛒 " + it.name + " " + q + "개를 샀어요! 선생님께 가서 말하고 받으세요.", total: total };
  },
  // 🏅 임무 완료! 포인트 받기 : 일을 할 때마다 선생님 비밀번호로 확인 → 그때마다 포인트 (하루 여러 번)
  roleStamp: function (me, d) {
    var r = roleGate_(me, d.roleId, d.rtok), today = dayStr_();
    need_(hasTool_(r, "mission"), "이 역할에는 '임무 완료! 포인트 받기'가 꺼져 있어요.");
    if (fails_("tsign") >= 10) throw UErr("LOCKED", "비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.");
    var h = settings_().teacherPwHash;
    if (!h || h !== hash_(secret_() + "|teacher|" + String(d.pw || ""))) { fail_("tsign"); throw UErr("BAD_PW", "선생님 비밀번호가 맞지 않아요."); }
    clearFail_("tsign");
    var n = rows_("roleLogs").filter(function (l) { return l.kind === "stamp" && l.roleId === r.id && l.sid === me.id && l.date === today; }).length;
    if (r.missionMax > 0 && n >= r.missionMax) throw UErr("MAX", "오늘은 " + r.missionMax + "번까지 받을 수 있어요. 내일 또 만나요!");
    var t = curTerm_(), tid = t ? t.id : "", pts = Math.max(0, r.missionPt || 0);
    insert_("roleLogs", [{ id: id_(), roleId: r.id, sid: me.id, date: today, kind: "stamp", data: JSON.stringify({ pts: pts, memo: str_(d.memo, 40) }), at: now_(), termId: tid }]);
    if (pts > 0) addPoints_(me.id, pts, "role", "🏅 임무 완료: " + (r.missionName || r.name) + (d.memo ? " (" + str_(d.memo, 40) + ")" : ""), tid);
    return { message: "🏅 임무 완료! 오늘 " + (n + 1) + "번째" + (pts > 0 ? " · +" + pts + "포인트" : ""), count: n + 1 };
  },
  // 우리 반 역할 : 지원 중이면 역할 정보 + 내 지원, 배정 끝이면 역할별 명단
  roleBoard: function (me) {
    var t = curTerm_(), ph = phase_();
    var roles = rows_("roles").filter(function (r) { return r.active; }).sort(function (a, b) { return a.order - b.order; }).map(roleInfo_);
    var fr = fixedRoleOf_(me.id);
    var out = { phase: ph, term: t ? { title: t.title, startDate: t.startDate, endDate: t.endDate, status: t.status } : null, roles: roles, members: {}, myApp: null, mine: myRoleIds_(me.id), blocked: [], perks: {}, fixedRole: fr ? fr.name : "" };
    rows_("marks").forEach(function (m) {
      if (m.sid !== me.id) return;
      if (m.veryBad) out.blocked.push(m.roleId);   // ⛔ 지원할 수 없어요
      else if (m.score > 0) out.perks[m.roleId] = m.score; // 👍 좋은 소식만 학생에게 보여 줘요
    });
    if (ph === "apply") {
      var a = rows_("apps").filter(function (x) { return x.termId === t.id && x.sid === me.id; })[0];
      out.myApp = a ? [a.c1, a.c2, a.c3] : null;
    } else {
      var st = {};
      rows_("students").forEach(function (s) { st[s.id] = s; });
      rows_("assigns").forEach(function (x) { var s = st[x.sid]; if (s && s.active) (out.members[x.roleId] = out.members[x.roleId] || []).push({ num: s.num, name: s.name, me: s.id === me.id }); });
      Object.keys(out.members).forEach(function (k) { out.members[k].sort(function (a, b) { return a.num - b.num; }); });
    }
    return out;
  },
  roleApply: function (me, d) {
    var t = curTerm_();
    if (phase_() !== "apply" || !t || t.status !== "apply") throw UErr("CLOSED", "지금은 역할 지원 기간이 아니에요.");
    var fr = fixedRoleOf_(me.id);
    if (fr) throw UErr("FIXED", "선생님이 '" + fr.name + "' 역할로 미리 정해 두었어요. 지원하지 않아도 돼요.");
    var ok = rows_("roles").filter(function (r) { return r.active; }).map(function (r) { return r.id; });
    var c = [d.c1, d.c2, d.c3].map(function (x) { return ok.indexOf(String(x || "")) >= 0 ? String(x) : ""; });
    need_(c[0], "1지망 역할을 골라 주세요.");
    need_(!(c[1] && c[1] === c[0]) && !(c[2] && (c[2] === c[0] || c[2] === c[1])), "같은 역할을 두 번 고를 수 없어요.");
    if (!c[1]) c[2] = "";
    c.forEach(function (rid) { var m = rid && mark_(me.id, rid); if (m && m.veryBad) throw UErr("BLOCKED", "'" + role_(rid).name + "' 역할은 지금 지원할 수 없어요."); });
    var a = rows_("apps").filter(function (x) { return x.termId === t.id && x.sid === me.id; })[0];
    if (a) { a.c1 = c[0]; a.c2 = c[1]; a.c3 = c[2]; a.at = now_(); save_("apps", a); }
    else insert_("apps", [{ termId: t.id, sid: me.id, c1: c[0], c2: c[1], c3: c[2], at: now_() }]);
    return { message: "지원했어요! 배정이 끝나면 알려 줄게요." };
  },
  notesList: function (me) { return rows_("notes").filter(function (n) { return n.sid === me.id; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 60).map(clean_); },
  notesRead: function (me) { rows_("notes").forEach(function (n) { if (n.sid === me.id && !n.read) { n.read = true; save_("notes", n); } }); return true; },
  // 🪑 자리 배치 보기 : 선생님이 게시한 자리표 + 자리 고르기 시간
  seatBoard: function (me) {
    var st = {};
    rows_("students").forEach(function (s) { st[s.id] = s; });
    var nm = function (sid) { var s = st[sid]; return s && s.active ? { num: s.num, name: s.name, me: sid === me.id } : null; };
    var pub = blobGet_("seatLive", "pub"), pick = blobGet_("seatLive", "pick"), out = { pub: null, pick: null, tickets: tickets_(me.id), gender: me.gender || "" };
    if (pub) {
      var seats = {};
      Object.keys(pub.seats || {}).forEach(function (k) { var v = nm(pub.seats[k]); if (v) seats[k] = v; });
      out.pub = { title: pub.title, mode: pub.mode, kind: pub.kind, grid: pub.grid, groups: pub.groups, tables: pub.tables, seats: seats, at: pub.at };
    }
    if (pick && pick.open) {
      var taken = {}, mine = "";
      Object.keys(pick.fixed || {}).forEach(function (k) { taken[k] = { lock: true }; });
      Object.keys(pick.picks || {}).forEach(function (k) { var v = nm(pick.picks[k]); taken[k] = v || { lock: true }; if (pick.picks[k] === me.id) mine = k; });
      out.pick = { id: pick.id, title: pick.title, kind: pick.kind, grid: pick.grid, groups: pick.groups, tables: pick.tables,
                   colGender: pick.genderMode === "column" ? pick.colGender || {} : {}, taken: taken, mine: mine };
    }
    return out;
  },
  seatPick: function (me, d) {
    var pick = blobGet_("seatLive", "pick");
    if (!pick || !pick.open) throw UErr("CLOSED", "지금은 자리 고르기 시간이 아니에요.");
    if (!(pick.students || []).length || pick.students.indexOf(me.id) < 0) throw UErr("NOT_IN", "이번 자리 고르기에 들어 있지 않아요.");
    var key = String(d.key || "");
    if (!seatKeyOk_(pick.grid, key)) throw UErr("BAD", "고를 수 없는 자리예요.");
    pick.picks = pick.picks || {};
    for (var k in pick.picks) if (pick.picks[k] === me.id) throw UErr("DONE", "이미 자리를 골랐어요.");
    if ((pick.fixed || {})[key] || pick.picks[key]) throw UErr("TAKEN", "앗, 그 자리는 이미 주인이 있어요. 다른 자리를 골라 주세요.");
    if ((pick.fixed || {}) && Object.keys(pick.fixed).some(function (x) { return pick.fixed[x] === me.id; })) throw UErr("FIXED", "내 자리는 이미 정해져 있어요.");
    var col = key.split("-")[1], want = pick.genderMode === "column" ? (pick.colGender || {})[col] : "";
    var g = me.gender === "M" ? "남" : me.gender === "F" ? "여" : "";
    if (want && g && want !== g) throw UErr("GENDER", "이 줄은 " + want + "학생 자리예요.");
    var n = tickets_(me.id);
    if (n < 1) throw UErr("NO_TICKET", "자리 선택권이 있어야 고를 수 있어요.");
    pick.picks[key] = me.id;
    blobPut_("seatLive", "pick", pick);
    setTickets_(me.id, n - 1);
    return { message: "🎉 자리를 골랐어요!", key: key, tickets: n - 1 };
  },
  seatUnpick: function (me) { // 마감 전이면 다시 고를 수 있어요 (선택권 돌려받기)
    var pick = blobGet_("seatLive", "pick");
    if (!pick || !pick.open) throw UErr("CLOSED", "지금은 자리 고르기 시간이 아니에요.");
    var key = Object.keys(pick.picks || {}).filter(function (k) { return pick.picks[k] === me.id; })[0];
    if (!key) throw UErr("NONE", "고른 자리가 없어요.");
    delete pick.picks[key];
    blobPut_("seatLive", "pick", pick);
    setTickets_(me.id, tickets_(me.id) + 1);
    return { message: "선택을 취소했어요. 선택권을 돌려받았어요.", tickets: tickets_(me.id) };
  },
  myLedger: function (me) {
    return rows_("ledger").filter(function (l) { return l.sid === me.id; }).map(clean_).sort(function (a, b) { return b.at - a.at; }).slice(0, 300);
  },
  updateProfile: function (me, d) {
    var st = settingsPublic_();
    if (d.name != null && String(d.name).trim() !== me.name) {
      need_(st.allowNameChange || !me.name, "이름은 처음 한 번만 정할 수 있어요. 바꾸려면 선생님께 말씀드려요.");
      var name = str_(d.name, 10);
      need_(name.length >= 1, "이름을 적어 주세요.");
      me.name = name;
    }
    if (d.num != null && int_(d.num, -1) !== me.num) {
      need_(st.allowNumChange, "지금은 번호를 바꿀 수 없어요. 선생님께 말씀드려요.");
      var num = int_(d.num, -1);
      need_(num >= 1 && num <= 99, "번호는 1~99 사이로 적어 주세요.");
      if (rows_("students").some(function (s) { return s.num === num && s.id !== me.id; })) throw UErr("DUP_NUM", num + "번은 이미 다른 친구가 쓰고 있어요.");
      me.num = num;
    }
    // 성별 : 비어 있을 때 처음 한 번만 (그다음은 선생님만)
    if (d.gender != null && gender_(d.gender) && gender_(d.gender) !== me.gender) {
      need_(!me.gender, "성별은 처음 한 번만 정할 수 있어요. 바꾸려면 선생님께 말씀드려요.");
      me.gender = gender_(d.gender);
      if (!d.avatar) me.avatar = me.gender === "F" ? "girl" : "boy";
    }
    if (d.avatar === "boy" || d.avatar === "girl") me.avatar = d.avatar;
    save_("students", me);
    return { num: me.num, name: me.name, avatar: me.avatar, gender: me.gender || "" };
  },
  changePw: function (me, d) {
    if (me.pwHash !== pwHash_(me.id, String(d.oldPw || ""))) throw UErr("BAD_PW", "지금 비밀번호가 맞지 않아요.");
    var p = String(d.newPw || "");
    need_(/^[A-Za-z0-9]{4,12}$/.test(p), "새 비밀번호는 영어·숫자 4~12자로 정해 주세요.");
    need_(p !== DEFAULT_PW, "0000이 아닌 비밀번호로 정해 주세요.");
    me.pwHash = pwHash_(me.id, p);
    save_("students", me);
    return { token: studentToken_(me) };
  },
  contribute: function (me, d) {
    var ev = rows_("events").filter(function (e) { return e.id === d.eventId; })[0];
    if (!ev || ev.status !== "open") throw UErr("CLOSED", "지금은 참여할 수 없는 이벤트예요.");
    if (ev.startAt && now_() < ev.startAt) throw UErr("NOT_YET", "아직 시작하지 않은 이벤트예요.");
    var amount = int_(d.amount, 0);
    need_(amount >= 1, "1 이상 적어 주세요.");
    var total = eventTotal_(ev.id), left = ev.goal - total;
    if (left <= 0) throw UErr("FULL", "이미 목표를 다 채웠어요!");
    if (amount > left) throw UErr("TOO_MUCH", "목표까지 " + left + "만 남았어요. " + left + " 이하로 적어 주세요.");
    if (ev.perMax > 0) {
      var mine = rows_("contribs").filter(function (c) { return c.eventId === ev.id && c.sid === me.id && !c.refunded; }).reduce(function (s, c) { return s + c.amount; }, 0);
      if (mine + amount > ev.perMax) throw UErr("PER_MAX", "한 사람은 " + ev.perMax + "까지 낼 수 있어요. (지금까지 " + mine + ")");
    }
    if (balance_(me.id) < amount) throw UErr("NOT_ENOUGH", "포인트가 부족해요.");
    addPoints_(me.id, -amount, "event", "이벤트 참여: " + ev.title, ev.id);
    insert_("contribs", [{ id: id_(), eventId: ev.id, sid: me.id, amount: amount, refunded: false, at: now_() }]);
    var done = total + amount >= ev.goal;
    if (done) { ev.status = "success"; ev.closedAt = now_(); save_("events", ev); }
    return { message: done ? "🎉 목표 달성! 우리 반이 해냈어요!" : "💖 " + amount + " 보냈어요! (" + (total + amount) + "/" + ev.goal + ")", success: done };
  },
  musicRequest: function (me, d) {
    var st = settingsPublic_();
    need_(st.musicOpen, "지금은 음악 편지 신청을 받지 않아요.");
    need_(me.name, "먼저 '내 정보'에서 이름을 정해 주세요.");
    var title = str_(d.title, 60), story = str_(d.story, 500), vid = String(d.videoId || "");
    need_(title, "신청곡 제목을 적어 주세요.");
    need_(/^[A-Za-z0-9_-]{11}$/.test(vid), "유튜브 주소를 다시 확인해 주세요.");
    need_(story, "사연을 적어 주세요.");
    // 재생 시간 고르기 : 기본 신청비 + (고른 분 × 1분당 포인트)
    var minutes = 0, cost = st.musicPrice;
    if (st.musicPerMin > 0) {
      minutes = int_(d.minutes, 0);
      need_(minutes >= 1 && minutes <= st.musicMaxMin, "재생 시간을 1~" + st.musicMaxMin + "분 중에서 골라 주세요.");
      cost = st.musicPrice + minutes * st.musicPerMin;
    }
    if (cost > 0 && balance_(me.id) < cost) throw UErr("NOT_ENOUGH", "포인트가 부족해요. (" + cost + " 필요)");
    var id = id_();
    if (cost > 0) addPoints_(me.id, -cost, "music", "음악 편지 신청: " + title + (minutes ? " (" + minutes + "분)" : ""), id);
    insert_("music", [{ id: id, sid: me.id, name: me.name, title: title, url: str_(d.url, 300), videoId: vid, story: story, status: "pending",
                        played: false, playedAt: null, paid: cost, createdAt: now_(), minutes: minutes }]);
    return { message: "💌 편지를 보냈어요! 선생님이 확인하면 뽑기 상자에 들어가요." };
  }
};

/* =====================================================================
   선생님 기능
   ===================================================================== */
var TEA_READ = { rerollList: 1, presentLoad: 1, tState: 1, seatInit: 1, seatHistList: 1, seatHistGet: 1, seatPickGet: 1, seatBackupList: 1, seatBackupRestore: 1 }; // 읽기만 : 자물쇠 없이 빠르게
var TEA = {
  // 선생님 화면 자료 : 처음엔 전부, 그다음부터는 바뀐 표에 해당하는 것만 (tv 비교)
  tState: function (d) {
    var v = version_();
    if (d.since === v) return { unchanged: true, version: v };
    var PARTS = {
      settings: ["settings"], students: ["students"], balances: ["ledger"], ledger: ["ledger"], events: ["events", "contribs"], contribs: ["contribs"],
      music: ["music"], roles: ["roles"], assigns: ["assigns"], roleLogs: ["roleLogs"], devices: ["devices"], terms: ["terms"], apps: ["apps"],
      evals: ["evals"], phase: ["settings"], criteria: ["settings"], marks: ["marks"], seat: ["seatLive", "seatTickets"],
      shopItems: ["shopItems"], shopBuys: ["shopBuys"], rerollLog: ["rerollLog"], ptReqs: ["ptReqs"]
    };
    var tabs = {}, tv = { k: tvLoad_().k, t: {} };
    Object.keys(PARTS).forEach(function (k) { PARTS[k].forEach(function (n) { tabs[n] = 1; }); });
    Object.keys(tabs).forEach(function (n) { tv.t[n] = tver_(n); });
    var old = d.tv && d.tv.k === tv.k ? d.tv.t || {} : null;
    var need = function (k) { return !old || PARTS[k].some(function (n) { return !tv.t[n] || old[n] !== tv.t[n]; }); };
    var out = { version: v, tv: tv, partial: !!old };
    var make = {
      settings: function () { return settingsPublic_(); },
      students: function () { return rows_("students").map(function (s) { var c = clean_(s); c.mustChange = s.pwHash === pwHash_(s.id, DEFAULT_PW); return c; }); },
      balances: function () { var bal = {}; rows_("ledger").forEach(function (l) { bal[l.sid] = (bal[l.sid] || 0) + (l.amount || 0); }); return bal; },
      ledger: function () { return rows_("ledger").map(clean_); },
      events: function () { return rows_("events").map(function (e) { return eventView_(e); }); },
      contribs: function () { return rows_("contribs").map(clean_); },
      music: function () { return rows_("music").map(clean_); },
      roles: function () { return rows_("roles").map(roleView_); },
      assigns: function () { return rows_("assigns").map(clean_); },
      roleLogs: function () { return rows_("roleLogs").map(clean_); },
      shopItems: function () { return rows_("shopItems").map(clean_).sort(function (a, b) { return a.order - b.order || a.createdAt - b.createdAt; }); },
      shopBuys: function () { return rows_("shopBuys").map(clean_); },
      ptReqs: function () { var now = now_(); return rows_("ptReqs").filter(function (r) { return reqLive_(r, now); }).sort(function (a, b) { return b.at - a.at; }).map(function (r) { var v = reqView_(r); v.ledgerId = r.ledgerId || ""; return v; }); },
      rerollLog: function () { return rows_("rerollLog").map(clean_).sort(function (a, b) { return b.at - a.at; }).slice(0, 300); },
      devices: function () { return rows_("devices").map(clean_); },
      terms: function () { return rows_("terms").map(clean_); },
      apps: function () { return rows_("apps").map(clean_); },
      evals: function () { return rows_("evals").map(clean_); },
      phase: function () { return phase_(); },
      criteria: function () { return criteria_(); },
      marks: function () { return rows_("marks").map(clean_); },
      seat: function () { var p = blobGet_("seatLive", "pick"), u = blobGet_("seatLive", "pub");
        return { pick: p ? { open: p.open, title: p.title, picks: p.picks || {}, students: p.students || [], at: p.at } : null, pub: u ? { title: u.title, at: u.at } : null,
                 tickets: rows_("seatTickets").reduce(function (o, t) { o[t.sid] = t.n || 0; return o; }, {}) }; }
    };
    var only = Array.isArray(d.only) ? d.only : null;
    Object.keys(make).forEach(function (k) { if ((!only || only.indexOf(k) >= 0) && need(k)) out[k] = make[k](); });
    if (only) { out.partial = true; delete out.tv; }
    out.dataStats = statsOf_();
    // 시트에서 새로 읽은 표는 캐시에 넣고 → 그 버전으로 알려 줘야 다음에 '바뀐 것만'이 돼요
    if (!_inLock && Object.keys(_miss).length) { populate_(); _miss = {}; Object.keys(tabs).forEach(function (n) { tv.t[n] = tver_(n); }); }
    return out;
  },
  // 시트를 손으로 고쳤을 때 : 캐시를 비우고 시트에서 다시 읽기
  cacheReset: function () { cacheReset_(); return true; },

  /* ----- 학생 계정 ----- */
  accountsCreate: function (d) {
    var list = rows_("students"), made = [], skipped = [], named = 0, t = now_();
    var news = [];
    (d.items || []).forEach(function (x) {
      var num = int_(x.num, -1), name = str_(x.name, 10), g = gender_(x.gender);
      if (num < 1 || num > 99) return;
      var s = list.filter(function (y) { return y.num === num; })[0] || news.filter(function (y) { return y.num === num; })[0];
      if (s) {
        if (s._row && (name || g)) {
          if (name) s.name = name;
          if (g) { s.gender = g; s.avatar = g === "F" ? "girl" : "boy"; }
          save_("students", s); named++;
        } else skipped.push(num);
        return;
      }
      var id = id_() + num;
      news.push({ id: id, num: num, name: name, pwHash: pwHash_(id, DEFAULT_PW), active: true, createdAt: t, lastLogin: null, avatar: g === "F" ? "girl" : "boy", gender: g });
      made.push(num);
    });
    insert_("students", news);
    return { made: made, skipped: skipped, named: named };
  },
  studentUpdate: function (d) {
    var s = student_(d.id);
    if (!s) throw UErr("BAD", "없는 학생이에요.");
    if (d.num != null) {
      var num = int_(d.num, -1);
      need_(num >= 1 && num <= 99, "번호는 1~99예요.");
      if (rows_("students").some(function (x) { return x.num === num && x.id !== s.id; })) throw UErr("DUP_NUM", num + "번은 이미 있어요.");
      s.num = num;
    }
    if (d.name != null) s.name = str_(d.name, 10);
    if (d.active != null) s.active = !!d.active;
    if (d.avatar === "boy" || d.avatar === "girl") s.avatar = d.avatar;
    if (d.gender != null) { s.gender = gender_(d.gender); if (s.gender) s.avatar = s.gender === "F" ? "girl" : "boy"; }
    save_("students", s);
    return true;
  },
  studentsSetGender: function (d) {
    var g = gender_(d.gender), n = 0;
    (d.ids || []).forEach(function (id) { var s = student_(id); if (s) { s.gender = g; if (g) s.avatar = g === "F" ? "girl" : "boy"; save_("students", s); n++; } });
    return { count: n };
  },
  studentResetPw: function (d) {
    var s = student_(d.id);
    if (!s) throw UErr("BAD", "없는 학생이에요.");
    s.pwHash = pwHash_(s.id, DEFAULT_PW);
    save_("students", s);
    clearFail_("login:" + s.num);
    return true;
  },
  studentDelete: function (d) {
    var s = student_(d.id);
    if (!s) throw UErr("BAD", "없는 학생이에요.");
    rewrite_("students", rows_("students").filter(function (x) { return x.id !== s.id; }));
    return true;
  },

  /* ----- 포인트 ----- */
  pointsGive: function (d) {
    var amount = int_(d.amount, 0), reason = str_(d.reason, 40) || "선생님 지급", out = [];
    need_(amount >= 1 && amount <= 10000, "지급할 포인트를 확인해 주세요.");
    (d.ids || []).forEach(function (id) {
      var s = student_(id);
      if (!s) return;
      addPoints_(id, amount, "give", reason, "");
      out.push(s.num);
    });
    need_(out.length, "학생을 골라 주세요.");
    return { count: out.length };
  },
  pointsTake: function (d) {
    var amount = int_(d.amount, 0), reason = str_(d.reason, 40) || "선생님 회수", done = [], short = [];
    need_(amount >= 1 && amount <= 10000, "회수할 포인트를 확인해 주세요.");
    (d.ids || []).forEach(function (id) {
      var s = student_(id);
      if (!s) return;
      var bal = balance_(id);
      if (bal < amount && !d.allowNegative) { short.push(s.num + "번(" + bal + ")"); return; }
      addPoints_(id, -amount, "take", reason, "");
      done.push(s.num);
    });
    return { count: done.length, short: short };
  },
  // 가진 포인트 모두 회수 (고른 학생 또는 모두)
  pointsTakeAll: function (d) {
    var reason = str_(d.reason, 40) || "포인트 모두 회수", bal = {}, n = 0, total = 0;
    rows_("ledger").forEach(function (x) { bal[x.sid] = (bal[x.sid] || 0) + (x.amount || 0); });
    var ids = d.all ? rows_("students").filter(function (s) { return s.active; }).map(function (s) { return s.id; }) : (d.ids || []).map(String);
    need_(ids.length, "학생을 골라 주세요.");
    ids.forEach(function (id) {
      if (!student_(id) || !(bal[id] > 0)) return;
      addPoints_(id, -bal[id], "take", reason, "");
      n++; total += bal[id];
    });
    return { count: n, total: total };
  },
  // 🙋 학생 포인트 신청 승인(ok) / 거절(no) : 고른 것만 또는 모두
  ptReqDecide: function (d) {
    var ok = !!d.ok, want = {}, now = now_(), n = 0, total = 0, pt = settingsPublic_().pointName;
    (d.ids || []).forEach(function (id) { want[String(id)] = 1; });
    var rows = rows_("ptReqs").filter(function (r) { return r.status === "pending" && (d.all || want[r.id]); });
    need_(rows.length, "확인할 신청을 골라 주세요.");
    batch_(function () {
      rows.forEach(function (r) {
        if (!student_(r.sid)) return;
        if (ok) {
          var l = addPoints_(r.sid, r.amount, "give", "🙋 신청 승인: " + r.reason, r.id);
          r.status = "ok"; r.ledgerId = l.id; total += r.amount;
          note_(r.sid, "✅ 포인트 신청이 승인됐어요! " + r.reason + " +" + r.amount + " " + pt, "req");
        } else {
          r.status = "no";
          note_(r.sid, "🙅 포인트 신청이 거절됐어요: " + r.reason, "req");
        }
        r.doneAt = now; save_("ptReqs", r); n++;
      });
    });
    return { count: n, total: total };
  },
  // 승인한 신청 되돌리기 : 준 포인트를 회수해요 (기록은 '되돌림'으로 남아요)
  ptReqUndo: function (d) {
    var r = rows_("ptReqs").filter(function (x) { return x.id === d.id; })[0];
    need_(r, "없는 신청이에요.");
    if (r.status === "no") { r.status = "pending"; r.doneAt = 0; save_("ptReqs", r); return { pending: true }; } // 거절 취소 → 다시 대기
    need_(r.status === "ok", "승인한 신청만 되돌릴 수 있어요.");
    var l = rows_("ledger").filter(function (x) { return x.id === r.ledgerId; })[0];
    if (l && !l.undone) {
      l.undone = true; save_("ledger", l);
      addPoints_(r.sid, -r.amount, "undo", "되돌리기: 🙋 신청 승인 " + r.reason, l.id); // (이미 썼으면 마이너스가 될 수 있어요)
    }
    r.status = "undone"; r.doneAt = now_(); save_("ptReqs", r);
    note_(r.sid, "↩️ 선생님이 포인트 신청 승인을 되돌렸어요: " + r.reason + " -" + r.amount, "req");
    return { ok: true, negative: balance_(r.sid) < 0 };
  },
  ledgerUndo: function (d) {
    var l = rows_("ledger").filter(function (x) { return x.id === d.id; })[0];
    if (!l) throw UErr("BAD", "없는 기록이에요.");
    if (l.undone) throw UErr("BAD", "이미 되돌린 기록이에요.");
    if (["give", "take"].indexOf(l.kind) < 0) throw UErr("BAD", "선생님이 주거나 회수한 기록만 되돌릴 수 있어요. (이벤트·음악은 그 화면에서 처리해요)");
    if (l.amount > 0 && balance_(l.sid) < l.amount && !d.force) throw UErr("NEGATIVE", "학생이 이미 포인트를 써서 되돌리면 마이너스가 돼요.");
    l.undone = true; save_("ledger", l);
    addPoints_(l.sid, -l.amount, "undo", "되돌리기: " + l.reason, l.id);
    return true;
  },

  /* ----- 이벤트 ----- */
  eventSave: function (d) {
    var x = d.event || {}, title = str_(x.title, 30);
    need_(title, "이벤트 이름을 적어 주세요.");
    var goal = int_(x.goal, 0);
    need_(goal >= 1, "목표 포인트를 적어 주세요.");
    var fields = { title: title, desc: str_(x.desc, 120), reward: str_(x.reward, 60), goal: goal, perMax: Math.max(0, int_(x.perMax, 0)),
                   startAt: x.startAt || null, endAt: x.endAt || null };
    var ev = x.id ? rows_("events").filter(function (e) { return e.id === x.id; })[0] : null;
    if (ev) {
      need_(ev.status === "open", "끝난 이벤트는 고칠 수 없어요.");
      var tot = eventTotal_(ev.id);
      need_(goal >= tot, "지금까지 모인 " + tot + "보다 작게 할 수 없어요.");
      Object.assign(ev, fields);
      if (tot >= ev.goal) { ev.status = "success"; ev.closedAt = now_(); }
      save_("events", ev);
      return { id: ev.id };
    }
    var id = id_();
    insert_("events", [Object.assign({ id: id, status: "open", createdAt: now_(), closedAt: null }, fields)]);
    return { id: id };
  },
  eventClose: function (d) {
    var ev = rows_("events").filter(function (e) { return e.id === d.id; })[0];
    if (!ev) throw UErr("BAD", "없는 이벤트예요.");
    if (ev.status !== "open") throw UErr("BAD", "이미 끝난 이벤트예요.");
    if (d.as === "success") {
      ev.status = "success"; ev.closedAt = now_(); save_("events", ev);
      return { refunds: 0, points: 0 };
    }
    return refundEvent_(ev, d.as === "failed" ? "failed" : "canceled", d.as === "failed" ? "실패" : "취소");
  },
  // 성공한 이벤트를 학생 화면 양옆에 게시 (기본 7일) / 게시 내리기
  eventPost: function (d) {
    var e = rows_("events").filter(function (x) { return x.id === d.id; })[0];
    need_(e, "없는 이벤트예요.");
    if (d.on) {
      need_(e.status === "success", "성공한 이벤트만 게시할 수 있어요.");
      e.postedAt = now_(); e.postUntil = now_() + Math.max(1, Math.min(30, int_(d.days, 7))) * 864e5;
    } else { e.postUntil = now_() - 1; }
    save_("events", e);
    return true;
  },
  eventDelete: function (d) {
    var ev = rows_("events").filter(function (e) { return e.id === d.id; })[0];
    if (!ev) throw UErr("BAD", "없는 이벤트예요.");
    need_(ev.status !== "open" || eventTotal_(ev.id) === 0, "포인트가 모인 이벤트는 먼저 취소(환불)해 주세요.");
    rewrite_("events", rows_("events").filter(function (e) { return e.id !== ev.id; }));
    return true;
  },

  /* ----- 음악 편지 ----- */
  musicSet: function (d) {
    var m = rows_("music").filter(function (x) { return x.id === d.id; })[0];
    if (!m) throw UErr("BAD", "없는 신청이에요.");
    if (d.status) {
      need_(["pending", "approved", "rejected"].indexOf(d.status) >= 0, "상태를 확인해 주세요.");
      if (d.status === "rejected" && m.status !== "rejected" && m.paid > 0) addPoints_(m.sid, m.paid, "refund", "음악 편지 거절 환불: " + m.title, m.id);
      if (m.status === "rejected" && d.status !== "rejected" && m.paid > 0) addPoints_(m.sid, -m.paid, "music", "음악 편지 다시 승인: " + m.title, m.id);
      m.status = d.status;
    }
    if (d.played != null) { m.played = !!d.played; m.playedAt = m.played ? now_() : null; }
    if (d.note != null) m.note = str_(d.note, 80);
    save_("music", m);
    return true;
  },
  musicBulk: function (d) {
    need_(["pending", "approved", "rejected"].indexOf(d.status) >= 0, "상태를 확인해 주세요.");
    var ids = (d.ids || []).map(String), n = 0;
    ids.forEach(function (id) { var m = rows_("music").filter(function (x) { return x.id === id; })[0]; if (m && m.status !== d.status) { TEA.musicSet({ id: id, status: d.status }); n++; } });
    return { count: n };
  },
  // 신청곡 삭제 : 한 곡(id) · 여러 곡(ids) · 들은 곡 모두(played)
  musicDelete: function (d) {
    var ids = {}; (d.ids || (d.id ? [d.id] : [])).forEach(function (x) { ids[String(x)] = 1; });
    var before = rows_("music").length;
    rewrite_("music", rows_("music").filter(function (m) { return !(ids[m.id] || (d.played && m.played)); }));
    return { count: before - rows_("music").length };
  },
  musicResetPlayed: function () {
    rows_("music").forEach(function (m) { if (m.played) { m.played = false; m.playedAt = null; save_("music", m); } });
    return true;
  },

  /* ----- 1인 1역할 ----- */
  roleEdit: function (d) {
    var x = d.role || {}, name = str_(x.name, 12);
    need_(name, "역할 이름을 적어 주세요.");
    var tl = (Array.isArray(x.tools) ? x.tools : String(x.tool || "").split(",")).filter(function (t, k, a) { return TOOLS_.indexOf(t) >= 0 && a.indexOf(t) === k; });
    need_(tl.length, "관리 기능을 하나 이상 골라 주세요.");
    var tool = tl.join(","), has = function (t) { return tl.indexOf(t) >= 0; };
    var slots = Math.max(1, Math.min(10, int_(x.slots, 1)));
    var male = x.male === "" || x.male == null ? -1 : int_(x.male, -1), female = x.female === "" || x.female == null ? -1 : int_(x.female, -1);
    need_((male < 0 ? 0 : male) + (female < 0 ? 0 : female) <= slots, "남·여 인원의 합이 관리 인원보다 많아요.");
    var items = (Array.isArray(x.items) ? x.items : String(x.items || "").split("\n")).map(function (t) { return str_(t, 40); }).filter(String).slice(0, 20);
    if (has("tasks")) need_(items.length, "할 일을 한 줄에 하나씩 적어 주세요.");
    if (x.rule != null) x.rule = String(x.rule).replace(/\r/g, "");
    var fields = { name: name, icon: str_(x.icon, 12) || "star", tool: tool, label: str_(x.label, 10) || name, items: JSON.stringify(items),
                   devices: has("device") ? Math.max(1, Math.min(60, int_(x.devices, 28))) : 0, slots: slots, male: male, female: female,
                   desc: str_(x.desc, 60), active: x.active !== false };
    if (x.basePt != null) fields.basePt = Math.max(0, Math.min(999, int_(x.basePt, 0)));
    if (x.dailyPt != null) fields.dailyPt = Math.max(0, Math.min(99, int_(x.dailyPt, 0)));
    if (x.rule != null) fields.rule = str_(x.rule, 300);
    if (x.signWhen != null) fields.signWhen = str_(x.signWhen, 12);
    if (x.missionName != null) fields.missionName = str_(x.missionName, 30);
    if (x.missionPt != null) fields.missionPt = Math.max(0, Math.min(99, int_(x.missionPt, 1)));
    if (x.missionMax != null) fields.missionMax = Math.max(0, Math.min(50, int_(x.missionMax, 0)));
    if (x.roster != null) {
      var ok = rows_("students").map(function (s) { return s.id; });
      var ro = (Array.isArray(x.roster) ? x.roster : []).map(String).filter(function (id) { return ok.indexOf(id) >= 0; });
      fields.roster = !ro.length ? "" : JSON.stringify(ro);
    }
    var r = x.id ? role_(x.id) : null;
    if (r) { Object.assign(r, fields); save_("roles", r); }
    else { r = Object.assign({ id: id_(), order: rows_("roles").length + 1 }, fields); insert_("roles", [r]); }
    ensureDevices_(r);
    return { id: r.id };
  },
  rolesSeed: function () { return { added: seedRoles_() }; },
  roleDelete: function (d) {
    need_(role_(d.id), "없는 역할이에요.");
    rewrite_("roles", rows_("roles").filter(function (r) { return r.id !== d.id; }));
    rewrite_("assigns", rows_("assigns").filter(function (a) { return a.roleId !== d.id; }));
    rewrite_("devices", rows_("devices").filter(function (x) { return x.roleId !== d.id; }));
    return true;
  },
  assignSet: function (d) {
    need_(phase_() !== "apply", "지금은 역할 지원을 받는 중이에요. '배정하기'를 먼저 눌러 주세요.");
    var r = role_(d.roleId);
    need_(r, "없는 역할이에요.");
    var sids = (d.sids || []).map(String).filter(function (id) { return student_(id); });
    // 1인 1역할 : 고른 학생은 다른 역할에서 빠져요
    var keep = rows_("assigns").filter(function (a) { return a.roleId !== r.id && sids.indexOf(a.sid) < 0; });
    sids.forEach(function (id) { keep.push({ roleId: r.id, sid: id, at: now_() }); });
    rewrite_("assigns", keep);
    ensureActiveTerm_();
    return true;
  },
  // 성비·인원에 맞춰 무작위 배정 (바로 전에 하던 역할은 되도록 피해요)
  assignRandom: function () {
    need_(phase_() !== "apply", "지금은 역할 지원을 받는 중이에요. '배정하기'를 먼저 눌러 주세요.");
    var roles = rows_("roles").filter(function (r) { return r.active; });
    var studs = rows_("students").filter(function (s) { return s.active; });
    var prev = {};
    rows_("assigns").forEach(function (a) { prev[a.sid] = a.roleId; });
    var best = null, bestScore = -1;
    for (var k = 0; k < 120; k++) {
      var pool = studs.slice(); shuffle_(pool);
      var used = {}, pairs = [], score = 0, short = [];
      var take = function (roleId, g) {
        var cand = pool.filter(function (s) { return !used[s.id] && (!g || s.gender === g); });
        var pick = cand.filter(function (s) { return prev[s.id] !== roleId; })[0] || cand[0];
        if (!pick) return false;
        used[pick.id] = 1; pairs.push([roleId, pick.id]); if (prev[pick.id] !== roleId) score++;
        return true;
      };
      roles.forEach(function (r) {
        for (var i = 0; i < Math.max(0, r.male); i++) if (!take(r.id, "M")) short.push(r.name + " 남");
        for (var j = 0; j < Math.max(0, r.female); j++) if (!take(r.id, "F")) short.push(r.name + " 여");
      });
      roles.forEach(function (r) {
        var rest = r.slots - Math.max(0, r.male) - Math.max(0, r.female);
        for (var i = 0; i < rest; i++) if (!take(r.id, "")) short.push(r.name);
      });
      var sc = score - short.length * 100;
      if (sc > bestScore || best === null) { best = { pairs: pairs, short: short }; bestScore = sc; }
      if (!short.length && score === pairs.length) break;
    }
    rewrite_("assigns", best.pairs.map(function (p) { return { roleId: p[0], sid: p[1], at: now_() }; }));
    ensureActiveTerm_();
    return { assigned: best.pairs.length, short: best.short, students: studs.length };
  },
  assignClear: function () { rewrite_("assigns", []); return true; },
  roleLogDelete: function (d) { rewrite_("roleLogs", rows_("roleLogs").filter(function (l) { return l.id !== d.id; })); return true; },

  /* ----- 역할 배정 관리 ----- */
  rolePoints: function (d) { // 역할마다 기본 포인트 · 완료 포인트 · 포인트 규칙
    (d.list || []).forEach(function (x) {
      var r = role_(x.id);
      if (!r) return;
      if (x.basePt != null) r.basePt = Math.max(0, Math.min(999, int_(x.basePt, 0)));
      if (x.dailyPt != null) r.dailyPt = Math.max(0, Math.min(99, int_(x.dailyPt, 0)));
      if (x.missionPt != null) r.missionPt = Math.max(0, Math.min(99, int_(x.missionPt, 0)));
      if (x.rule != null) r.rule = str_(String(x.rule).replace(/\r/g, ""), 300);
      save_("roles", r);
    });
    return true;
  },
  criteriaSave: function (d) {
    var list = (d.criteria || []).map(function (c) { return { name: str_(c.name, 30), max: Math.max(1, Math.min(100, int_(c.max, 5))) }; }).filter(function (c) { return c.name; }).slice(0, 8);
    setSetting_("roleCriteria", JSON.stringify(list));
    return true;
  },
  // 역할배정 시작하기 : 하던 역할이 있으면 먼저 끝내고(기본 포인트 지급) → 지원 받기 시작
  termStart: function (d) {
    need_(phase_() !== "apply", "이미 역할 지원을 받고 있어요.");
    var cur = curTerm_(), paid = [];
    if (cur || rows_("assigns").length) paid = batch_(function () { return finishTerm_(ensureActiveTerm_() || cur, d.base, d.marks); });
    var t = { id: id_(), title: str_(d.title, 30) || dayStr_() + " 역할", status: "apply", startDate: /^\d{4}-\d{2}-\d{2}$/.test(d.startDate || "") ? d.startDate : "",
              endDate: /^\d{4}-\d{2}-\d{2}$/.test(d.endDate || "") ? d.endDate : "", createdAt: now_(), assignedAt: null, closedAt: null, result: "" };
    insert_("terms", [t]);
    setSetting_("rolePhase", "apply");
    batch_(function () { rows_("students").filter(function (s) { return s.active; }).forEach(function (s) { note_(s.id, "📢 역할 지원이 시작됐어요! '역할 지원하기'에서 1~3지망을 골라 주세요.", "apply"); }); });
    return { paid: paid, termId: t.id };
  },
  termUpdate: function (d) {
    var t = curTerm_();
    need_(t, "진행 중인 역할 기간이 없어요.");
    if (d.title != null) t.title = str_(d.title, 30) || t.title;
    if (d.startDate != null) t.startDate = /^\d{4}-\d{2}-\d{2}$/.test(d.startDate) ? d.startDate : "";
    if (d.endDate != null) t.endDate = /^\d{4}-\d{2}-\d{2}$/.test(d.endDate) ? d.endDate : "";
    save_("terms", t);
    return true;
  },
  termCancel: function () { // 지원 받기 취소
    var t = curTerm_();
    need_(phase_() === "apply" && t, "지원 받는 중이 아니에요.");
    rewrite_("terms", rows_("terms").filter(function (x) { return x.id !== t.id; }));
    rewrite_("apps", rows_("apps").filter(function (x) { return x.termId !== t.id; }));
    setSetting_("rolePhase", "none");
    return true;
  },
  // 🛒 포인트 장터 (선생님)
  shopSave: function (d) {
    var x = d.item || {}, name = str_(x.name, 30);
    need_(name, "품목 이름을 적어 주세요.");
    var it = x.id ? rows_("shopItems").filter(function (r) { return r.id === x.id; })[0] : null;
    var f = { name: name, desc: str_(x.desc, 80), price: Math.max(0, Math.min(9999, int_(x.price, 0))),
              stock: x.stock == null || x.stock === "" || int_(x.stock, -1) < 0 ? -1 : Math.min(9999, int_(x.stock, 0)), active: x.active !== false };
    if (x.kind != null) f.kind = x.kind === "reroll" ? "reroll" : "";
    if (x.img != null && x.img !== "") need_(imgOk_(x.img), "그림이 너무 크거나 올바르지 않아요.");
    if (!it) { it = Object.assign({ id: id_(), order: rows_("shopItems").length, imgV: 0, createdAt: now_() }, f); insert_("shopItems", [it]); }
    else { Object.keys(f).forEach(function (k) { it[k] = f[k]; }); }
    if (x.img === "") { blobDel_("shopImg", it.id); it.imgV = 0; }
    else if (x.img) { blobPut_("shopImg", it.id, { d: x.img }); it.imgV = now_(); }
    save_("shopItems", it);
    return { id: it.id };
  },
  shopDelete: function (d) {
    rewrite_("shopItems", rows_("shopItems").filter(function (r) { return r.id !== d.id; }));
    blobDel_("shopImg", String(d.id));
    return true;
  },
  shopOrder: function (d) {
    (d.ids || []).forEach(function (id, i) { var it = rows_("shopItems").filter(function (r) { return r.id === id; })[0]; if (it) { it.order = i; save_("shopItems", it); } });
    return true;
  },
  // 건네줬어요 (여러 개 한꺼번에) · 되돌리기
  shopGive: function (d) {
    var n = 0, on = d.undo ? "own" : "given";
    var rr = rerollIds_();
    (d.ids || []).forEach(function (id) { var b = rows_("shopBuys").filter(function (r) { return r.id === id; })[0]; if (b && !rr[b.itemId] && b.status !== "refunded" && b.status !== on) { b.status = on; b.givenAt = d.undo ? null : now_(); save_("shopBuys", b); n++; } });
    return { count: n };
  },
  // 환불 : 포인트 돌려주고 수량도 되돌려요
  shopRefund: function (d) {
    var b = rows_("shopBuys").filter(function (r) { return r.id === d.id; })[0];
    need_(b && b.status !== "refunded", "이미 환불했거나 없는 기록이에요.");
    need_(!(b.used > 0), "이미 쓴 뽑기권이 있는 기록이라 환불할 수 없어요.");
    b.status = "refunded"; save_("shopBuys", b);
    if (b.total > 0) addPoints_(b.sid, b.total, "shop", "🛒 장터 환불: " + b.name + " × " + b.qty, b.id);
    var it = rows_("shopItems").filter(function (r) { return r.id === b.itemId; })[0];
    if (it && it.stock >= 0) { it.stock += b.qty; save_("shopItems", it); }
    return true;
  },
  // 🎟 자리 다시 뽑기권 : 가진 학생 목록 (1장 이상인 학생만) + 최근 사용 기록
  rerollList: function () {
    var st = {}; rows_("students").forEach(function (s) { st[s.id] = s; });
    var by = {};
    rerollRows_().forEach(function (b) { var s = st[b.sid]; if (s && s.active) by[b.sid] = (by[b.sid] || 0) + rerollLeft_(b); });
    var list = Object.keys(by).filter(function (sid) { return by[sid] > 0; }).map(function (sid) { return { sid: sid, num: st[sid].num, name: st[sid].name, gender: st[sid].gender || "", n: by[sid] }; })
      .sort(function (a, b) { return a.num - b.num; });
    var ids = rerollIds_();
    return { hasItem: Object.keys(ids).length > 0, list: list,
             log: rows_("rerollLog").sort(function (a, b) { return b.at - a.at; }).slice(0, 30).map(clean_) };
  },
  // 🎟 학생의 자리 다시 뽑기권 1장 쓰기 : 가장 먼저 산 것부터 1장 차감 + 기록 + 학생에게 알림
  rerollUse: function (d) {
    var sid = String(d.sid || "");
    var stu = rows_("students").filter(function (s) { return s.id === sid; })[0];
    need_(stu && stu.active, "없는 학생이에요.");
    var rows = rerollRows_(sid);
    if (!rows.length) throw UErr("NO_TICKET", (stu.name || stu.num + "번") + " 학생은 자리 다시 뽑기권이 없어요.");
    var b = rows[0];
    b.used = (b.used || 0) + 1;
    if (rerollLeft_(b) <= 0) { b.status = "used"; b.givenAt = now_(); }
    save_("shopBuys", b);
    var left = rerollRows_(sid).reduce(function (a, x) { return a + rerollLeft_(x); }, 0);
    var title = str_(d.title, 40);
    insert_("rerollLog", [{ id: id_(), sid: sid, buyId: b.id, left: left, title: title, at: now_() }]);
    note_(sid, "🎟 자리 다시 뽑기권 1장을 썼어요" + (title ? " (" + title + ")" : "") + " · 남은 뽑기권 " + left + "장", "shop");
    return { left: left, name: stu.name, num: stu.num };
  },
  // 🎤 발표 관리 : 뽑기·자발 발표 기록은 한 덩어리로 저장 (학생 이름은 시트 명단에서)
  presentLoad: function () { return { data: blobGet_("blobs", "present") }; },
  presentSave: function (d) {
    need_(d.data && typeof d.data === "object", "저장할 자료가 없어요.");
    var cur = blobGet_("blobs", "present");
    if (cur && cur.__at && d.data.__at && cur.__at > d.data.__at) return { stale: true, data: cur }; // 다른 컴퓨터에서 더 최근에 저장
    blobPut_("blobs", "present", d.data);
    return { ok: true };
  },
  // 쌓인 발표 횟수 × 발표 포인트를 한꺼번에 지급 (랜덤 뽑기 + 자발 발표)
  presentPay: function (d) {
    var data = d.data;
    need_(data && typeof data === "object", "자료가 없어요.");
    var pt = Math.max(0, Math.min(100, int_((data.settings || {}).pt, 1))), un = data.unpaid || {}, n = 0, total = 0, cnt = 0;
    need_(pt > 0, "발표 포인트를 1 이상으로 정해 주세요.");
    batch_(function () {
      Object.keys(un).forEach(function (sid) {
        var x = un[sid] || {}, dr = Math.max(0, int_(x.d, 0)), sf = Math.max(0, int_(x.s, 0)), c = dr + sf;
        if (!c || !student_(sid)) return;
        addPoints_(sid, c * pt, "present", "발표 " + c + "번 (뽑기 " + dr + " · 자발 " + sf + ") × " + pt, "");
        n++; total += c * pt; cnt += c;
      });
    });
    need_(n, "지급할 발표 포인트가 없어요.");
    data.unpaid = {};
    data.payLog = (data.payLog || []).concat([{ at: now_(), n: n, total: total, count: cnt, pt: pt }]).slice(-50);
    data.__at = now_();
    blobPut_("blobs", "present", data);
    return { data: data, count: n, total: total, presents: cnt };
  },
  // 📌 고정 인원 정하기 (지원 전에) : 다른 역할에 고정돼 있던 학생은 옮겨 와요
  roleFixSet: function (d) {
    var r = role_(d.roleId);
    need_(r, "역할을 찾을 수 없어요.");
    var on = {}; rows_("students").forEach(function (s) { if (s.active) on[s.id] = 1; });
    var ids = (d.sids || []).map(String).filter(function (id, k, a) { return on[id] && a.indexOf(id) === k; });
    need_(ids.length <= r.slots, "'" + r.name + "' 역할 인원(" + r.slots + "명)보다 많이 고정할 수 없어요.");
    rows_("roles").forEach(function (x) {
      if (x.id === r.id) return;
      var a = roleFixed_(x), b = a.filter(function (id) { return ids.indexOf(id) < 0; });
      if (b.length !== a.length) { x.fixed = b.length ? JSON.stringify(b) : ""; save_("roles", x); }
    });
    r.fixed = ids.length ? JSON.stringify(ids) : "";
    save_("roles", r);
    return { count: ids.length };
  },
  // 배정하기 : 지원 마감 → 1·2·3지망 우선 배정
  termAssign: function () {
    var t = curTerm_();
    need_(phase_() === "apply" && t, "지원 받는 중이 아니에요.");
    var res = assignByPref_(t);
    t.status = "active"; t.assignedAt = now_(); if (!t.startDate) t.startDate = dayStr_(); save_("terms", t);
    setSetting_("rolePhase", "none");
    batch_(function () {
      Object.keys(res.given).forEach(function (sid) {
        var g = res.given[sid], r = role_(g.roleId);
        note_(sid, "📋 이번 역할은 '" + r.name + "'이에요!" + (g.rank === "fix" ? " (선생님이 정한 고정 역할)" : g.rank ? " (" + g.rank + "지망)" : "") + " '우리 반 역할'에서 친구들 역할도 볼 수 있어요.", "assign");
      });
      res.none.forEach(function (sid) { note_(sid, "이번에는 자리가 모자라 역할이 없어요. 다음에 꼭 기회가 있어요!", "assign"); });
    });
    return { assigned: Object.keys(res.given).length, byChoice: res.byChoice, none: res.none, short: res.short, applied: res.applied, sure: res.sure, stopped: res.stopped };
  },
  // 역할 완료하기 : 기본 포인트 + 평가 포인트 지급하고 배정 비우기
  termFinish: function (d) {
    need_(phase_() !== "apply", "지원 받는 중에는 끝낼 수 없어요.");
    var t = ensureActiveTerm_() || curTerm_();
    need_(t || rows_("assigns").length, "진행 중인 역할이 없어요.");
    return { paid: batch_(function () { return finishTerm_(t, d.base, d.marks); }) };
  },
  // 평가 고치기 · ⛔ 풀기
  markSet: function (d) {
    need_(student_(d.sid) && role_(d.roleId), "학생이나 역할을 찾을 수 없어요.");
    var m = mark_(String(d.sid), String(d.roleId), true);
    if (d.score != null) m.score = Math.max(-2, Math.min(2, int_(d.score, 0)));
    if (d.veryBad != null) m.veryBad = !!d.veryBad;
    m.at = now_(); save_("marks", m);
    return true;
  },
  evalSave: function (d) {
    var t = rows_("terms").filter(function (x) { return x.id === d.termId; })[0];
    need_(t, "없는 역할 기간이에요.");
    need_(t.status !== "done", "이미 끝난 기간이에요.");
    (d.list || [{ sid: d.sid, roleId: d.roleId, scores: d.scores }]).forEach(function (x) {
      var sc = (x.scores || []).map(function (v) { return Math.max(0, int_(v, 0)); });
      var e = rows_("evals").filter(function (y) { return y.termId === t.id && y.sid === x.sid; })[0];
      if (e) { e.scores = JSON.stringify(sc); e.roleId = x.roleId || e.roleId; e.at = now_(); save_("evals", e); }
      else insert_("evals", [{ termId: t.id, sid: String(x.sid), roleId: String(x.roleId || ""), scores: JSON.stringify(sc), at: now_() }]);
    });
    return true;
  },

  /* ----- 🪑 자리 바꾸기 ----- */
  seatInit: function () {
    return {
      store: blobGet_("blobs", "store"),
      students: rows_("students").filter(function (s) { return s.active; }).sort(function (a, b) { return a.num - b.num; })
        .map(function (s) { return { id: s.id, num: s.num, name: s.name, gender: s.gender === "M" ? "남" : s.gender === "F" ? "여" : "" }; }),
      pick: blobGet_("seatLive", "pick"), pub: (function (p) { return p ? { title: p.title, at: p.at, mode: p.mode } : null; })(blobGet_("seatLive", "pub")),
      tickets: rows_("seatTickets").reduce(function (o, t) { o[t.sid] = t.n || 0; return o; }, {})
    };
  },
  seatSave: function (d) {
    need_(d.data && typeof d.data === "object", "저장할 자료가 없어요.");
    var cur = blobGet_("blobs", "store");
    if (cur && cur.__at && d.data.__at && cur.__at > d.data.__at) return { stale: true }; // 다른 컴퓨터에서 더 최근에 저장했어요
    var n = blobPut_("blobs", "store", d.data);
    // 하루 한 번 자동 백업
    var today = dayStr_(), has = rows_("seatBk").some(function (r) { return r.key === "bk:" + today + " 자동" && r.i === 0; });
    if (!has) TEA.seatBackupNow({ auto: true });
    return { size: n };
  },
  seatHistList: function () {
    return rows_("seatHist").sort(function (a, b) { return String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)); })
      .map(function (h) { return { file: h.id, id: h.id, mode: h.mode, title: h.title, rosterId: h.rosterId, rosterName: h.rosterName, layoutName: h.layoutName, count: h.count, createdAt: h.createdAt }; });
  },
  seatHistGet: function (d) { var h = rows_("seatHist").filter(function (x) { return x.id === d.file; })[0]; return h ? JSON.parse(h.body || "null") : null; },
  seatHistSave: function (d) {
    var r = d.record || {};
    var body = JSON.stringify(r);
    need_(body.length < CHUNK * 1.2, "자리표가 너무 커서 저장하지 못했어요.");
    var id = r.file || r.id || id_(), h = rows_("seatHist").filter(function (x) { return x.id === id; })[0];
    var row = { id: id, mode: r.mode || "classroom", title: str_(r.title, 40), rosterId: r.rosterId || "", rosterName: str_(r.rosterName, 30), layoutName: str_(r.layoutName, 40),
                count: (r.students || []).length, createdAt: r.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), body: body };
    if (h) { row._row = h._row; save_("seatHist", row); var L = rows_("seatHist"); L[L.indexOf(h)] = row; }
    else insert_("seatHist", [row]);
    if (rows_("seatHist").length > 300) { var all = rows_("seatHist").sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); }); rewrite_("seatHist", all.slice(0, 300)); }
    return id;
  },
  seatHistDelete: function (d) { rewrite_("seatHist", rows_("seatHist").filter(function (x) { return x.id !== d.file; })); return true; },
  seatBackupNow: function (d) {
    var st = blobGet_("blobs", "store");
    if (!st) return "";
    var name = d && d.auto ? dayStr_() + " 자동" : Utilities_fmt_(now_());
    blobPut_("seatBk", "bk:" + name, st);
    // 백업은 최근 10개만
    var names = [];
    rows_("seatBk").forEach(function (r) { if (r.i === 0 && r.key.indexOf("bk:") === 0) names.push(r.key); });
    names.sort().reverse().slice(10).forEach(function (k) { blobDel_("seatBk", k); });
    return name;
  },
  seatBackupList: function () {
    var out = [];
    rows_("seatBk").forEach(function (r) { if (r.i === 0 && r.key.indexOf("bk:") === 0) out.push({ name: r.key.slice(3) }); });
    return out.sort(function (a, b) { return b.name.localeCompare(a.name); });
  },
  seatBackupRestore: function (d) { return blobGet_("seatBk", "bk:" + d.name); },
  // 학생 화면에 자리표 게시 (학급 허브 학생만)
  seatPublish: function (d) {
    var r = d.record || {}, ids = {};
    rows_("students").forEach(function (s) { if (s.active) ids[s.id] = 1; });
    var seats = {};
    Object.keys(r.seats || {}).forEach(function (k) { if (ids[r.seats[k]]) seats[k] = r.seats[k]; });
    need_(Object.keys(seats).length, "학급 허브 학생 계정으로 만든 자리표만 게시할 수 있어요. ('우리 반 (학급 허브)' 명단으로 배치해 주세요)");
    blobPut_("seatLive", "pub", { title: str_(r.title, 40), mode: r.mode || "classroom", kind: r.kind, grid: r.grid, groups: r.groups || null, tables: r.tables || null, seats: seats, at: now_() });
    return { count: Object.keys(seats).length };
  },
  seatUnpublish: function () { blobDel_("seatLive", "pub"); return true; },
  // 자리 고르기 : 선택권 있는 학생이 자기 자리를 골라요
  seatPickOpen: function (d) {
    var p = d.plan || {};
    need_(p.grid && p.grid.length, "좌석표가 없어요.");
    var ids = rows_("students").filter(function (s) { return s.active; }).map(function (s) { return s.id; });
    var cur = blobGet_("seatLive", "pick");
    var keep = cur && cur.open && cur.sig === p.sig ? cur.picks || {} : {};
    var pick = { id: cur && cur.open && cur.sig === p.sig ? cur.id : id_(), open: true, sig: p.sig || "", title: str_(p.title, 40), mode: p.mode || "classroom", kind: p.kind, grid: p.grid,
                 groups: p.groups || null, tables: p.tables || null, genderMode: p.genderMode || "", colGender: p.colGender || {}, fixed: p.fixed || {},
                 students: (p.students || []).filter(function (x) { return ids.indexOf(x) >= 0; }), picks: keep, at: now_() };
    blobPut_("seatLive", "pick", pick);
    var has = rows_("seatTickets").filter(function (t) { return t.n > 0 && pick.students.indexOf(t.sid) >= 0; });
    batch_(function () { has.forEach(function (t) { note_(t.sid, "🙋 자리 고르기 시간이에요! '자리 배치 보기'에서 앉고 싶은 자리를 골라요. (선택권 " + t.n + "장)", "seat"); }); });
    return { pick: pick, withTicket: has.length };
  },
  seatPickGet: function () { return blobGet_("seatLive", "pick"); },
  seatPickUpdate: function (d) { // 선생님이 고정 자리를 바꾸면 학생 화면에도
    var pick = blobGet_("seatLive", "pick");
    need_(pick && pick.open, "자리 고르기가 열려 있지 않아요.");
    if (d.fixed) pick.fixed = d.fixed;
    blobPut_("seatLive", "pick", pick);
    return pick;
  },
  seatPickClose: function () {
    var pick = blobGet_("seatLive", "pick");
    if (!pick) return null;
    pick.open = false; pick.closedAt = now_();
    blobPut_("seatLive", "pick", pick);
    return pick;
  },
  ticketsSet: function (d) {
    (d.sids || []).forEach(function (sid) {
      if (!student_(sid)) return;
      var n = d.n != null ? int_(d.n, 0) : tickets_(sid) + int_(d.delta, 0);
      setTickets_(sid, Math.min(99, n));
    });
    return rows_("seatTickets").reduce(function (o, t) { o[t.sid] = t.n || 0; return o; }, {});
  },

  /* ----- 설정 ----- */
  settingsSave: function (d) {
    if (d.className != null) setSetting_("className", str_(d.className, 20));
    if (d.pointName != null) setSetting_("pointName", str_(d.pointName, 8) || "포인트");
    if (d.allowNumChange != null) setSetting_("stuNumEdit", d.allowNumChange ? "true" : "false");
    if (d.allowNameChange != null) setSetting_("stuNameEdit", d.allowNameChange ? "true" : "false");
    if (d.musicPrice != null) setSetting_("musicPrice", String(Math.max(0, int_(d.musicPrice, 0))));
    if (d.musicOpen != null) setSetting_("musicOpen", d.musicOpen ? "true" : "false");
    if (d.musicLimit != null) setSetting_("musicLimit", String(Math.max(0, Math.min(60, int_(d.musicLimit, 0))))); // 한 곡 최대 재생(분), 0 = 끝까지
    if (d.musicAuto != null) setSetting_("musicAuto", d.musicAuto ? "true" : "false");     // 끝나면 자동으로 다음 뽑기
    if (d.musicPerMin != null) setSetting_("musicPerMin", String(Math.max(0, Math.min(1000, int_(d.musicPerMin, 0)))));
    if (d.musicMaxMin != null) setSetting_("musicMaxMin", String(Math.max(1, Math.min(10, int_(d.musicMaxMin, 4)))));
    if (d.ptReasons != null) {
      var rs = (Array.isArray(d.ptReasons) ? d.ptReasons : []).map(function (x) { return str_(x, 20); }).filter(String);
      var seen = {}; rs = rs.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; }).slice(0, 20);
      setSetting_("ptReasons", JSON.stringify(rs));
    }
    if (d.reqOn != null) setSetting_("reqOn", d.reqOn ? "true" : "false");
    if (d.reqPresentPt != null) setSetting_("reqPresentPt", String(Math.max(1, Math.min(100, int_(d.reqPresentPt, 1)))));
    if (d.presOn != null) setSetting_("presOn", d.presOn ? "true" : "false");
    if (d.presidents != null) {
      var ok = {}; rows_("students").forEach(function (x) { if (x.active) ok[x.id] = 1; });
      setSetting_("presidents", JSON.stringify((Array.isArray(d.presidents) ? d.presidents : []).map(String).filter(function (x, i, a) { return ok[x] && a.indexOf(x) === i; }).slice(0, 5)));
    }
    if (d.reqMax != null) setSetting_("reqMax", String(Math.max(1, Math.min(1000, int_(d.reqMax, 10)))));
    return true;
  },
  teacherPwChange: function (d) {
    if (settings_().teacherPwHash !== hash_(secret_() + "|teacher|" + String(d.oldPw || ""))) throw UErr("BAD_PW", "지금 비밀번호가 맞지 않아요.");
    need_(String(d.newPw || "").length >= 4, "새 비밀번호는 4자 이상이에요.");
    var h = hash_(secret_() + "|teacher|" + d.newPw);
    setSetting_("teacherPwHash", h);
    return { token: teacherToken_(h) };
  },

  /* ----- 데이터 관리 ----- */
  backup: function () {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), name = ss.getName() + " 백업 " + new Date().toISOString().slice(0, 10);
    var copy = ss.copy(name);
    return { name: name, url: copy.getUrl ? copy.getUrl() : "" };
  },
  ledgerCompact: function (d) {
    // 오래된 포인트 기록을 학생별 '이월' 한 줄로 합쳐요 (잔액은 그대로)
    var before = int_(d.before, 0);
    need_(before > 0, "기준 날짜를 골라 주세요.");
    var carry = {}, keep = [], removed = 0;
    rows_("ledger").forEach(function (l) {
      if (l.at < before) { carry[l.sid] = (carry[l.sid] || 0) + (l.amount || 0); removed++; }
      else keep.push(l);
    });
    Object.keys(carry).forEach(function (sid) {
      if (carry[sid] !== 0) keep.unshift({ id: id_(), sid: sid, amount: carry[sid], kind: "carry", reason: "이월 (이전 기록 합계)", ref: "", undone: false, at: before - 1 });
    });
    rewrite_("ledger", keep);
    var oldMusic = rows_("music").filter(function (m) { return (m.played || m.status === "rejected") && m.createdAt < before; }).length;
    if (d.music) rewrite_("music", rows_("music").filter(function (m) { return !((m.played || m.status === "rejected") && m.createdAt < before); }));
    return { removed: removed, music: d.music ? oldMusic : 0, stats: statsOf_() };
  },
  resetAll: function (d) {
    need_(d.confirm === "초기화", "확인 글자를 정확히 입력해 주세요.");
    ["ledger", "events", "contribs", "music", "roleLogs", "assigns", "terms", "apps", "evals", "notes", "marks", "seatLive", "seatTickets", "blobs", "seatBk", "seatHist"].forEach(function (k) { rewrite_(k, []); });
    setSetting_("rolePhase", "none");
    rows_("devices").forEach(function (x) { if (x.holder) { x.holder = ""; save_("devices", x); } });
    if (!d.keepStudents) rewrite_("students", []);
    else if (d.resetPw) rows_("students").forEach(function (s) { s.pwHash = pwHash_(s.id, DEFAULT_PW); save_("students", s); });
    return { stats: statsOf_() };
  }
};

function statsOf_() {
  var tables = {}, total = 0;
  Object.keys(T).forEach(function (k) { tables[k] = count_(k); if (LOG_TABLES.indexOf(k) >= 0) total += tables[k]; });
  return { tables: tables, total: total, level: total >= DATA_DANGER ? "danger" : total >= DATA_WARN ? "warn" : "ok", warnAt: DATA_WARN, dangerAt: DATA_DANGER };
}

/* (처음 한 번) 편집기에서 실행 : 시트 탭을 만들고 권한을 승인해요 */
function setup() {
  Object.keys(T).forEach(function (k) { sh_(k); });
  secret_();
}

  window.DEMO_BACKEND = { api: api, doPost: doPost, setLimits: function (w, d) { DATA_WARN = w; DATA_DANGER = d || DATA_DANGER; } };
  window.DEMO_API = function (req) {
    return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(api(JSON.parse(JSON.stringify(req)))))); }, 60); });
  };
})();

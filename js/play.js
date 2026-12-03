/* =====================================================================
   📺 음악 편지 뽑기 (교실 TV) : 무작위 뽑기 → 화면 분할(사연 + 음악) · 광고 가림 · 볼륨
   ===================================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const COLORS = ["#ff8fab", "#ffd66b", "#7ed7c1", "#8ec5ff", "#c3a6ff"];
  const SPOTS = [
    [14, 196], [66, 196], [118, 196], [170, 196], [222, 196],
    [40, 148], [92, 148], [144, 148], [196, 148],
    [66, 100], [118, 100], [170, 100],
    [92, 52], [144, 52],
  ];
  const STALL_MS = 1200; // 노래 시간이 이만큼 멈춰 있으면 '광고/로딩'으로 보고 가림
  const PEEK_MS = 10000; // '건너뛰기 버튼 보기'로 잠깐 열어 두는 시간
  const VOL_KEY = "music-letter-volume";
  const INC_KEY = "music-letter-include-played";
  const IS_FILE = location.protocol === "file:"; // 파일을 바로 연 경우 유튜브가 재생을 막음(오류 153)

  let store = null;
  let requests = [];
  let current = null;
  let player = null;
  let drawing = false;
  let ytPromise = null;

  // 광고 가림막 상태
  const guard = {
    covered: true, peeking: false, peekTimer: null,
    lastTime: 0, lastAdvanceAt: 0, coveredAt: 0,
    userPaused: false, userMuted: false, ended: false, errored: false,
  };
  let volume = clampVol(parseInt(localStorage.getItem(VOL_KEY) || "70", 10));

  let className = "";
  // ⏱ 한 곡 재생 시간 제한(분, 0 = 끝까지) · 끝나면 자동으로 다음 편지 뽑기 (선생님 설정, 서버에 저장)
  let limitMin = 0, autoNext = false, perMin = 0, countdown = null, warnedOld = false;
  // 재생 설정은 선생님 화면(음악 편지)에서 정해요 — 여기서는 보여 주기만
  function applySettings(st) {
    if (!st) return;
    if (window.__limitTest) st = window.__limitTest;
    if (st.musicLimit === undefined && !warnedOld) { warnedOld = true; C.oldServer(); } // 앱스크립트가 예전 버전
    limitMin = Math.max(0, +st.musicLimit || 0); autoNext = !!st.musicAuto; perMin = Math.max(0, +st.musicPerMin || 0);
    if ($("modeInfo")) $("modeInfo").textContent = "⏱ " + (perMin ? "학생이 고른 시간만큼" + (limitMin ? " (안 고른 곡은 " + limitMin + "분)" : "") : limitMin ? "한 곡 " + limitMin + "분까지" : "노래 끝까지") +
      " · " + (autoNext ? "끝나면 자동으로 다음 편지 뽑기" : "끝나면 선생님이 뽑기") + "  (바꾸기: 선생님 화면 → 음악 편지)";
  }
  // 이 곡의 재생 시간(분) : 학생이 산 시간 → 없으면 선생님이 정한 한 곡 최대
  const songLimit = () => (current && +current.minutes > 0 ? +current.minutes : limitMin);
  async function startPlay() {
    C.onAuthLost = () => needLogin();
    try { await C.ready(); } catch (e) { return C.err(e); }
    if (C.tTok()) {
      try {
        const r = await C.T("tState", { since: -1, only: ["music", "settings"] });
        lastVersion = r.version; requests = r.music; className = r.settings.className; applySettings(r.settings);
        return boot();
      } catch (e) {}
    }
    needLogin();
  }
  document.addEventListener("DOMContentLoaded", startPlay);

  function needLogin() {
    const el = C.frame({ icon: "tv", title: C.title2("음악 편지", "뽑기"), ribbon: "두근두근 음악 편지" });
    el.innerHTML = '<div class="pcard paper center" style="max-width:420px;margin:0 auto"><h2>비밀번호</h2>' +
      '<input class="pinput big-pin" id="tp" type="password" autocomplete="current-password"><div class="err" id="te"></div><button class="pbtn lg full" id="tb">들어가기</button></div>';
    const go = () => C.busy($("tb"), async () => {
      try {
        const r = await C.call("teacherLogin", { pw: $("tp").value });
        C.setTTok(r.token);
        startPlay();
      } catch (x) { $("te").textContent = x.message; }
    });
    $("tb").onclick = go;
    $("tp").onkeydown = (e) => { if (e.key === "Enter") go(); };
    $("tp").focus();
  }

  let booted = false;
  function boot() {
    const el = C.frame({ icon: "tv", title: C.title2("오늘의", "음악 편지"), ribbon: C.esc(className || "우리 반") + " · 두근두근 뽑기!" });
    el.innerHTML = MARKUP;
    document.body.classList.add("play-page");
    bindControls();
    start();
    if (booted) return;
    booted = true;
    setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await C.T("tState", { since: lastVersion, only: ["music", "settings"] }); // (음악·설정만 가볍게)
        if (!r.unchanged) { lastVersion = r.version; requests = r.music; applySettings(r.settings); renderPool(); }
      } catch (e) {}
    }, 6000);
  }
  let lastVersion = -1;
  const MARKUP = "<div id=\"fileWarn\" hidden></div>\n<section class=\"draw-view\" id=\"drawView\">\n  <div class=\"machine\" id=\"machine\"><div class=\"dome\" id=\"dome\"></div><div class=\"body\"><div class=\"label\">MUSIC ♪</div><div class=\"slot\"></div><div class=\"knob\"></div></div></div>\n  <div class=\"pool-count\">뽑기 상자 속 편지 <b id=\"poolCount\">0</b>통</div>\n  <button class=\"pbtn pink lg draw-btn\" id=\"drawBtn\" type=\"button\">두근두근 뽑기! 🎲</button>\n  <div class=\"draw-opts\"><label class=\"check\"><input type=\"checkbox\" id=\"includePlayed\"> 이미 들은 곡도 뽑기 상자에 넣기</label><div class=\"small\" id=\"poolInfo\"></div>\n    <div class=\"small\" id=\"modeInfo\"></div></div>\n</section>\n<section class=\"play-view\" id=\"playView\" hidden>\n  <article class=\"pcard paper letter-panel\">\n    <div class=\"to\">To. <span data-classname>우리 반</span> 친구들</div>\n    <div class=\"song\" id=\"lpSong\"></div>\n    <div class=\"from\">From. <b id=\"lpName\"></b></div>\n    <div class=\"body\" id=\"lpStory\"></div>\n  </article>\n  <div class=\"player-panel\">\n    <div class=\"player-box\" id=\"playerBox\">\n      <div id=\"player\"></div>\n      <div class=\"ad-cover\" id=\"adCover\">\n        <div class=\"bunny\">@@STAR@@</div>\n        <div class=\"msg\" id=\"adMsg\">노래를 불러오는 중이에요</div>\n        <div class=\"sub\">두근두근 잠시만 기다려요 🎵</div>\n        <div class=\"dots\"><span></span><span></span><span></span></div>\n        <button class=\"pbtn sm white\" id=\"peekBtn\" type=\"button\" title=\"가림막 잠깐 열기 (건너뛰기 버튼 누르기)\" style=\"position:absolute;right:10px;bottom:10px;opacity:.55\">👀</button>\n      </div>\n      <div class=\"peek-bar\" id=\"peekBar\" hidden><button class=\"pbtn sm yellow\" id=\"unpeekBtn\" type=\"button\">🙈</button></div>\n      <div class=\"player-msg\" id=\"playerMsg\" hidden></div>\n      <div class=\"time-big\" id=\"timeBig\" hidden></div>\n    </div>\n    <div class=\"controls\">\n      <button class=\"pbtn green\" id=\"playPauseBtn\" type=\"button\">⏸ 잠깐 멈춤</button>\n      <button class=\"pbtn white\" id=\"restartBtn\" type=\"button\">⏮ 처음부터</button>\n      <div class=\"volume\"><span class=\"ic\" id=\"muteIc\" title=\"소리 끄기/켜기\">🔊</span><input type=\"range\" id=\"volume\" min=\"0\" max=\"100\" step=\"1\" value=\"70\" aria-label=\"볼륨\"><span class=\"val\" id=\"volVal\">70</span></div>\n    </div>\n    <div class=\"controls\">\n      <button class=\"pbtn pink\" id=\"nextBtn\" type=\"button\">🎁 다음 편지 뽑기</button>\n      <button class=\"pbtn navy\" id=\"backBtn\" type=\"button\">📦 뽑기 화면으로</button>\n      <span class=\"tag time-left\" id=\"timeLeft\" hidden></span>\n    </div>\n    <div class=\"pcard lemon ended-banner\" id=\"endedBanner\" hidden>🎉 노래가 끝났어요! 다음 편지를 뽑아 볼까요?</div>\n  </div>\n</section>".replace("@@STAR@@", PX.svg("star"));
  const BIND = [];
  function on(id, evt, fn) { BIND.push([id, evt, fn]); }
  function bindControls() { player = null; ytPromise = window.YT && window.YT.Player ? ytPromise : null; BIND.forEach((b) => $(b[0]).addEventListener(b[1], b[2])); }

  function clampVol(v) {
    return isNaN(v) ? 70 : Math.max(0, Math.min(100, v));
  }

  let ticking = false;
  function start() {
    $("app") && ($("app").hidden = false);
    $("fileWarn").hidden = !IS_FILE;
    $("includePlayed").checked = localStorage.getItem(INC_KEY) === "1";
    $("volume").value = volume;
    $("volVal").textContent = volume;
    C.T("tState", { since: -1, only: ["music", "settings"] }).then((r) => {
      lastVersion = r.version;
      requests = r.music;
      applySettings(r.settings);
      document.querySelectorAll("[data-classname]").forEach((el) => (el.textContent = r.settings.className || "우리 반"));
      renderPool();
    }).catch(C.err);
    loadYT().catch(() => {});
    if (!ticking) { ticking = true; setInterval(tick, 250); }
  }

  /* ---------- 뽑기 상자 ---------- */
  function getPool() {
    const inc = $("includePlayed").checked;
    return requests.filter((r) => r.status === "approved" && (inc || !r.played));
  }

  function renderPool() {
    const pool = getPool();
    const approved = requests.filter((r) => r.status === "approved");
    const playedN = approved.filter((r) => r.played).length;
    $("poolCount").textContent = pool.length;
    $("poolInfo").textContent = "승인된 곡 " + approved.length + "곡 · 들은 곡 " + playedN + "곡";
    $("drawBtn").disabled = pool.length === 0 || drawing;
    $("drawBtn").textContent = pool.length ? "두근두근 뽑기! 🎲" : "뽑기 상자가 비었어요 📭";
    const dome = $("dome");
    const n = Math.min(pool.length, SPOTS.length);
    let html = "";
    for (let i = 0; i < n; i++) {
      html += '<div class="capsule" style="left:' + SPOTS[i][0] + "px;top:" + SPOTS[i][1] + "px;--c1:" + COLORS[i % COLORS.length] +
        ";animation-delay:" + (i % 5) * 0.3 + 's"></div>';
    }
    dome.innerHTML = html;
  }

  on("includePlayed", "change", () => {
    localStorage.setItem(INC_KEY, $("includePlayed").checked ? "1" : "0");
    renderPool();
  });

  function randomIndex(n) {
    if (window.crypto && crypto.getRandomValues) {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  async function draw() {
    clearCountdown();
    if (drawing) return;
    const pool = getPool();
    if (!pool.length) {
      C.toast("뽑기 상자가 비어 있어요");
      return;
    }
    drawing = true;
    stopVideo();
    showDrawView();
    $("drawBtn").disabled = true;
    const pick = pool[randomIndex(pool.length)];
    const color = COLORS[randomIndex(COLORS.length)];
    // 뽑힌 곡은 '들은 곡'으로 표시 (다음 뽑기에서 빠짐)
    C.T("musicSet", { id: pick.id, played: true }).catch((e) => {
      console.error(e);
      C.toast("들은 곡 표시를 저장하지 못했어요", "error");
    });

    $("machine").classList.add("shaking");
    await wait(1500);
    $("machine").classList.remove("shaking");
    await reveal(pick, color);
    drawing = false;
    showPlayView(pick);
  }

  on("drawBtn", "click", draw);
  on("nextBtn", "click", draw);
  on("backBtn", "click", () => {
    stopVideo();
    showDrawView();
  });

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function reveal(pick, color) {
    return new Promise((resolve) => {
      const ov = document.createElement("div");
      ov.className = "reveal";
      ov.id = "reveal";
      ov.style.setProperty("--c1", color);
      ov.innerHTML =
        '<div class="big-capsule"><div class="half top"></div><div class="half bot"></div></div>' +
        '<div class="who"><small>💌 오늘의 음악 편지</small><span></span><small class="song"></small></div>';
      ov.querySelector(".who span").textContent = pick.name + "의 편지!";
      ov.querySelector(".who .song").textContent = "🎵 " + pick.title;
      document.body.appendChild(ov);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        ov.remove();
        resolve();
      };
      setTimeout(() => {
        ov.classList.add("open");
        confetti();
      }, 800);
      setTimeout(finish, 3200);
      ov.addEventListener("click", () => {
        if (ov.classList.contains("open")) finish();
      });
    });
  }

  function confetti() {
    for (let i = 0; i < 60; i++) {
      const c = document.createElement("div");
      c.className = "confetti";
      c.style.left = Math.random() * 100 + "vw";
      c.style.background = COLORS[i % COLORS.length];
      c.style.animationDuration = 1.8 + Math.random() * 1.8 + "s";
      c.style.animationDelay = Math.random() * 0.4 + "s";
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 4200);
    }
  }

  function showDrawView() {
    $("playView").hidden = true;
    $("drawView").hidden = false;
    renderPool();
  }

  function showPlayView(r) {
    current = r;
    $("lpSong").textContent = "🎵 " + r.title;
    $("lpName").textContent = r.name;
    $("lpStory").textContent = r.story;
    $("lpStory").scrollTop = 0;
    $("endedBanner").hidden = true; $("endedBanner").textContent = "";
    $("playerMsg").hidden = true;
    $("drawView").hidden = true;
    $("playView").hidden = false;
    window.scrollTo({ top: 0 });
    playVideo(r.videoId);
  }

  /* ---------- 유튜브 플레이어 ---------- */
  function loadYT() {
    if (ytPromise) return ytPromise;
    ytPromise = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === "function") prev();
        resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => {
        ytPromise = null;
        reject(new Error("YT_LOAD"));
      };
      document.head.appendChild(s);
      setTimeout(() => reject(new Error("YT_TIMEOUT")), 20000);
    });
    return ytPromise;
  }

  function resetGuard() {
    clearCountdown();
    guard.limitHit = false;
    $("nextBtn").classList.remove("pulse");
    guard.lastTime = 0;
    guard.lastAdvanceAt = performance.now();
    guard.userPaused = false;
    guard.ended = false;
    guard.errored = false;
    $("playPauseBtn").textContent = "⏸ 잠깐 멈춤";
  }

  async function playVideo(videoId) {
    resetGuard();
    if (IS_FILE) {
      guard.errored = true;
      showPlayerMsg("📁", "컴퓨터에 있는 파일을 바로 열면 유튜브가 영상을 막아요. (오류 153)<br>웹앱 주소로 열어 주세요.", videoId);
      return;
    }
    cover();
    let YT;
    try {
      YT = await loadYT();
    } catch (e) {
      showPlayerMsg("📡", "유튜브를 불러오지 못했어요.<br>인터넷 연결을 확인해 주세요.", videoId);
      return;
    }
    if (!current || current.videoId !== videoId) return;
    if (player && typeof player.loadVideoById === "function") {
      player.mute();
      player.loadVideoById(videoId);
      return;
    }
    const vars = { autoplay: 1, mute: 1, playsinline: 1, rel: 0, modestbranding: 1, controls: 1, iv_load_policy: 3 };
    if (/^https?:/.test(location.protocol)) vars.origin = location.origin;
    player = new YT.Player("player", {
      host: "https://www.youtube-nocookie.com",
      videoId: videoId,
      playerVars: vars,
      events: {
        onReady: (e) => {
          e.target.mute();
          e.target.playVideo();
        },
        onStateChange: onState,
        onError: onError,
      },
    });
  }

  function stopVideo() {
    current = null;
    clearCountdown();
    clearPeek();
    if (player && typeof player.stopVideo === "function") {
      try {
        player.mute();
        player.stopVideo();
      } catch (e) {}
    }
  }

  function onState(e) {
    if (e.data === 0) onEnded(); // 끝
    if (e.data === 1) {
      guard.ended = false;
      $("endedBanner").hidden = true;
    }
  }

  function onEnded() { finishSong("ended"); }
  // 노래가 끝났거나 정한 시간이 지났을 때
  function finishSong(why) {
    if (guard.ended || !current) return;
    guard.ended = true;
    if (why === "limit") { guard.limitHit = true; try { player.pauseVideo(); } catch (e) {} guard.userPaused = true; }
    uncover(true);
    $("playPauseBtn").textContent = why === "limit" ? "▶ 이어 듣기" : "▶ 다시 듣기";
    const head = why === "limit" ? "⏱ " + songLimit() + "분이 다 돼서 노래를 멈췄어요." : "🎉 노래가 끝났어요!";
    const left = getPool().length;
    const b = $("endedBanner");
    b.hidden = false;
    if (autoNext && left) {
      let n = 5;
      b.innerHTML = head + ' <b id="cdText">' + n + '초 뒤에 다음 편지를 뽑아요</b> <button class="pbtn sm white" id="cdStop" type="button">그만</button>';
      $("cdStop").onclick = () => { clearCountdown(); b.innerHTML = head + " 다음 편지를 뽑아 볼까요?"; $("nextBtn").classList.add("pulse"); };
      countdown = setInterval(() => {
        n--;
        if (n <= 0) { clearCountdown(); draw(); return; }
        if ($("cdText")) $("cdText").textContent = n + "초 뒤에 다음 편지를 뽑아요";
      }, 1000);
    } else {
      b.innerHTML = head + (left ? " 다음 편지를 뽑아 볼까요?" : " 뽑기 상자가 비었어요 📭");
      if (left) $("nextBtn").classList.add("pulse");
    }
  }
  function clearCountdown() { if (countdown) { clearInterval(countdown); countdown = null; } }

  // 화면(학생들이 보는 TV)에는 쉬운 문구만, 자세한 이유는 선생님 화면(음악 편지 관리)에 남겨요
  function onError(e) {
    guard.errored = true;
    uncover(true);
    const code = e && e.data;
    const why =
      code === 101 || code === 150 ? "재생 안 됨: 퍼가기 금지 영상 (유튜브에서 직접 틀어 주세요)"
      : code === 100 ? "재생 안 됨: 삭제되었거나 비공개 영상"
      : code === 152 || code === 153 ? "재생 안 됨: 오류 " + code + " (사이트 주소 정보 차단 — 광고 차단 프로그램·학교 보안 설정 확인)"
      : code === 5 ? "재생 안 됨: 브라우저 재생 오류(5) — 새로고침 후 다시"
      : code === 2 ? "재생 안 됨: 유튜브 주소 오류(2)"
      : "재생 안 됨: 오류 " + code;
    if (current) C.T("musicSet", { id: current.id, note: why }).catch(() => {});
    showPlayerMsg(PX.svg("letter").replace("<svg", '<svg style="width:64px;height:64px"'), "이 노래는 지금 들을 수 없어요.<br>다른 편지를 뽑아 볼까요?", current && current.videoId);
  }

  function showPlayerMsg(emoji, html, videoId) {
    const box = $("playerMsg");
    box.innerHTML =
      '<div class="big-emoji">' + emoji + "</div><div>" + html + "</div>" +
      (videoId ? '<a class="pbtn sm white" target="_blank" rel="noopener" href="' + C.watch(videoId) + '">📺 유튜브에서 열기</a>' : "") +
      '<button class="pbtn sm pink" type="button" data-act="next">🎁 다른 편지 뽑기</button>';
    box.hidden = false;
    $("adCover").hidden = true;
    box.querySelector('[data-act="next"]').addEventListener("click", draw);
  }

  /* ---------- 광고 가림막 ----------
     유튜브 퍼가기(iframe) 화면 속 '광고 건너뛰기' 버튼은 보안 정책상 다른 사이트가 대신 누를 수 없어요.
     대신 노래 재생 시간이 실제로 흐르는지 살펴서,
     - 노래가 아직 시작되지 않았거나(광고·로딩) 중간에 멈추면 → 화면을 가리고 소리 끄기
     - 노래 시간이 흐르기 시작하면 → 가림막을 걷고 소리 켜기 */
  function cover() {
    if (!guard.covered) guard.coveredAt = performance.now();
    guard.covered = true;
    const c = $("adCover");
    c.hidden = false;
    if (!guard.peeking) c.classList.remove("peek");
    updateCoverMsg();
    if (player && typeof player.mute === "function") player.mute();
  }

  function uncover(silent) {
    guard.covered = false;
    clearPeek();
    $("adCover").hidden = true;
    if (!silent) applyVolume();
  }

  function updateCoverMsg() {
    const t = performance.now() - guard.coveredAt;
    $("adMsg").textContent = t > 2500 ? "곧 노래가 시작돼요" : "노래를 불러오는 중이에요";
  }

  function clearPeek() {
    guard.peeking = false;
    clearTimeout(guard.peekTimer);
    $("adCover").classList.remove("peek");
    $("peekBar").hidden = true;
  }

  on("peekBtn", "click", () => {
    guard.peeking = true;
    $("adCover").classList.add("peek");
    $("peekBar").hidden = false;
    clearTimeout(guard.peekTimer);
    guard.peekTimer = setTimeout(() => {
      if (guard.covered) clearPeek();
    }, PEEK_MS);
  });
  on("unpeekBtn", "click", clearPeek);

  function tick() {
    if (!current || !player || typeof player.getPlayerState !== "function" || guard.errored) return;
    let st, t, vd;
    try {
      st = player.getPlayerState();
      t = player.getCurrentTime() || 0;
      vd = player.getVideoData ? player.getVideoData() : null;
    } catch (e) {
      return;
    }
    const now = performance.now();
    const foreign = !!(vd && vd.video_id && vd.video_id !== current.videoId); // 다른 영상(광고)이 나오는 중
    const advancing = st === 1 && !foreign && t > guard.lastTime + 0.05;

    if (advancing) {
      guard.lastAdvanceAt = now;
      if (guard.covered) uncover(false);
    } else if (st === 2 || st === 0) {
      // 멈춤/끝 : 지금 상태 그대로 둠 (선생님이 멈춘 경우 가리지 않음)
      guard.lastAdvanceAt = now;
    } else if (st === 5) {
      player.playVideo(); // 준비만 되고 멈춰 있으면 재생
    } else if (!guard.userPaused && now - guard.lastAdvanceAt > STALL_MS) {
      if (!guard.covered) cover();
    }
    if (guard.covered) updateCoverMsg();
    guard.lastTime = t;
    // ⏱ 재생 시간 제한 (광고 시간은 빼고, 노래 위치로 계산)
    const lim = songLimit() * 60, tl = $("timeLeft"), big = $("timeBig");
    let dur = 0; try { dur = player.getDuration ? player.getDuration() || 0 : 0; } catch (e) {}
    const mmss = (x) => Math.floor(x / 60) + ":" + String(x % 60).padStart(2, "0");
    const show = (txt, warn) => { [tl, big].forEach((x) => { if (x) { x.hidden = !txt; x.textContent = txt || ""; x.classList.toggle("warn", !!warn); } }); };
    if (foreign || guard.errored) show("");
    else if (lim > 0 && (!dur || lim < dur - 1)) {
      if (guard.limitHit && t < lim - 2) { guard.limitHit = false; guard.ended = false; } // 처음부터 다시 들으면 다시 재기
      const rest = Math.max(0, Math.ceil(lim - t));
      show("⏱ 남은 시간 " + mmss(rest) + (autoNext ? " → 자동 다음" : ""), rest <= 10);
      if (t >= lim && st === 1 && !guard.limitHit) finishSong("limit");
    } else if (dur > 0) {
      // 제한이 없거나 노래가 더 짧으면 : 노래 남은 시간
      const rest = Math.max(0, Math.ceil(dur - t));
      show("🎵 남은 시간 " + mmss(rest) + (autoNext ? " → 자동 다음" : ""), rest <= 10);
    } else show("");
  }
  window._playGuard = guard; // (테스트용)
  window._playApply = (st) => { window.__limitTest = st; applySettings(st); }; // (테스트용 : 6분 대신 몇 초로)

  /* ---------- 조작 버튼 ---------- */
  function applyVolume() {
    if (!player || typeof player.setVolume !== "function") return;
    if (guard.covered) {
      player.mute();
      return;
    }
    if (guard.userMuted || volume === 0) {
      player.mute();
    } else {
      player.unMute();
      player.setVolume(volume);
    }
    $("muteIc").textContent = guard.userMuted || volume === 0 ? "🔇" : volume < 40 ? "🔉" : "🔊";
  }

  on("volume", "input", () => {
    volume = clampVol(parseInt($("volume").value, 10));
    $("volVal").textContent = volume;
    localStorage.setItem(VOL_KEY, volume);
    if (volume > 0) guard.userMuted = false;
    applyVolume();
    $("muteIc").textContent = guard.userMuted || volume === 0 ? "🔇" : volume < 40 ? "🔉" : "🔊";
  });

  on("muteIc", "click", () => {
    guard.userMuted = !guard.userMuted;
    applyVolume();
    $("muteIc").textContent = guard.userMuted || volume === 0 ? "🔇" : volume < 40 ? "🔉" : "🔊";
  });

  on("playPauseBtn", "click", () => {
    if (!player || typeof player.getPlayerState !== "function") return;
    const st = player.getPlayerState();
    if (st === 0) {
      // 끝난 곡 다시 듣기
      resetGuard();
      $("endedBanner").hidden = true;
      player.seekTo(0, true);
      player.playVideo();
      return;
    }
    if (st === 1 || st === 3) {
      guard.userPaused = true;
      player.pauseVideo();
      $("playPauseBtn").textContent = "▶ 다시 재생";
    } else {
      guard.userPaused = false;
      guard.lastAdvanceAt = performance.now();
      player.playVideo();
      $("playPauseBtn").textContent = "⏸ 잠깐 멈춤";
    }
  });

  on("restartBtn", "click", () => {
    if (!player || typeof player.seekTo !== "function") return;
    resetGuard();
    $("endedBanner").hidden = true;
    player.seekTo(0, true);
    player.playVideo();
  });
})();

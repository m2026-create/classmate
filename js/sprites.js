/* =====================================================================
   픽셀 그림 (16×16) — 글자 지도를 SVG로 그려요
   그림을 바꾸고 싶으면 아래 글자를 바꾸면 돼요. (한 글자 = 한 칸)
   ===================================================================== */
(function () {
  const PAL = {
    K: "#3b2416", H: "#5a3520", h: "#8a5632", S: "#ffd8b5", s: "#f0b48a", E: "#2a1a10", M: "#ff9a9a",
    W: "#ffffff", w: "#dfe7f2", N: "#34508f", n: "#233a6b", R: "#e04848", r: "#b02f2f", Y: "#ffd23f", y: "#d99a12",
    O: "#ff9f43", G: "#6cc35f", g: "#3b8a32", B: "#4ba3f0", b: "#1f5fa3", P: "#ff8fab", p: "#d9577a", V: "#b48cff", v: "#7d55c7",
    T: "#c98b55", t: "#8a5530", L: "#9fd0ff", C: "#e8e1d6", c: "#a39a8e",
  };
  const S = {
    boy: [
      "................", ".....KKKKKK.....", "....KHHHHHHK....", "...KHhHHHHHHK...", "..KHHHHHHHHHHK..", "..KHHSSSSSSHHK..",
      "..KHSSSSSSSSHK..", "..KSSESSSSESSK..", "..KSSESSSSESSK..", "..KSMSSSSSSMSK..", "...KSSSssSSSK...", "....KKSSSSKK....",
      "...KNNWWWWNNK...", "..KNNNWRRWNNNK..", ".KNNNNWRRWNNNNK.", ".KnNNNNWWNNNNnK."],
    girl: [
      "................", ".....KKKKKK.....", "....KHHHHHHKP...", "...KHhHHHHHHKP..", "..KHHHHHHHHHHK..", "..KHHSSSSSSHHK..",
      ".KHHSSSSSSSSHHK.", ".KHSSESSSSESSHK.", ".KHSSESSSSESSHK.", ".KHSMSSSSSSMSHK.", ".KHHSSSppSSSHHK.", ".KHHKKSSSSKKHHK.",
      ".KHKNNWWWWNNKHK.", ".KHKNNWPPWNNKHK.", ".KKNNNWPPWNNNKK.", ".KnNNNNWWNNNNnK."],
    coin: [
      "................", ".....KKKKKK.....", "...KKYYYYYYKK...", "..KYYWWYYYYYyK..", "..KYWYYKKKYYyK..", ".KYYWYYKyyKYYyK.",
      ".KYYYYYKyyKYYyK.", ".KYYYYYKKKYYYyK.", ".KYYYYYKYYYYYyK.", ".KYYYYYKYYYYYyK.", "..KYYYYKYYYYyK..", "..KYYYYYYYYyyK..",
      "...KKyyyyyyKK...", ".....KKKKKK.....", "................", "................"],
    card: [
      "................", "................", ".KKKKKKKKKKKKKK.", ".KBBBBBBBBBBBBK.", ".KBBBBWWWWBBBBK.", ".KWWWWWWWWWWWWK.",
      ".KWKKKKWWWWWWWK.", ".KWKSSKWCCCCCWK.", ".KWKESKWWWWWWWK.", ".KWKSSKWCCCWWWK.", ".KWNNNNWWWWWWWK.", ".KWNNNNWCCCCWWK.",
      ".KWWWWWWWWWWWWK.", ".KKKKKKKKKKKKKK.", "................", "................"],
    gift: [
      "................", "...KKK....KKK...", "..KPPPK..KPPPK..", "..KPpPPKKPPpPK..", "...KKPPPPPPKK...", ".KKKKKKPPKKKKKK.",
      ".KRRRRRYYRRRRRK.", ".KRRRRRYYRRRRRK.", ".KKKKKKYYKKKKKK.", "..KRRRRYYRRRRK..", "..KRWRRYYRRRrK..", "..KRRRRYYRRRrK..",
      "..KRRRRYYRRRrK..", "..KrrrrYYrrrrK..", "..KKKKKKKKKKKK..", "................"],
    letter: [
      "................", "................", ".KKKKKKKKKKKKKK.", ".KCKWWWWWWWWKCK.", ".KWCKWWWWWWKCWK.", ".KWWCKWWWWKCWWK.",
      ".KWWWCKPPKCWWWK.", ".KWWWWPPPPWWWWK.", ".KWWWWPPPPWWWWK.", ".KWWWWWPPWWWWWK.", ".KWWWWWWWWWWWWK.", ".KWWWWWWWWWWWWK.",
      ".KCCCCCCCCCCCCK.", ".KKKKKKKKKKKKKK.", "................", "................"],
    clip: [
      "................", ".....KKKKKK.....", "....KcCCCCcK....", ".KKKKcKKKKcKKKK.", ".KTTKKKKKKKKTTK.", ".KTWWWWWWWWWWTK.",
      ".KTWGGWCCCCCWTK.", ".KTWGGWWWWWWWTK.", ".KTWWWWWWWWWWTK.", ".KTWGGWCCCCCWTK.", ".KTWGGWWWWWWWTK.", ".KTWWWWWWWWWWTK.",
      ".KTWRRWCCCCWWTK.", ".KTWWWWWWWWWWTK.", ".KttttttttttttK.", ".KKKKKKKKKKKKKK."],
    gear: [
      "................", "......KKKK......", "..KK..KCCK..KK..", "..KCKKKCCKKKCK..", "...KCCCCCCCCK...", ".KKKCCCKKCCCKKK.",
      ".KCCCCKccKCCCCK.", ".KCCCKc..cKCCCK.", ".KCCCKc..cKCCCK.", ".KCCCCKccKCCCCK.", ".KKKCCCKKCCCKKK.", "...KCCCCCCCCK...",
      "..KCKKKCCKKKCK..", "..KK..KCCK..KK..", "......KKKK......", "................"],
    house: [
      "................", ".......KK.......", "......KRRK......", ".....KRRRRK.....", "....KRRRRRRK....", "...KRRRRRRRRK...",
      "..KRRRRRRRRRRK..", ".KKKKKKKKKKKKKK.", "..KWWWWWWWWWWK..", "..KWKKKWWKKKWK..", "..KWKLKWWKTKWK..", "..KWKKKWWKTKWK..",
      "..KWWWWWWKTKWK..", "..KWWWWWWKTKWK..", "..KKKKKKKKKKKK..", "................"],
    tv: [
      "................", "....K......K....", ".....K....K.....", "......K..K......", ".KKKKKKKKKKKKKK.", ".KttttttttttttK.",
      ".KtKKKKKKKKKKtK.", ".KtKBBBBBBBBKtK.", ".KtKBBWBBBBBKtK.", ".KtKBBWWBBBBKtK.", ".KtKBBWBBBBBKtK.", ".KtKKKKKKKKKKtK.",
      ".KttttttttttttK.", ".KKKKKKKKKKKKKK.", "...KK......KK...", "................"],
    star: [
      "................", ".......KK.......", "......KYYK......", "......KYYK......", ".KKKKKKYYKKKKKK.", ".KYYYYYYYYYWYYK.",
      "..KYYYYYYYYYYK..", "...KYYYYYYYYK...", "....KYYYYYYK....", "...KYYYYYYYYK...", "...KYYYKKYYYK...", "..KYYYK..KYYYK..",
      "..KYYK....KYYK..", "..KKK......KKK..", "................", "................"],
    trophy: [
      "................", "..KKKKKKKKKKKK..", ".KYKYYYYYYYYKYK.", ".KYKYWYYYYYYKYK.", "..KKYWYYYYYYKK..", "...KYYYYYYYYK...",
      "....KYYYYYYK....", ".....KYYYYK.....", "......KYYK......", "......KYYK......", ".....KyyyyK.....", "....KKKKKKKK....",
      "....KttttttK....", "....KKKKKKKK....", "................", "................"],
    lock: [
      "................", ".....KKKKKK.....", "....KccccccK....", "...KcK....KcK...", "...KcK....KcK...", "...KcK....KcK...",
      ".KKKKKKKKKKKKKK.", ".KYYYYYYYYYYYYK.", ".KYYYYYKKYYYYYK.", ".KYYYYKyyKYYYYK.", ".KYYYYYKKYYYYYK.", ".KYYYYYKKYYYYYK.",
      ".KyyyyyyyyyyyyK.", ".KKKKKKKKKKKKKK.", "................", "................"],
    heart: [
      "................", "................", "..KKK....KKK....", ".KPPPK..KPPPK...", "KPWPPPKKPPPPPK..", "KPWPPPPPPPPPPK..",
      "KPPPPPPPPPPPPK..", ".KPPPPPPPPPPK...", "..KPPPPPPPPK....", "...KPPPPPPK.....", "....KPPPPK......", ".....KPPK.......",
      "......KK........", "................", "................", "................"],
    bowl: [
      "................", "....c..c..c.....", "...c..c..c......", "....c..c..c.....", "................", "..KKKKKKKKKKKK..",
      ".KWWWWWWWWWWWWK.", ".KWWWWWWWWWWWWK.", "KBBBBBBBBBBBBBBK", "KBLBBBBBBBBBBBBK", ".KBBBBBBBBBBBBK.", "..KBBBBBBBBBBK..",
      "...KKBBBBBBKK...", ".....KbbbbK.....", ".....KKKKKK.....", "................"],
    milk: [
      "................", "......KKKK......", ".....KWWWWK.....", "....KWWWWWWK....", "...KKKKKKKKKK...", "...KWWWWWWWWK...",
      "...KWBBBBBBWK...", "...KWBWWWWBWK...", "...KWBWBBWBWK...", "...KWBWWWWBWK...", "...KWBBBBBBWK...", "...KWWWWWWWWK...",
      "...KLLLLLLLLK...", "...KLLLLLLLLK...", "...KKKKKKKKKK...", "................"],
    flask: [
      "................", "......KKKK......", "......KWWK......", "......KWWK......", "......KWWK......", ".....KWWWWK.....",
      "....KWWWWWWK....", "...KWWWWWWWWK...", "..KGGGGGGGGGGK..", "..KGGWGGGGGGGK..", ".KGGGGGGGGWGGGK.", ".KGGGGGGGGGGGGK.",
      ".KGGGWGGGGGGGGK.", ".KggggggggggggK.", "..KKKKKKKKKKKK..", "................"],
    tablet: [
      "................", "..KKKKKKKKKKKK..", "..KccccccccccK..", "..KcBBBBBBBBcK..", "..KcBLLBBBBBcK..", "..KcBLBBBBBBcK..",
      "..KcBBBBBBBBcK..", "..KcBBBBBBBBcK..", "..KcBBBBBBBBcK..", "..KcBBBBBBBBcK..", "..KcBBBBBBBBcK..", "..KcBBBBBBBBcK..",
      "..KccccccccccK..", "..KccccKKccccK..", "..KKKKKKKKKKKK..", "................"],
    mic: [
      "................", "......KKKK......", ".....KccccK.....", "....KcWccccK....", "....KccccccK....", "....KcKcKccK....",
      "....KccccccK....", "....KcKcKccK....", "..K.KccccccK.K..", "..K..KccccK..K..", "...K..KKKK..K...", "....KK....KK....",
      "......KKKK......", ".......KK.......", ".....KKKKKK.....", "................"],
  };

  const cache = {};
  // 같은 색이 이어진 칸은 하나의 네모로 합쳐서 그려요
  function svg(name, cls) {
    const map = S[name];
    if (!map) return "";
    if (!cache[name]) {
      let r = "";
      map.forEach((row, y) => {
        let x = 0;
        while (x < 16) {
          const ch = row[x];
          if (!ch || ch === ".") { x++; continue; }
          let w = 1;
          while (row[x + w] === ch) w++;
          r += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="1" fill="' + PAL[ch] + '"/>';
          x += w;
        }
      });
      cache[name] = r;
    }
    return '<svg class="px ' + (cls || "") + '" viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + cache[name] + "</svg>";
  }

  // 흐릿한 교실 배경 (창문 · 칠판 · 책상)
  function classroom() {
    const r = (x, y, w, h, c) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
    let s = r(0, 0, 160, 90, "#f4e6cf") + r(0, 0, 160, 8, "#e9d6b6") + r(0, 62, 160, 28, "#d9a46e") + r(0, 62, 160, 2, "#b47a48");
    for (let i = 0; i < 160; i += 16) s += r(i, 64, 1, 26, "#c48f5b");
    s += r(4, 12, 44, 40, "#8a5a36") + r(6, 14, 19, 36, "#cfe9ff") + r(27, 14, 19, 36, "#cfe9ff") + r(6, 14, 19, 8, "#e9f6ff") + r(27, 14, 19, 8, "#e9f6ff");
    s += r(96, 14, 60, 30, "#6b4a2e") + r(98, 16, 56, 26, "#3f6b4f") + r(104, 22, 20, 1, "#cfe3d6") + r(104, 26, 30, 1, "#cfe3d6") + r(104, 30, 14, 1, "#cfe3d6");
    s += r(58, 14, 22, 26, "#fff7e6") + r(60, 16, 18, 3, "#ffd2a1") + r(60, 21, 18, 3, "#b9dcff") + r(60, 26, 18, 3, "#b6e6a6");
    [[10, 70], [44, 72], [78, 70], [112, 72], [140, 70]].forEach(([x, y]) => { s += r(x, y, 22, 6, "#b07a4a") + r(x + 2, y + 6, 2, 12, "#7a4a26") + r(x + 18, y + 6, 2, 12, "#7a4a26"); });
    s += r(130, 46, 6, 10, "#7a4a26") + r(126, 38, 14, 9, "#6cc35f");
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">' + s + "</svg>");
  }

  window.PX = { svg, classroom, names: Object.keys(S) };
})();

/* =====================================================================
   허브 : 기능(모듈)을 등록하면 선생님·학생 메인 화면에 버튼이 생겨요
   ---------------------------------------------------------------------
   새 기능 붙이는 법
     1) js/modules/새기능.js 를 만들고 Hub.register({...}) 로 등록
     2) teacher.html · student.html 에 <script src="js/modules/새기능.js"></script> 한 줄 추가
   Hub.register({
     id: "music", order: 40, icon: "letter", color: "pink", title: "음악 편지",
     teacher: { desc: "신청곡 승인", badge: (ctx) => 3, render: (el, ctx) => {...} },
     student: { desc: "포인트로 신청", badge: (ctx) => 0, render: (el, ctx) => {...} }
   })
   ===================================================================== */
(function () {
  const Hub = (window.Hub = { modules: [] });
  Hub.register = function (m) {
    Hub.modules = Hub.modules.filter((x) => x.id !== m.id).concat([m]).sort((a, b) => (a.order || 99) - (b.order || 99));
  };
  const ord = (m, side) => (m[side].order != null ? m[side].order : m.order != null ? m.order : 99);
  Hub.for = (side) => Hub.modules.filter((m) => m[side]).sort((a, b) => ord(a, side) - ord(b, side));
  const val = (v, ctx) => (typeof v === "function" ? v(ctx) : v);
  Hub.val = val;
  Hub.canSee = (m, side, ctx) => { try { return !m[side].visible || !!m[side].visible(ctx); } catch (e) { return false; } };
  Hub.get = (id) => Hub.modules.find((m) => m.id === id);

  // 메인 화면 버튼 (카드 타일)
  Hub.tiles = function (side, ctx) {
    return '<div class="cards tiles">' + Hub.for(side).filter((m) => { try { return !m[side].visible || m[side].visible(ctx); } catch (e) { return false; } }).map((m) => {
      let badge = 0;
      try { badge = m[side].badge ? m[side].badge(ctx) : 0; } catch (e) {}
      return '<a class="pcard tile ' + (m.color || "sky") + '" href="#' + m.id + '" data-mod="' + m.id + '">' + (badge ? '<span class="badge">' + badge + "</span>" : "") +
        PX.svg(val(m[side].icon, ctx) || m.icon) + "<span>" + C.esc(val(m[side].title, ctx) || m.title) + '</span><span class="sub">' + C.esc(val(m[side].desc, ctx) || "") + "</span></a>";
    }).join("") + "</div>";
  };
})();

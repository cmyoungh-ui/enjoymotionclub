/* ============================================================================
 * 엔모클 스텟 차트 그리기 도구 (Canvas)
 * ----------------------------------------------------------------------------
 * admin.html(카톡 리포트·포토카드)과 app.html(회원 앱 내 기록)이 함께 쓴다.
 * 디자인 기준: 딥그린 #2D5A4C · 골드 #EAB308 · 크림 #FAF8F4 · 차콜 #1E293B
 *
 *   EnmoChart.font(size, weight, stack?)   → canvas font 문자열
 *   EnmoChart.text(ctx, str, x, y, o)      → 자간(tracking)·기준점(anchor) 지원 글자
 *   EnmoChart.measure(ctx, str, o)         → 자간 포함 폭
 *   EnmoChart.wrap(ctx, str, o, maxW)      → 줄바꿈된 줄 배열
 *   EnmoChart.roundRect(ctx, x, y, w, h, r, fill, stroke, lw)
 *   EnmoChart.radar(ctx, o)                → 5대 스텟 오각형 (1차 점선 vs 2차 실선)
 *   EnmoChart.legend(ctx, xRight, y, o)    → 1차/2차 범례
 *   EnmoChart.vGradient(ctx, w, h, stops)
 *   EnmoChart.glow(ctx, blobs)             → 은은한 빛 번짐
 *   EnmoChart.cover(ctx, img, dx, dy, dw, dh, focus)
 * ==========================================================================*/
(function (global) {
  'use strict';

  var STACK = '"Pretendard Variable", Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  var C = {
    cream:     '#FAF8F4',
    creamDeep: '#F4EFE4',
    ink:       '#1E293B',
    inkSoft:   '#5A6570',
    muted:     '#8C9591',
    gold:      '#EAB308',
    goldDeep:  '#A17808',
    goldPale:  '#FBF0CC',
    green:     '#2D5A4C',
    greenSoft: '#608072',
    hair:      '#E4DCCB',
    track:     '#ECE6D8',
    white:     '#FFFFFF',
    neg:       '#B05442',
    negPale:   '#F9E7E1',
    negDeep:   '#923E2E'
  };

  function rgba(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function font(size, weight, stack) {
    return (weight || 400) + ' ' + (Math.round(size * 100) / 100) + 'px ' + (stack || STACK);
  }

  /* ---- 자간(tracking)·기준점(anchor) 지원 글자 그리기 -------------------
   * anchor: 'ls' 왼쪽/베이스라인, 'ms' 가운데/베이스라인, 'rs' 오른쪽/베이스라인
   *         'lm' 왼쪽/세로중앙, 'mm' 가운데/세로중앙, 'rm' 오른쪽/세로중앙
   *         'mt' 가운데/위
   * ---------------------------------------------------------------------- */
  function measure(ctx, text, o) {
    o = o || {};
    text = String(text == null ? '' : text);
    if (!text) return 0;
    ctx.font = o.font;
    var w = ctx.measureText(text).width;
    var tr = o.tracking || 0;
    if (tr) w += tr * Math.max(0, text.length - 1);
    return w;
  }

  function text(ctx, str, x, y, o) {
    o = o || {};
    str = String(str == null ? '' : str);
    if (!str) return;
    ctx.font = o.font;
    ctx.fillStyle = o.fill || C.ink;
    var anchor = o.anchor || 'ls';
    ctx.textBaseline = anchor[1] === 'm' ? 'middle' : (anchor[1] === 't' ? 'top' : 'alphabetic');
    var tr = o.tracking || 0;

    if (!tr) {
      ctx.textAlign = anchor[0] === 'm' ? 'center' : (anchor[0] === 'r' ? 'right' : 'left');
      ctx.fillText(str, x, y);
      return;
    }
    var total = measure(ctx, str, o);
    var sx = x - (anchor[0] === 'm' ? total / 2 : anchor[0] === 'r' ? total : 0);
    ctx.textAlign = 'left';
    for (var i = 0; i < str.length; i++) {
      ctx.fillText(str[i], sx, y);
      sx += ctx.measureText(str[i]).width + tr;
    }
  }

  function wrap(ctx, str, o, maxW) {
    str = String(str || '').replace(/\r/g, '');
    var out = [], cur = '';
    str.split('\n').forEach(function (para) {
      if (!para) { if (cur) { out.push(cur); cur = ''; } return; }
      para.split(' ').forEach(function (word) {
        var cand = (cur + ' ' + word).trim();
        if (measure(ctx, cand, o) <= maxW) { cur = cand; return; }
        if (cur) { out.push(cur); cur = ''; }
        if (measure(ctx, word, o) <= maxW) { cur = word; return; }
        for (var i = 0; i < word.length; i++) {
          if (measure(ctx, cur + word[i], o) <= maxW) cur += word[i];
          else { out.push(cur); cur = word[i]; }
        }
      });
      if (cur) { out.push(cur); cur = ''; }
    });
    return out;
  }

  function roundRect(ctx, x, y, w, h, r, fill, stroke, lw) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }

  function polyline(ctx, pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
  }

  /* ---- 세로 그라데이션: stops = [[위치0~1, 색], ...] -------------------- */
  function vGradient(ctx, w, h, stops) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(function (s) { g.addColorStop(Math.max(0, Math.min(1, s[0])), s[1]); });
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* ---- 은은한 빛 번짐: blobs = [[x, y, 반지름, 색, 최대 알파(0~1)]] ---- */
  function glow(ctx, blobs) {
    blobs.forEach(function (b) {
      var x = b[0], y = b[1], r = b[2], col = b[3], a = b[4];
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(col, a));
      g.addColorStop(0.35, rgba(col, a * 0.45));
      g.addColorStop(0.7, rgba(col, a * 0.12));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }

  /* ---- 사진을 비율 유지 크롭으로 채우기 --------------------------------- */
  function cover(ctx, img, dx, dy, dw, dh, focus) {
    var fx = (focus && focus[0] != null) ? focus[0] : 0.5;
    var fy = (focus && focus[1] != null) ? focus[1] : 0.5;
    var s = Math.max(dw / img.width, dh / img.height);
    var sw = dw / s, sh = dh / s;
    var sx = (img.width - sw) * Math.max(0, Math.min(1, fx));
    var sy = (img.height - sh) * Math.max(0, Math.min(1, fy));
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  /* ---- 1차/2차 범례 ---------------------------------------------------- */
  function legend(ctx, xRight, y, o) {
    o = o || {};
    var k = o.k || 1;
    var f2 = font(15.5 * k, 600), f1 = font(15.5 * k, 500);
    var x = xRight;
    text(ctx, '2차', x, y, { font: f2, fill: C.greenSoft, anchor: 'rm' });
    x -= measure(ctx, '2차', { font: f2 }) + 12 * k;
    ctx.strokeStyle = C.green; ctx.lineWidth = 3.2 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 26 * k, y); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = C.gold;
    ctx.beginPath(); ctx.arc(x - 12.8 * k, y, 3.2 * k, 0, Math.PI * 2); ctx.fill();

    x -= 26 * k + 26 * k;
    text(ctx, '1차', x, y, { font: f1, fill: C.muted, anchor: 'rm' });
    x -= measure(ctx, '1차', { font: f1 }) + 12 * k;
    ctx.save();
    ctx.strokeStyle = rgba('#8C9892', 0.92); ctx.lineWidth = 2 * k;
    ctx.setLineDash([6 * k, 4.5 * k]);
    ctx.beginPath(); ctx.moveTo(x - 26 * k, y); ctx.lineTo(x, y); ctx.stroke();
    ctx.restore();
  }

  /* ---- 5대 스텟 레이더 --------------------------------------------------
   * o = { cx, cy, rad, stats, k (배율), labelMode:'full'|'app', showLegend }
   * stats: [{name, before, after}, ...]
   * ---------------------------------------------------------------------- */
  function radar(ctx, o) {
    var stats = o.stats || [];
    var n = stats.length;
    if (!n) return;
    var cx = o.cx, cy = o.cy, rad = o.rad;
    var k = o.k || (rad / 168);
    var angles = [], i;
    for (i = 0; i < n; i++) angles.push(90 - i * (360 / n));

    function pt(idx, value) {
      var a = angles[idx] * Math.PI / 180;
      var r = rad * Math.max(0, Math.min(100, value)) / 100;
      return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    }

    /* 그리드 */
    ctx.lineJoin = 'round';
    [[25, '#F0EADE'], [50, '#EBE4D6'], [75, '#E6DECE'], [100, '#DCD3BF']].forEach(function (lv) {
      var pts = [];
      for (var j = 0; j < n; j++) {
        var a = angles[j] * Math.PI / 180;
        pts.push([cx + rad * lv[0] / 100 * Math.cos(a), cy - rad * lv[0] / 100 * Math.sin(a)]);
      }
      polyline(ctx, pts, true);
      ctx.strokeStyle = lv[1];
      ctx.lineWidth = Math.max(1, 1.1 * k);
      ctx.stroke();
    });
    for (i = 0; i < n; i++) {
      var a2 = angles[i] * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + rad * Math.cos(a2), cy - rad * Math.sin(a2));
      ctx.strokeStyle = '#E8E1D2';
      ctx.lineWidth = Math.max(1, 1.0 * k);
      ctx.stroke();
    }

    var beforePts = [], afterPts = [];
    for (i = 0; i < n; i++) {
      beforePts.push(pt(i, stats[i].before));
      afterPts.push(pt(i, stats[i].after));
    }

    /* 반투명 채움 */
    polyline(ctx, beforePts, true);
    ctx.fillStyle = rgba('#92A098', 0.14);
    ctx.fill();
    polyline(ctx, afterPts, true);
    ctx.fillStyle = rgba(C.green, 0.20);
    ctx.fill();

    /* 1차: 회색 점선 */
    ctx.save();
    polyline(ctx, beforePts, true);
    ctx.strokeStyle = '#7E8A84';
    ctx.lineWidth = 2.4 * k;
    ctx.setLineDash([8 * k, 5.5 * k]);
    ctx.stroke();
    ctx.restore();

    /* 2차: 딥그린 실선 */
    polyline(ctx, afterPts, true);
    ctx.strokeStyle = C.green;
    ctx.lineWidth = 3.4 * k;
    ctx.stroke();

    /* 꼭짓점 마커 */
    afterPts.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 7.5 * k, 0, Math.PI * 2);
      ctx.fillStyle = C.white; ctx.fill();
      ctx.strokeStyle = C.green; ctx.lineWidth = 2.6 * k; ctx.stroke();
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = C.gold; ctx.fill();
    });

    /* 축 라벨 */
    var nameSize = o.nameSize != null ? o.nameSize : 23;
    var scoreOnly = o.valueStyle === 'score';
    var valSize = o.valSize != null ? o.valSize : (scoreOnly ? 18 : 16.5);
    var s = nameSize / 23;
    var valWeight = scoreOnly ? 700 : 500;
    var strongCol = o.valueColor || C.green;

    for (i = 0; i < n; i++) {
      var a3 = angles[i] * Math.PI / 180;
      var ca = Math.cos(a3), sa = Math.sin(a3);
      var pad = 12 * s;
      var vx = cx + (rad + pad) * ca, vy = cy - (rad + pad) * sa;
      var st = stats[i];
      var d = (st.after - st.before);
      var dTxt = d > 0 ? '+' + d : (d < 0 ? '' + d : '±0');
      var valCol = scoreOnly ? strongCol : (d > 0 ? C.green : (d < 0 ? C.neg : C.muted));
      var nA, nX, nY, vA, vX, vY;

      if (Math.abs(ca) < 0.6 && sa >= 0.5) {          /* 위 */
        nX = vx; nY = vy - 46 * s; vX = vx; vY = vy - 22 * s; nA = 'ms'; vA = 'ms';
      } else if (Math.abs(ca) < 0.6 && sa <= -0.5) {  /* 아래 */
        nX = vx; nY = vy + 40 * s; vX = vx; vY = vy + 62 * s; nA = 'ms'; vA = 'ms';
      } else if (ca > 0) {                            /* 오른쪽 */
        nX = vx + 4 * s; nY = vy - 4 * s; vX = vx + 4 * s; vY = vy + 20 * s; nA = 'ls'; vA = 'ls';
      } else {                                        /* 왼쪽 */
        nX = vx - 4 * s; nY = vy - 4 * s; vX = vx - 4 * s; vY = vy + 20 * s; nA = 'rs'; vA = 'rs';
      }
      text(ctx, st.name, nX, nY, { font: font(nameSize, 600), fill: C.ink, anchor: nA });
      var valStr = scoreOnly ? String(st.after) : (st.after + ' (' + dTxt + ')');
      text(ctx, valStr, vX, vY, { font: font(valSize, valWeight), fill: valCol, anchor: vA });
    }

    if (o.showLegend) legend(ctx, o.legendX || (cx + rad), o.legendY || (cy - rad - 40), { k: k });
  }

  global.EnmoChart = {
    C: C,
    STACK: STACK,
    rgba: rgba,
    font: font,
    text: text,
    measure: measure,
    wrap: wrap,
    roundRect: roundRect,
    polyline: polyline,
    vGradient: vGradient,
    glow: glow,
    cover: cover,
    legend: legend,
    radar: radar
  };

})(typeof window !== 'undefined' ? window : this);

/* Stick-figure renderer for exercise form drawings.
   A pose is a set of joint points in a 150 x 130 box (floor at y = 124).
   h = head, n = neck, sh/sh2 = shoulders (default n), hp = hip,
   e/w = front elbow/hand, e2/w2 = back elbow/hand,
   k/f = front knee/foot, k2/f2 = back knee/foot.
   fv: 1 = front view (both limbs drawn bright). nf: 1 = no floor line. */
(function () {
  var FRONT = '#E8E8E6', BACK = '#7C818A', GOLD = '#F2B632', GREY = '#4A4E57', BLUE = '#60A5FA';

  function pt(p, k) {
    var v = p[k];
    if (!v) {
      if (k === 'sh' || k === 'sh2') v = p.sh || p.n;
      else if (k === 'e2') v = p.e; else if (k === 'w2') v = p.w;
      else if (k === 'k2') v = p.k; else if (k === 'f2') v = p.f;
    }
    return v;
  }
  function line(a, b, c, w) {
    if (!a || !b) return '';
    return '<path d="M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1] + '" stroke="' + c + '" stroke-width="' + w + '"/>';
  }
  function poly(pts, c, w) {
    pts = pts.filter(Boolean);
    if (pts.length < 2) return '';
    return '<path d="M' + pts.map(function (q) { return q[0] + ' ' + q[1]; }).join('L') + '" stroke="' + c + '" stroke-width="' + w + '" fill="none"/>';
  }
  function at(p, spot) { return typeof spot === 'string' ? pt(p, spot) : spot; }

  function prop(p, x) {
    var t = x[0], a = x[1], c, q, r;
    switch (t) {
      case 'db': // dumbbell at hand: ['db', 'w'|[x,y], 'v'|'h']
        q = at(p, a); if (!q) return '';
        return x[2] === 'v'
          ? '<path d="M' + q[0] + ' ' + (q[1] - 7) + 'V' + (q[1] + 7) + '" stroke="' + GOLD + '" stroke-width="7"/>'
          : '<path d="M' + (q[0] - 7) + ' ' + q[1] + 'H' + (q[0] + 7) + '" stroke="' + GOLD + '" stroke-width="7"/>';
      case 'kb':
        q = at(p, a); if (!q) return '';
        return '<circle cx="' + q[0] + '" cy="' + (q[1] + 8) + '" r="6.5" fill="' + GOLD + '"/><path d="M' + (q[0] - 4) + ' ' + (q[1] + 4) + 'Q' + q[0] + ' ' + (q[1] - 4) + ' ' + (q[0] + 4) + ' ' + (q[1] + 4) + '" stroke="' + GOLD + '" stroke-width="2.5" fill="none"/>';
      case 'mb':
        q = at(p, a); r = x[2] || 7; if (!q) return '';
        return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + r + '" fill="' + GOLD + '"/>';
      case 'wheel':
        q = at(p, a); if (!q) return '';
        return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="7" stroke="' + GOLD + '" stroke-width="4" fill="none"/>';
      case 'bench': // ['bench', x1, x2, y]
        return '<path d="M' + a + ' ' + x[3] + 'H' + x[2] + 'M' + (a + 8) + ' ' + x[3] + 'V124M' + (x[2] - 8) + ' ' + x[3] + 'V124" stroke="' + GREY + '" stroke-width="5"/>';
      case 'box': // ['box', x, y, w, h]
        return '<rect x="' + a + '" y="' + x[2] + '" width="' + x[3] + '" height="' + x[4] + '" rx="2" stroke="' + GREY + '" stroke-width="4" fill="#1F2227"/>';
      case 'bar': // pull-up bar ['bar', y]
        return '<path d="M16 ' + a + 'H134" stroke="' + GREY + '" stroke-width="6"/>';
      case 'cable': // ['cable', x, pulleyY, toSpot]
        q = at(p, x[3]);
        return '<rect x="' + (a - 5) + '" y="-12" width="10" height="136" rx="2" fill="#2A2D33"/><circle cx="' + a + '" cy="' + x[2] + '" r="4" fill="' + GREY + '"/>' +
          (q ? '<path d="M' + a + ' ' + x[2] + 'L' + q[0] + ' ' + q[1] + '" stroke="' + GOLD + '" stroke-width="2.5" stroke-dasharray="5 4"/>' : '');
      case 'band': // ['band', spotA, spotB]
        q = at(p, a); r = at(p, x[2]); if (!q || !r) return '';
        return '<path d="M' + q[0] + ' ' + q[1] + 'L' + r[0] + ' ' + r[1] + '" stroke="' + BLUE + '" stroke-width="3"/>';
      case 'rope': // line from spot to fixed point, gold
        q = at(p, a); r = at(p, x[2]); if (!q || !r) return '';
        return '<path d="M' + q[0] + ' ' + q[1] + 'L' + r[0] + ' ' + r[1] + '" stroke="' + GOLD + '" stroke-width="3"/>';
      case 'arrow': // ['arrow', [x1,y1], [x2,y2]]
        q = x[2]; c = Math.atan2(q[1] - a[1], q[0] - a[0]);
        var h1 = [q[0] - 7 * Math.cos(c - 0.5), q[1] - 7 * Math.sin(c - 0.5)], h2 = [q[0] - 7 * Math.cos(c + 0.5), q[1] - 7 * Math.sin(c + 0.5)];
        return '<path d="M' + a[0] + ' ' + a[1] + 'L' + q[0] + ' ' + q[1] + 'M' + h1[0].toFixed(1) + ' ' + h1[1].toFixed(1) + 'L' + q[0] + ' ' + q[1] + 'L' + h2[0].toFixed(1) + ' ' + h2[1].toFixed(1) + '" stroke="' + BLUE + '" stroke-width="2.5" fill="none"/>';
      case 'path': // ['path', d, color, width, fill]
        c = { g: GOLD, m: GREY, w: FRONT, b: BLUE, d: '#2A2D33' }[x[2] || 'm'] || x[2];
        return '<path d="' + a + '" stroke="' + c + '" stroke-width="' + (x[3] || 4) + '" fill="' + (x[4] || 'none') + '"/>';
      case 'text':
        return '<text x="' + a[0] + '" y="' + a[1] + '" fill="#A3A6AD" font-size="11" font-family="Inter, sans-serif" text-anchor="middle" stroke="none">' + x[2] + '</text>';
    }
    return '';
  }

  function figure(pose, props, label) {
    var p = pose || {}, out = [], props2 = props || [];
    var under = props2.filter(function (x) { return ['bench', 'box', 'bar', 'cable', 'path', 'text'].indexOf(x[0]) >= 0; });
    var over = props2.filter(function (x) { return under.indexOf(x) < 0; });
    if (!p.nf) out.push('<path d="M4 124H146" stroke="#34373D" stroke-width="3"/>');
    under.forEach(function (x) { out.push(prop(p, x)); });
    if (p.raw) { out.push(p.raw); }
    else if (p.hp) {
      var backC = p.fv ? FRONT : BACK;
      out.push(poly([pt(p, 'hp2') || p.hp, pt(p, 'k2'), pt(p, 'f2')], backC, 4.5));
      out.push(poly([pt(p, 'sh2'), pt(p, 'e2'), pt(p, 'w2')], backC, 4));
      out.push(line(p.n, p.hp, FRONT, 5.5));
      if (p.sh && p.sh2 && p.fv) out.push(line(p.sh, p.sh2, FRONT, 5));
      out.push(poly([p.hp, p.k, p.f], FRONT, 5));
      if (p.toe) out.push(line(p.f, p.toe, FRONT, 4));
      if (p.toe2) out.push(line(pt(p, 'f2'), p.toe2, backC, 4));
      out.push(poly([pt(p, 'sh'), p.e, p.w], FRONT, 4.5));
      if (p.h) out.push('<circle cx="' + p.h[0] + '" cy="' + p.h[1] + '" r="8.5" fill="' + FRONT + '"/>');
    }
    over.forEach(function (x) { out.push(prop(p, x)); });
    return '<svg viewBox="0 -16 150 146" width="150" height="146" role="img" aria-label="' + (label || 'Exercise position') + '" fill="none" stroke-linecap="round" stroke-linejoin="round">' + out.join('') + '</svg>';
  }

  window.Figures = { figure: figure };
})();

/* Malt das Panorama eines Tages auf Canvas: Himmel, sieben Bergketten, Wald und Wiesen, darüber getrennt Nebel und Lichter.
   Die Jahreszeit kommt als Gewichtung { winter, spring, summer, autumn } (Summe 1, siehe season in logic.js). */
(function () {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c.map(v => v | 0)},${a})`;
  function noise(seed) {
    const p = new Float32Array(65536); let a = seed * 7919 + 13;
    for (let i = 0; i < 65536; i++) { a = (Math.imul(a, 1664525) + 1013904223) | 0; p[i] = (a >>> 8) / 16777216; }
    const at = (x, y) => p[((y & 255) << 8) | (x & 255)];
    const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = at(X, Y), b = at(X + 1, Y), c = at(X, Y + 1), d = at(X + 1, Y + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    return { n, f(x, y, o = 5) { let r = 0, k = 1, t = 0; for (let i = 0; i < o; i++) { r += n(x, y) * k; t += k; k *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return r / t; } };
  }
  /* Farben je Jahreszeit und Tageslicht. sky: oben bis Horizont, glow: Sonne oder Mond, fog: Nebel. */
  const P = {
    winter: {
      dawn: { sky: ['#3f5b7c', '#8a9fbb', '#e2b6b8', '#f8dccb'], glow: '#ffdcc2', fog: '#dcd3da', sun: [.7, .5] },
      day: { sky: ['#33699a', '#74a5c7', '#b5d2e3', '#e8f1f5'], glow: '#fffaf0', fog: '#dde8ef', sun: [.27, .4] },
      dusk: { sky: ['#1d2c4b', '#545f89', '#b586a4', '#f2bba8'], glow: '#ffcfae', fog: '#a9a3b8', sun: [.33, .5] },
      night: { sky: ['#060d1a', '#0f213a', '#23425f', '#4a6f8d'], glow: '#dbe9f6', fog: '#5a748a', sun: [.8, .36] }
    },
    spring: {
      dawn: { sky: ['#547a99', '#a0bac1', '#f1cdbc', '#fce7cf'], glow: '#ffe8c2', fog: '#eadfd6', sun: [.7, .47] },
      day: { sky: ['#3479aa', '#70accb', '#b2d9e1', '#ebf4e6'], glow: '#fffbe2', fog: '#dfeae4', sun: [.3, .34] },
      dusk: { sky: ['#293f5e', '#697997', '#d99da2', '#f7ccac'], glow: '#ffd3a2', fog: '#b5a5a8', sun: [.34, .51] },
      night: { sky: ['#091423', '#142d47', '#2a4c63', '#4d7886'], glow: '#d6e6ea', fog: '#4f6d74', sun: [.8, .37] }
    },
    summer: {
      dawn: { sky: ['#4a7790', '#9cb8ad', '#f4cb90', '#fee6b2'], glow: '#ffe3a0', fog: '#ecdcc0', sun: [.7, .45] },
      day: { sky: ['#1c68a2', '#4a9ac8', '#98cbdc', '#e6f0dc'], glow: '#fff6cf', fog: '#dce7e0', sun: [.32, .27] },
      dusk: { sky: ['#2b385b', '#7c6784', '#e78d62', '#ffcb78'], glow: '#ffc472', fog: '#b79a90', sun: [.35, .5] },
      night: { sky: ['#0a1530', '#182e4e', '#31546d', '#6d8d8a'], glow: '#f2e6c8', fog: '#566f74', sun: [.8, .38] }
    },
    autumn: {
      dawn: { sky: ['#586978', '#a7a49d', '#e4b482', '#f6d8a8'], glow: '#ffdb9e', fog: '#e7d5c0', sun: [.7, .5] },
      day: { sky: ['#42708d', '#86a5ae', '#cccfbd', '#f2e6c6'], glow: '#fff0c4', fog: '#e4dfcf', sun: [.29, .39] },
      dusk: { sky: ['#292b40', '#6c5562', '#cb7650', '#f5af64'], glow: '#ffb765', fog: '#b0968a', sun: [.34, .52] },
      night: { sky: ['#090f18', '#17232f', '#35464f', '#636f6d'], glow: '#f0dfbf', fog: '#5e6a6b', sun: [.8, .37] }
    }
  };
  /* Womit das Licht die Landschaft einfärbt */
  const LIGHT = { dawn: [.95, .8, .74], day: [1, 1, .97], dusk: [.8, .58, .56], night: [.2, .29, .4] };
  /* line: Schneegrenze (klein = tief), clouds: Breite, Höhe, Schwelle, Dichte */
  const LAND = {
    winter: { meadow: '#7d8a80', rock: '#59636f', fir: '#2f4a4c', larch: '#6d6458', line: -1.3, clouds: [64, 8, .53, 120] },
    spring: { meadow: '#829c5c', rock: '#6f7a78', fir: '#345a48', larch: '#8fae66', line: .55, clouds: [27, 13, .53, 190] },
    summer: { meadow: '#6f8c4e', rock: '#747d79', fir: '#2c5240', larch: '#5f8a4c', line: .95, clouds: [30, 12, .56, 200] },
    autumn: { meadow: '#a08c4c', rock: '#776f68', fir: '#36503f', larch: '#dd9f3a', line: .82, clouds: [72, 10, .48, 150] }
  };
  const LEAF = { spring: ['#9fb86a', '#8aab5c', '#ecd0d3', '#a9bd74', '#f3e6e4', '#7fa25a', '#b3c07c'], summer: ['#5d8a3e', '#4d7a38', '#6f9a48', '#557f45', '#7ba04e'], autumn: ['#e0a032', '#d17a2c', '#b9522b', '#e8b94a', '#a8662f'] };
  const FLOWERS = { spring: ['#fff6e8', '#f7d85a', '#e9b6d6'], summer: ['#e2553d', '#fff3d6', '#7f8fe0'] };
  const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
  const blend = (w, get) => { let o; SEASONS.forEach(s => { if (!w[s]) return; const v = get(s); o = v.map((x, i) => (o ? o[i] : 0) + x * w[s]); }); return o; };
  const look = (kind, w) => {
    const c = f => blend(w, s => hex(f(s)));
    return { sky: [0, 1, 2, 3].map(i => c(s => P[s][kind].sky[i])), glow: c(s => P[s][kind].glow), fog: c(s => P[s][kind].fog), sun: blend(w, s => P[s][kind].sun), meadow: c(s => LAND[s].meadow), rock: c(s => LAND[s].rock), fir: c(s => LAND[s].fir), line: blend(w, s => [LAND[s].line])[0], clouds: blend(w, s => LAND[s].clouds), night: kind === 'night', light: LIGHT[kind] };
  };
  const main = w => SEASONS.reduce((a, b) => w[b] > w[a] ? b : a);
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const mul = (c, l, k = 1) => c.map((v, i) => Math.min(255, v * l[i] * k)), step = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  const cache = new Map(), N = 7, HAZE = [.62, .5, .37, .26, .17, .08, 0], DIM = [1, 1, .97, .92, .84, .7, .48], SNOW = hex('#f3f7fc'), SHADE = hex('#8eabcf');

  /* ---- Bäume: je Ebene ein paar vorgemalte Exemplare ---- */
  function conifer(h, col, lit, snow, side, rnd) {
    const w = h * .46, c = make(w + 2, h + 2), g = c.getContext('2d'), m = w / 2 + 1, n = h > 40 ? 8 : h > 22 ? 6 : 4;
    g.fillStyle = css(mul(col, [.5, .45, .45])); g.fillRect(m - h * .018, h * .86, h * .036, h * .14);
    for (let i = n - 1; i >= 0; i--) {
      const t = (i + 1) / n, y = h * (.08 + t * .82), r = w / 2 * (t * .92 + .08) * (.84 + rnd() * .3), up = h * (.9 / n + .07);
      const tier = (x0, x1, f, dy = 0) => { g.fillStyle = f; g.beginPath(); g.moveTo(m, y - up - dy); g.lineTo(m + x1, y - dy); g.quadraticCurveTo(m + (x0 + x1) / 2, y - h * .035 - dy, m + x0, y - dy); g.closePath(); g.fill(); };
      tier(-r, r, css(mul(col, [.72, .74, .8]))); side < 0 ? tier(-r, -r * .05, css(lit)) : tier(r * .05, r, css(lit));
      if (snow > .05) { const s = snow * (.75 + rnd() * .25), k = side < 0 ? [-r * .92, r * .35 * s] : [-r * .35 * s, r * .92]; g.globalAlpha = Math.min(1, .35 + s * .6); tier(k[0] * s, k[1] * s, css(snowLit), h * .045); g.globalAlpha = 1; }
    }
    return c;
  }
  let snowLit = SNOW;
  function crown(h, col, side, rnd) {
    const w = h * .86, c = make(w + 2, h + 2), g = c.getContext('2d'), m = w / 2 + 1; g.fillStyle = css(mul(col, [.38, .34, .36])); g.fillRect(m - h * .025, h * .6, h * .05, h * .4);
    /* Die Krone besteht aus einigen Ästen mit je einem Büschel Laub, sonst wirkt sie wie ein Lutscher. */
    const n = h > 40 ? 130 : h > 22 ? 64 : 24, lobes = Array.from({ length: 6 }, (_, i) => [m + (i ? Math.cos(i * 1.26 + rnd()) * w * .24 : 0), h * (i ? .42 + Math.sin(i * 1.26 + rnd()) * .17 : .24), .1 + rnd() * .07]);
    const bs = Array.from({ length: n }, (_, i) => { const a = rnd() * 6.283, q = Math.sqrt(rnd()), o = lobes[i % 6]; return [o[0] + Math.cos(a) * q * h * o[2], o[1] + Math.sin(a) * q * h * o[2] * .85, h * (.03 + rnd() * .05)]; }).sort((a, b) => b[1] - a[1]);
    g.fillStyle = css(mul(col, [.6, .62, .68])); lobes.forEach(o => { g.beginPath(); g.arc(o[0], o[1] + h * .02, h * o[2], 0, 7); g.fill(); });
    bs.forEach(([x, y, r]) => { const l = .5 - side * (m - x) / w * -.9 - (y - h * .4) / h * 1.1; g.fillStyle = css(mul(col, [1, 1, 1], .66 + Math.max(0, Math.min(1, l)) * .36 + rnd() * .1)); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    return c;
  }
  function bare(h, col, snow, rnd) {
    const c = make(h * .9, h + 2), g = c.getContext('2d'); g.lineCap = 'round';
    const go = (x, y, a, l, w, d) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; g.lineWidth = Math.max(.5, w); g.strokeStyle = css(col); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (snow > .3 && w > .7) { g.lineWidth = w * .45; g.strokeStyle = css(snowLit, .8); g.beginPath(); g.moveTo(x, y - w * .4); g.lineTo(X, Y - w * .4); g.stroke(); } if (d) for (let i = 0; i < 3; i++) go(X - (X - x) * i * .22, Y - (Y - y) * i * .22, a + (i - 1) * .55 + (rnd() - .5) * .4, l * (.62 + rnd() * .16), w * .62, d - 1); };
    go(h * .45, h, 0, h * .34, h * .045, h > 40 ? 4 : 3); return c;
  }
  function hut(g, x, y, s, p, tint, snowy) {
    const w = s, h = s * .55, wood = tint([92, 66, 50]), roof = snowy ? snowLit : tint([66, 56, 56]);
    g.fillStyle = css(wood); g.fillRect(x - w / 2, y - h * .5, w, h * 1.15);
    g.fillStyle = css(mul(wood, [.7, .7, .75])); g.fillRect(p.sun[0] < .5 ? x + w * .2 : x - w / 2, y - h * .5, w * .3, h * 1.15);
    g.fillStyle = css(roof); g.beginPath(); g.moveTo(x - w * .66, y - h * .36); g.lineTo(x, y - h * 1.32); g.lineTo(x + w * .66, y - h * .36); g.lineTo(x + w * .56, y - h * .3); g.lineTo(x, y - h * (snowy ? .98 : 1.12)); g.lineTo(x - w * .56, y - h * .3); g.closePath(); g.fill();
    g.fillStyle = css(mul(wood, [.35, .4, .5])); g.fillRect(x - s * .1, y - s * .1, s * .2, s * .2);
  }

  function base(kind, seed, w, W, H, huts) {
    const key = [kind, seed, SEASONS.map(s => w[s].toFixed(3)), W, H, !!huts].join(); if (cache.has(key)) return cache.get(key);
    const c = make(W, H), g = c.getContext('2d', { willReadFrequently: true }), p = look(kind, w), r = noise(seed), S = W > H ? H * .9 : Math.min(W, H * .5), spots = [], side = p.sun[0] < .5 ? -1 : 1;
    let z = seed * 9301 + 49297; const rnd = () => { z = (Math.imul(z, 1103515245) + 12345) & 0x7fffffff; return z / 0x7fffffff; };
    sky(g, p, w, r, rnd, W, H, S, kind);
    /* Höhenlinien aller Ketten */
    const R = [], hz = p.sky[3];
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1), b = H * (.51 + u * u * .3 + u * .1), amp = H * (.15 - .055 * u), fr = (1.5 + u * 1.7) / S, ys = new Float32Array(W + 2);
      for (let x = 0; x < W + 2; x++) { let h = r.f(x * fr + k * 31.7, k * 5.3 + 1, k > 3 ? 4 : 7); h = k > 3 ? 1.02 - (h * 2 - 1) ** 2 * 1.5 - (h - .5) * .5 : 1 - Math.abs(h * 2 - 1) * (1 - u * .5); ys[x] = b - (h - .55) * amp * 2; }
      R.push({ u, b, amp, fr, ys, tree: k > 3 ? S * [.05, .085, .15][k - 4] : 0 });
    }
    /* Plätze für die drei Hütten: dort, wo nichts davorsteht */
    [[4, .27], [5, .66], [3, .8]].forEach(([k, want], i) => {
      let best = -1e9; const s = S * [.034, .046, .026][i];
      for (let x = Math.round(W * .12); x < W * .88; x += 6) { const y = R[k].ys[x] + S * [.05, .07, .06][i]; let room = 1e9; for (let j = k + 1; j < N; j++) for (const d of [-s, 0, s]) room = Math.min(room, R[j].ys[Math.round(x + d)] - R[j].tree * .9 - y); const v = Math.min(room, S * .04) - Math.abs(x / W - want) * S * .16 - Math.abs(R[k].ys[x + 8] - R[k].ys[x - 8]) * .6; if (v > best) { best = v; spots[i] = { k, x, y, s }; } }
    });
    const hv = mix(hz, p.sky[1], p.night ? .3 : .42), lum = p.light, snowy = w.winter + w.spring * .12;
    for (let k = 0; k < N; k++) {
      const { u, b, amp, fr, ys, tree } = R[k], cool = mul(lum, [1 - (1 - DIM[k]) * .62, 1 - (1 - DIM[k]) * .42, 1 - (1 - DIM[k]) * .16]).map(v => Math.min(1.05, v)), tint = (col, l = 1) => mix(mul(col, lum, DIM[k] * l), hz, HAZE[k]); snowLit = mix(mul(SNOW, cool, .96), hz, HAZE[k]);
      let y0 = H, y1 = H; for (const y of ys) y0 = Math.min(y0, y); if (k < N - 1) { y1 = 0; for (const y of R[k + 1].ys) y1 = Math.max(y1, y); y1 = Math.min(H, y1 + 4); }
      /* Fläche in halber Auflösung schattieren, die Kante bleibt scharf */
      const q = 2, tw = Math.ceil(W / q), th = Math.max(1, Math.ceil((y1 - y0) / q) + 2), t = make(tw, th), tg = t.getContext('2d'), im = tg.createImageData(tw, th), D = im.data, F = (k < 4 ? 9 : 5) / S, e = Math.round(S * (k < 4 ? .022 : .07)), line = p.line + k * .09;
      /* Läuft für rund 200.000 Punkte, deshalb nur mit Zahlen statt mit Farb-Arrays */
      const [rr, rg, rb] = mul(p.rock, lum, DIM[k]), [mr, mg, mb] = mul(p.meadow, lum, DIM[k]), sl0 = k < 4 ? mul(SHADE, lum, DIM[k]) : mul(SHADE, cool, .5 + DIM[k] * .5), sl1 = k < 4 ? mul(SNOW, lum, DIM[k]) : mul(SNOW, cool, .5 + DIM[k] * .5), [h0, h1, h2] = hz, [v0, v1, v2_] = hv, hk = HAZE[k] * .8, deep = .74 - u * .5, shear = amp / S * 4.6 * side;
      for (let X = 0; X < tw; X++) {
        const x = Math.min(W, X * q), top = ys[x], sl = (ys[Math.min(W, x + e)] - ys[Math.max(0, x - e)]) / e;
        for (let Y = Math.max(0, Math.floor((top - y0) / q) - 2); Y < th; Y++) {
          const y = y0 + Y * q, dep = Math.max(0, (y - top) / amp); let R0, G0, B0, lit, cover;
          if (k < 4) {
            const alt = (b - y) / amp + .5, wx = x * F + dep * shear + k * 9, wy = y * F * .55 + 40, v = r.f(wx, wy, 4), v2 = r.f(wx + .3 * side, wy, 4);
            lit = Math.min(1, Math.max(0, .5 + side * sl * -.38 * Math.max(.25, 1 - dep) + (v - v2) * 3.4));
            cover = step(-.09, .09, alt + (v - .5) * 1.5 - line - (1 - lit) * .14) * (1 - step(.57, .67, v2) * .6 * step(.15, .5, dep + .25));
            const m = step(.55, -.15, alt + (v - .5) * .8) * .75, l = .66 + lit * .5; R0 = (rr + (mr - rr) * m) * l; G0 = (rg + (mg - rg) * m) * l; B0 = (rb + (mb - rb) * m) * l;
          } else {
            const v = r.f(x * F + dep * .8 + k * 7, y * F * 2.2, 3), l = .6 + (lit = Math.min(1, Math.max(0, .52 + side * sl * -.55 * Math.max(0, 1 - dep * .9) + (v - .5) * 1.1))) * .5;
            cover = step(.42, .6, snowy + (v - .5) * .5); R0 = mr * l; G0 = mg * l; B0 = mb * l;
          }
          if (cover > 0) { R0 += (sl0[0] + (sl1[0] - sl0[0]) * lit - R0) * cover; G0 += (sl0[1] + (sl1[1] - sl0[1]) * lit - G0) * cover; B0 += (sl0[2] + (sl1[2] - sl0[2]) * lit - B0) * cover; }
          R0 += (h0 - R0) * hk; G0 += (h1 - G0) * hk; B0 += (h2 - B0) * hk;
          if (k < 6) { const d = Math.min(1, dep * .62) * deep; R0 += (v0 - R0) * d; G0 += (v1 - G0) * d; B0 += (v2_ - B0) * d; }
          const i = (Y * tw + X) * 4; D[i] = R0; D[i + 1] = G0; D[i + 2] = B0; D[i + 3] = 255;
        }
      }
      tg.putImageData(im, 0, 0); g.save(); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 1.5) g.lineTo(x, ys[Math.round(x)]); g.lineTo(W, H); g.closePath(); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, y0, tw * q, th * q); g.restore();
      const here = huts ? spots.filter(s => s.k === k) : [];
      if (k < 4) here.forEach(s => hut(g, s.x, s.y, s.s, p, tint, snowy > .45));
      if (k > 3) plant(g, k, R[k], here, { p, w, rnd, r, W, H, S, side, tint, snowy, y1 });
      /* Dunst im Tal */
      if (k > 0 && k < N - 1) { const m = b + H * .045, a = (.13 + w.autumn * .15) * (1.2 - u); const l = g.createLinearGradient(0, m - H * .05, 0, m + H * .05); l.addColorStop(0, css(hz, 0)); l.addColorStop(.55, css(hz, a)); l.addColorStop(1, css(hz, 0)); g.fillStyle = l; g.fillRect(0, m - H * .05, W, H * .1); }
    }
    const d = g.getImageData(0, 0, W, H), a = d.data; let y = seed * 99 + 7;
    for (let i = 0; i < a.length; i += 4) { y = (Math.imul(y, 1103515245) + 12345) | 0; const e = ((y >>> 16 & 255) - 128) * .022; a[i] += e; a[i + 1] += e; a[i + 2] += e; } g.putImageData(d, 0, 0);
    const out = { c, spots: spots.map(s => [s.x / W, s.y / H]) }; cache.set(key, out); if (cache.size > 3) cache.delete(cache.keys().next().value); return out;
  }

  function sky(g, p, w, r, rnd, W, H, S, kind) {
    let q = g.createLinearGradient(0, 0, 0, H * .66); p.sky.forEach((s, i) => q.addColorStop([0, .42, .8, 1][i], css(s))); g.fillStyle = q; g.fillRect(0, 0, W, H);
    const sx = p.sun[0] * W, sy = p.sun[1] * H, gl = p.glow;
    if (p.night) {
      const n = Math.round(150 + w.winter * 110);
      for (let i = 0; i < n; i++) { const x = rnd() * W, y = Math.pow(rnd(), 1.25) * H * .5, b = Math.pow(rnd(), 3); g.globalAlpha = (.2 + b * .75) * Math.min(1, (H * .54 - y) / (H * .2)); g.fillStyle = rnd() > .8 ? '#ffe9cf' : '#eef4ff'; g.beginPath(); g.arc(x, y, S * (.0011 + b * .0022), 0, 7); g.fill(); }
      /* Milchstraße in Sommernächten */
      if (w.summer > .2) for (let i = 0; i < 900; i++) { const t = rnd(), o = (rnd() + rnd() + rnd() - 1.5) * .17, x = (.02 + t * .72 + o) * W, y = (.46 - t * .47 + o * .5) * H; g.globalAlpha = w.summer * rnd() * .34; g.fillStyle = '#dfe6f4'; g.fillRect(x, y, S * .0024, S * .0024); }
      g.globalAlpha = 1;
    }
    const cw = 150, ch = Math.round(cw * H / W), t = make(cw, ch), tg = t.getContext('2d'), im = tg.createImageData(cw, ch), [a, b, thr, dens] = p.clouds, tone = mix([255, 250, 246], gl, kind === 'day' ? .1 : .55), under = mix(p.sky[1], p.sky[2], .5), k = 150 / Math.max(cw, 1);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = Math.max(0, r.f(x * k / a + 3, y * k / b, 5) - thr), low = Math.max(0, r.f(x * k / a + 3, (y + 2.5) * k / b, 4) - thr), l = Math.min(1, Math.max(0, .75 - (low - v) * -4)), al = Math.min(1, v * 2.7) * Math.max(0, 1 - y / ch / .55), i = (y * cw + x) * 4, cl = mix(under, tone, l); im.data[i] = cl[0]; im.data[i + 1] = cl[1]; im.data[i + 2] = cl[2]; im.data[i + 3] = al * dens * (p.night ? .22 : 1.15); }
    tg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, W, H);
    q = g.createRadialGradient(sx, sy, 0, sx, sy, S * (p.night ? .5 : 1.1)); q.addColorStop(0, css(gl, p.night ? .8 : .95)); q.addColorStop(p.night ? .09 : .055, css(gl, p.night ? .28 : .6)); q.addColorStop(.35, css(gl, p.night ? .07 : .2)); q.addColorStop(1, css(gl, 0)); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (p.night) { g.fillStyle = css(mix(gl, [255, 255, 255], .5)); g.beginPath(); g.arc(sx, sy, S * .034, 0, 7); g.fill(); }
    /* Zugvögel im Herbst, ein paar Schwalben im Frühling */
    const bird = (x, y, s) => { g.beginPath(); g.moveTo(x - s, y - s * .35); g.quadraticCurveTo(x - s * .4, y - s * .45, x, y); g.quadraticCurveTo(x + s * .4, y - s * .45, x + s, y - s * .35); g.stroke(); };
    if (!p.night && (w.autumn > .6 || w.spring > .6)) {
      g.strokeStyle = css(mix(p.sky[0], [20, 24, 34], .55), .75); g.lineWidth = Math.max(.8, S * .0022); g.lineCap = 'round'; const x = W * (.5 + rnd() * .22), y = H * (.24 + rnd() * .05);
      if (w.autumn > .6) for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, n = Math.ceil(i / 2); bird(x + n * S * .019 + rnd() * 2, y + s * n * S * .0095 + n * S * .004, S * .0075); }
      else for (let i = 0; i < 4; i++) bird(x + (rnd() - .5) * S * .3, y + (rnd() - .5) * S * .12, S * (.007 + rnd() * .005));
    }
  }

  /* Wald und Blumen einer Kette. Jeder Baum hat seinen eigenen Zeitpunkt, darum wechselt der Wald nach und nach. */
  function plant(g, k, L, huts, o) {
    const { p, w, rnd, r, W, H, S, side, tint, snowy, y1 } = o, h = L.tree, V = 4, set = {};
    const get = (n, f) => (set[n] ||= f()), snow = step(.3, .85, snowy);
    const fir = i => get('f' + i, () => { const c = mix(p.fir, [30, 60, 60], i * .09); return conifer(h * (.82 + i * .1), tint(c), tint(c, 1.3), snow, side, rnd); });
    const larch = (s, i) => get('l' + s + i, () => { const c = hex(LAND[s].larch); return conifer(h * (.8 + i * .1), tint(c), tint(c, 1.22), s === 'winter' ? snow * .7 : 0, side, rnd); });
    const tree = (s, i) => s === 'winter' ? get('b' + i, () => bare(h * (.7 + i * .06), tint([96, 92, 98]), snow, rnd)) : get(s + i, () => crown(h * (.58 + (i % 3) * .08), tint(hex(LEAF[s][i]), k > 5 ? 1.15 : 1.06), side, rnd));
    const pickSeason = v => { for (const s of ['autumn', 'winter', 'spring', 'summer']) { if (v < w[s]) return s; v -= w[s]; } return main(w); };
    const gap = h * .34, dy = h * [.42, .4, .36][k - 4], rows = Math.min(k === 6 ? 7 : 9, Math.ceil((y1 - L.b + L.amp) / dy));
    const flowers = Object.keys(FLOWERS).filter(s => w[s] > .35);
    for (let j = 0; j < rows; j++) {
      if (flowers.length) for (let i = 0; i < W / S * 70; i++) { const x = rnd() * W, y = L.ys[x | 0] + (j + rnd()) * dy + h * .1, s = flowers[i % flowers.length], f = FLOWERS[s]; if (r.f(x / S * 6 + k * 13, y / S * 9, 2) > .5) { g.fillStyle = css(tint(hex(f[(r.n(x / S * 5, y / S * 7 + 50) * 3.6 | 0) % 3]), 1.05), w[s]); const z = S * [.0022, .0034, .006][k - 4]; g.fillRect(x, y, z, z * .8); } }
      for (let x = -gap + (j % 2) * gap * .5; x < W + gap; x += gap * (.75 + rnd() * .5)) {
        const xi = Math.min(W, Math.max(0, x | 0)), y = L.ys[xi] + j * dy + (rnd() - .3) * dy * .7 + h * .08, a = rnd(), b = rnd(), i = rnd() * V | 0;
        const dens = r.f(x / S * (k > 5 ? 3 : 4) + k * 21, y / S * 5 + 80, 3); if (dens < .47 + (j ? .035 : -.06)) continue;
        if (huts.some(s => Math.abs(s.x - x) < s.s * .95 && y > s.y - s.s * .3 && y - h * .9 < s.y + s.s * .5)) continue;
        const mixd = r.f(x / S * 5 + 60, y / S * 6 + k * 9, 2), leafy = a < .1 + step(.42, .62, mixd) * .72, s = pickSeason(b);
        const im = leafy ? tree(s, s === 'winter' ? i : (rnd() * LEAF[s].length | 0)) : a > .84 ? larch(s, i) : fir(i), m = .8 + rnd() * .35;
        g.drawImage(im, x - im.width * m / 2, y - im.height * m, im.width * m, im.height * m);
      }
      huts.forEach(s => { const at = L.ys[s.x] + j * dy; if (at <= s.y + s.s * .4 && at + dy > s.y + s.s * .4 || (j === rows - 1 && at < s.y)) hut(g, s.x, s.y, s.s, p, tint, snowy > .45); });
    }
  }
  function fog(kind, seed, s) {
    const w = 110, h = 236, c = make(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), r = noise(seed + 500), f = look(kind, s).fog;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y / h, band = Math.min(1, Math.max(0, (v - .36) / .16)) * Math.min(1, Math.max(0, (1.06 - v) / .4)), a = band * (.62 + (r.f(x / 40, y / 15, 5) - .5) * 1.5), i = (y * w + x) * 4; im.data[i] = f[0]; im.data[i + 1] = f[1]; im.data[i + 2] = f[2]; im.data[i + 3] = Math.max(0, Math.min(.96, a)) * 255; }
    g.putImageData(im, 0, 0); return c;
  }
  /* Was in der Luft liegt: Schnee, Blüten, Glühwürmchen, Laub. Läuft rein über CSS. */
  function air(kind, seed, w) {
    const s = main(w), dark = kind === 'night' || kind === 'dusk', type = s === 'winter' ? 'snow' : s === 'spring' ? 'petal' : s === 'autumn' ? 'leaf' : dark ? 'glow' : ''; if (!type || w[s] < .55) return null;
    const el = document.createElement('div'), r = noise(seed + 900), v = (i, j) => r.n(i, j); el.className = 'air ' + type;
    const n = Math.round({ snow: 34, petal: 9, leaf: 9, glow: 13 }[type] * (.6 + v(5, 5) * .4));
    for (let i = 0; i < n; i++) {
      const e = document.createElement('i'), z = v(i, 1), t = { snow: 15 + (1 - z) * 16, petal: 17 + v(i, 2) * 12, leaf: 13 + v(i, 2) * 11, glow: 5 + v(i, 2) * 6 }[type], size = { snow: 2 + z * 3.5, petal: 5 + z * 4, leaf: 6 + z * 5, glow: 3 + z * 1.5 }[type];
      e.style.cssText = `left:${v(i, 3) * 104 - 4}%;width:${size}px;height:${size * (type === 'petal' ? .7 : type === 'leaf' ? .62 : 1)}px;--x:${(v(i, 4) - .35) * (type === 'snow' ? 70 : 170)}px;--o:${.4 + z * .5};animation-duration:${t}s;animation-delay:-${v(i, 6) * t}s;` + (type === 'glow' ? `top:${46 + v(i, 7) * 34}%;` : '') + (type === 'leaf' ? `background:${LEAF.autumn[i % 5]};` : '');
      el.append(e);
    }
    return el;
  }
  function light(g, x, y, R) { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(255,206,130,.85)'); q.addColorStop(.25, 'rgba(255,190,110,.4)'); q.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); g.fillStyle = '#fff3d2'; const s = R * .07; g.fillRect(x - s, y - s, s * 2, s * 2.2); }

  window.Scene = {
    /* Himmelsfarben als Verlauf, bis das Bild gemalt ist */
    tone(kind, w) { const p = look(kind, w), k = p.night ? .25 : .55; return `linear-gradient(${css(p.sky[0])},${css(p.sky[2])} 38%,${css(mix([20, 34, 41], p.sky[2], k))} 60%,#142229 92%)`; },
    /* Drei Ebenen in ein Element: Nebel und Lichter lassen sich später ohne Neuzeichnen ändern. */
    mount(el, kind, seed, w, W = 540, H = 1170) {
      const b = base(kind, seed, w, W, H, true);
      const mist = fog(kind, seed, w), fx = air(kind, seed, w); mist.className = 'mist'; const ls = b.spots.map(([x, y]) => { const c = make(W / 2, H / 2); light(c.getContext('2d'), x * W / 2, y * H / 2, W * .05); c.className = 'lamp'; return c; });
      el.replaceChildren(b.c, mist, ...ls, ...(fx ? [fx] : [])); el._l = ls; el._m = mist;
    },
    set(el, v) { if (!el._m) return; el._m.style.opacity = 1 - v.clear * .97; el._l.forEach((c, i) => c.style.opacity = v.lights[i] ? 1 : 0); },
    /* Ein Tag als stehendes Bild */
    still(kind, seed, w, v, W = 540, H = 1170) {
      const b = base(kind, seed, w, W, H, true), c = make(W, H), g = c.getContext('2d'); g.drawImage(b.c, 0, 0); g.globalAlpha = 1 - v.clear * .97; g.imageSmoothingQuality = 'high'; g.drawImage(fog(kind, seed, w), 0, 0, W, H); g.globalAlpha = 1; b.spots.forEach(([x, y], i) => v.lights[i] && light(g, x * W, y * H, W * .1)); return c;
    },
    /* Monatspanorama: jeder Tag ein Streifen. days = [null | view]. from und to sind die Jahreszeit am Anfang und Ende, dazwischen geht das Bild über. */
    pano(kind, seed, from, to, days, W = 960, H = 560) {
      const c = make(W, H), g = c.getContext('2d'), w = W / days.length; g.drawImage(base(kind, seed, from, W, H).c, 0, 0);
      if (SEASONS.some(s => Math.abs(from[s] - to[s]) > .02)) { const t = make(W, H), x = t.getContext('2d'), q = x.createLinearGradient(0, 0, W, 0); q.addColorStop(.05, '#0000'); q.addColorStop(.95, '#000'); x.fillStyle = q; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-in'; x.drawImage(base(kind, seed, to, W, H).c, 0, 0); g.drawImage(t, 0, 0); }
      days.forEach((v, i) => {
        const x = i * w;
        if (!v) { g.fillStyle = 'rgba(23,36,43,.88)'; g.fillRect(x, 0, w + .5, H); }
        else { const q = g.createLinearGradient(0, 0, 0, H), a = (1 - v.clear) * .82; q.addColorStop(0, `rgba(150,166,172,${a * .35})`); q.addColorStop(.5, `rgba(150,166,172,${a})`); q.addColorStop(1, `rgba(150,166,172,${a * .75})`); g.fillStyle = q; g.fillRect(x, 0, w + .5, H); v.lights.forEach((l, j) => l && light(g, x + w / 2, H * (.68 + j * .09 + (i * 37 % 7) / 100), 24)); }
        g.fillStyle = 'rgba(23,36,43,.6)'; g.fillRect(x - 1, 0, 2, H);
      }); return c;
    }
  };
})();

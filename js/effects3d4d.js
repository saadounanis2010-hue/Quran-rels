const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const BG = [null, '#4a0a18', '#3b2c0a', '#0a2144']; // أسود نقي · قرمزي · ذهبي · أزرق

// 3D: إمالة المنصة مع الماوس أو حسّاس الجوال (للمعاينة فقط)
export function tilt(el, getK) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const set = (x, y) => {
    if (document.body.classList.contains('rec')) return;
    const k = getK() / 100;
    el.style.transform = `perspective(1200px) rotateY(${x * 14 * k}deg) rotateX(${-y * 14 * k}deg)`;
  };
  addEventListener('pointermove', e => set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
  addEventListener('deviceorientation', e => e.gamma != null && set(clamp(e.gamma / 45, -1, 1) * .5, clamp(((e.beta || 45) - 45) / 45, -1, 1) * .5));
  addEventListener('pointerdown', () => window.DeviceOrientationEvent?.requestPermission?.().catch(() => {}), { once: true });
}

// المحرّك: يرسم كل شاشة نصية مرة واحدة في طبقات جاهزة، ثم يعرضها بسرعة (هذا سر النعومة)
export class Renderer {
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.live = []; this.k = 1; }
  resize(w, h) {
    this.cv.width = w; this.cv.height = h; this.k = Math.min(w, h) / 1080;
    this.live.forEach(p => { p.L = null; p.sig = ''; }); this.live = []; this.crk = '';
  }
  setFont(S, g = this.x) {
    g.font = `${S.size * this.k}px "${S.font}"`; g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.letterSpacing = S.ls * this.k + 'px'; g.wordSpacing = S.ws * this.k + 'px';
  }
  // تقسيم النص إلى شاشات (صفحات) تناسب المقاس
  pages(text, S) {
    const W = this.cv.width, lh = S.size * S.lh * this.k, maxL = Math.max(1, Math.floor(this.cv.height * .7 / lh)), lines = [];
    this.setFont(S);
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + ' ' + w : w;
        if (line && this.x.measureText(t).width > W * .86) { lines.push(line); line = w; } else line = t;
      }
      if (line) lines.push(line);
    }
    const n = Math.ceil(lines.length / maxL), per = Math.ceil(lines.length / n) || 1, groups = [];
    for (let i = 0; i < lines.length; i += per) groups.push(lines.slice(i, i + per));
    const tot = lines.join('').length || 1; let acc = 0;
    return groups.map(g => {
      const wt = g.join('').length / tot, pg = { lines: g.map(l => ({ l, w: this.x.measureText(l).width })), a: acc, b: acc + wt };
      acc += wt; return pg;
    });
  }
  // طبقات جاهزة: الأساس (مع عمق 3D) · لون الكنس · التوهج
  bake(pg, S, sig) {
    if (pg.sig === sig) return pg.L;
    const k = this.k, W = this.cv.width, lh = S.size * S.lh * k, pad = lh, hh = Math.ceil(pg.lines.length * lh + 2 * pad), cx = W * S.posX / 100, k3 = S.fx3d / 100;
    const layers = [[S.c1, 1, 0], [S.c2, 0, 0], [S.c2, 0, 1]].map(([col, base, glow]) => {
      const c = mk(W, hh), g = c.getContext('2d'); this.setFont(S, g);
      pg.lines.forEach(({ l }, i) => {
        const y = pad + i * lh + lh / 2;
        if (base) for (let d = 3; d > 0 && k3; d--) { g.fillStyle = `rgba(170,0,35,${.16 * k3})`; g.fillText(l, cx + d * 4 * k3 * k, y + d * 5 * k3 * k); }
        if (S.stroke && !glow) { g.lineWidth = S.stroke * k; g.strokeStyle = '#000'; g.strokeText(l, cx, y); }
        if (glow) { g.shadowColor = col; g.shadowBlur = 40 * k; }
        g.fillStyle = col; g.fillText(l, cx, y);
      });
      return c;
    });
    const L = { base: layers[0], hot: layers[1], glow: layers[2], hh, pad, lh, cx };
    this.live = this.live.filter(p => p !== pg); this.live.push(pg);
    if (this.live.length > 3) { const o = this.live.shift(); o.L = null; o.sig = ''; }
    pg.L = L; pg.sig = sig; return L;
  }
  bg(S) {
    const x = this.x, W = this.cv.width, H = this.cv.height;
    x.globalAlpha = 1; x.fillStyle = '#000000'; x.fillRect(0, 0, W, H);
    if (BG[S.bg]) {
      const g = x.createRadialGradient(W / 2, H * .4, 0, W / 2, H * .4, Math.max(W, H) * .7);
      g.addColorStop(0, BG[S.bg]); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
  }
  // u: تقدّم الوحدة 0..1 — level: مستوى الصوت 0..1
  draw(pages, u, level, S) {
    const x = this.x, W = this.cv.width, H = this.cv.height, k = this.k, k4 = S.fx4d / 100;
    this.bg(S);
    const j = pages.findIndex(p => u < p.b), pi = j < 0 ? pages.length - 1 : j, pg = pages[pi];
    if (!pg) return;
    const sig = JSON.stringify([W, H, S.font, S.size, S.lh, S.ws, S.ls, S.stroke, S.fx3d, S.c1, S.c2, S.posX]);
    const L = this.bake(pg, S, sig), p = clamp((u - pg.a) / ((pg.b - pg.a) || 1));
    if (p > .5 && pages[pi + 1]) this.bake(pages[pi + 1], S, sig);
    const f = clamp(Math.min(p / .1, (1 - p) / .06)), z = 1 + level * .025 * k4, cym = H * S.posY / 100, y0 = Math.round(cym - L.hh / 2), n = pg.lines.length;
    x.save(); x.globalAlpha = f; x.translate(W / 2, cym + (1 - f) * 28 * k); x.scale(z, z); x.translate(-W / 2, -cym);
    x.drawImage(L.base, 0, y0);
    pg.lines.forEach(({ w }, i) => {
      const e = 1 - (1 - clamp(p * n - i)) ** S.ease; // كنس اللون من اليمين إلى اليسار
      if (e <= 0) return;
      const sx = Math.round(clamp(L.cx + w / 2 - e * w - 2, 0, W - 2)), sw = Math.round(clamp(e * w + 4, 1, W - sx)), sy = Math.round(L.pad + (i - .25) * L.lh), sh = Math.round(L.lh * 1.5);
      x.drawImage(L.hot, sx, sy, sw, sh, sx, y0 + sy, sw, sh);
      if (k4) { // نبض 4D: يقوى التوهج مع الصوت
        x.globalCompositeOperation = 'lighter'; x.globalAlpha = f * clamp(.2 + level * k4);
        x.drawImage(L.glow, sx, sy, sw, sh, sx, y0 + sy, sw, sh);
        x.globalCompositeOperation = 'source-over'; x.globalAlpha = f;
      }
    });
    x.restore();
  }
  // سطر المصدر/التوقيع أعلى المقطع (بعيد عن واجهات المنصات)
  credit(text, S) {
    if (!text) return;
    const k = this.k, W = this.cv.width, key = [text, S.font, S.c2, W, S.size].join('|');
    if (this.crk !== key) {
      const h = Math.ceil(S.size * .9 * k), c = mk(W, h), g = c.getContext('2d');
      g.font = `${S.size * .48 * k}px "${S.font}"`; g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = S.c2; g.fillText(text, W / 2, h / 2); this.cr = c; this.crk = key;
    }
    this.x.globalAlpha = .9; this.x.drawImage(this.cr, 0, Math.round(this.cv.height * .13)); this.x.globalAlpha = 1;
  }
}

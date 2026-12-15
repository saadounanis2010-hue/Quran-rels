const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// 3D: إمالة المنصة مع الماوس أو حسّاس الجوال (للمعاينة فقط، لا تدخل في التصدير)
export function tilt(el, getK) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const set = (x, y) => { const k = getK() / 100; el.style.transform = `perspective(1200px) rotateY(${x * 18 * k}deg) rotateX(${-y * 18 * k}deg)`; };
  addEventListener('pointermove', e => set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
  addEventListener('deviceorientation', e => e.gamma != null && set(clamp(e.gamma / 45, -1, 1) * .5, clamp(((e.beta || 45) - 45) / 45, -1, 1) * .5));
  addEventListener('pointerdown', () => window.DeviceOrientationEvent?.requestPermission?.().catch(() => {}), { once: true });
}

// تقسيم النص إلى أسطر حسب عرض اللوحة
export function wrap(ctx, text, S, W) {
  ctx.font = `${S.size}px "${S.font}"`; ctx.direction = 'rtl';
  ctx.letterSpacing = S.ls + 'px'; ctx.wordSpacing = S.ws + 'px';
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (line && ctx.measureText(t).width > W * .86) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out.map(l => ({ l, w: ctx.measureText(l).width }));
}

// p: تقدم الآية 0..1 — level: مستوى الصوت 0..1 — fade: ظهور تدريجي 0..1
export function drawFrame(ctx, W, H, lines, S, p, level, fade) {
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H);
  if (!lines.length) return;
  const k3 = S.fx3d / 100, k4 = S.fx4d / 100, n = lines.length, lh = S.size * S.lh;
  const cx = W * S.posX / 100, cy = H * S.posY / 100, top = cy - n * lh / 2, f = clamp(fade);
  ctx.save();
  ctx.globalAlpha = f;
  ctx.translate(cx, cy + (1 - f) * 36); ctx.scale(1 + level * .07 * k4, 1 + level * .07 * k4); ctx.translate(-cx, -cy);
  ctx.font = `${S.size}px "${S.font}"`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.letterSpacing = S.ls + 'px'; ctx.wordSpacing = S.ws + 'px'; ctx.lineJoin = 'round';
  lines.forEach(({ l, w }, i) => {
    const y = top + i * lh + lh / 2;
    const e = 1 - (1 - clamp(p * n - i)) ** S.ease; // نسبة كنس هذا السطر
    for (let d = 3; d > 0 && k3; d--) { // طبقات عمق 3D
      ctx.fillStyle = `rgba(160,0,30,${.16 * k3})`; ctx.fillText(l, cx + d * 4 * k3, y + d * 5 * k3);
    }
    if (S.stroke) { ctx.lineWidth = S.stroke; ctx.strokeStyle = '#000'; ctx.strokeText(l, cx, y); }
    ctx.fillStyle = S.c1; ctx.fillText(l, cx, y);
    if (e > 0) { // كنس اللون من اليمين إلى اليسار
      ctx.save(); ctx.beginPath();
      ctx.rect(cx + w / 2 - e * w - 2, y - lh, e * w + 4, lh * 2); ctx.clip();
      ctx.shadowColor = S.c2; ctx.shadowBlur = 8 + level * 70 * k4; // توهج 4D مع الصوت
      ctx.fillStyle = S.c2; ctx.fillText(l, cx, y); ctx.restore();
    }
  });
  ctx.restore();
}

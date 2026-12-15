import { getSurahs, getSurah } from './quran.js';
import { loadReciters, overrides, ayahUrl, AudioEngine } from './audio.js';
import { tilt, wrap, drawFrame } from './effects3d4d.js';
import { startRecording } from './exporter.js';
import { sb } from './supabaseClient.js';

const $ = s => document.querySelector(s), W = 1080, H = 1920;
const cv = $('#cv'), ctx = cv.getContext('2d'), audio = new AudioEngine();
const S = { font: 'Amiri Quran', size: 64, lh: 1.9, ws: 0, ls: 0, posX: 50, posY: 50, stroke: 0, fx3d: 50, fx4d: 50, ease: 1.6, sec: 6, c1: '#ffffff', c2: '#dc143c', num: true, audio: true, loop: false };
const FONTS = ['Amiri Quran', 'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', 'Aref Ruqaa', 'Lateef', 'Reem Kufi', 'Cairo'];
const RANGES = [
  ['size', 'حجم الخط', 24, 140, 1], ['lh', 'تباعد الأسطر', 1, 3, .05], ['ws', 'تباعد الكلمات', -5, 40, 1], ['ls', 'تباعد الحروف', -2, 10, .5],
  ['posX', 'الموضع الأفقي %', 10, 90, 1], ['posY', 'الموضع العمودي %', 10, 90, 1], ['stroke', 'حدود النص', 0, 12, 1],
  ['fx3d', 'عمق 3D', 0, 100, 1], ['fx4d', 'نبض 4D', 0, 100, 1], ['ease', 'نعومة الكنس', 1, 4, .1], ['sec', 'ثوانٍ/آية (بلا صوت)', 2, 20, .5]];
const PRE = { 'أبيض ← قرمزي': ['#ffffff', '#dc143c'], 'أبيض ← ذهبي': ['#ffffff', '#d4af37'] };
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const cur = { text: '', mode: 'idle', t0: 0, k: 0, n: 1 }; // mode: idle | run | clock | audio
let surahs = [], reciters = [], presetRows = [], lines = [], rec = null, token = 0;

const msg = t => { $('#msg').textContent = t || ''; };
const fill = (sel, labels, first = []) => sel.replaceChildren(...first.map(t => new Option(t, '')), ...labels.map((t, i) => new Option(t, i)));
const apply = o => { for (const k of Object.keys(S)) if (typeof o[k] === typeof S[k]) S[k] = o[k]; if (!FONTS.includes(S.font)) S.font = FONTS[0]; };

$('#ranges').innerHTML = RANGES.map(([k, l, a, b, s]) => `<label>${l}<input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
fill($('#font'), FONTS);
$('#pre').replaceChildren(...Object.keys(PRE).map(k => Object.assign(document.createElement('button'), { type: 'button', textContent: k, onclick: () => { [S.c1, S.c2] = PRE[k]; sync(); } })));
function sync() {
  RANGES.forEach(([k]) => { $('#r_' + k).value = S[k]; });
  $('#font').value = FONTS.indexOf(S.font); $('#c1').value = S.c1; $('#c2').value = S.c2;
  ['num', 'audio', 'loop'].forEach(k => { $('#' + k).checked = S[k]; });
}

const relayout = () => { lines = wrap(ctx, cur.text, S, W); };
const loadFont = async () => { try { await document.fonts.load(`${S.size}px "${S.font}"`, cur.text || 'بسم'); } catch {} relayout(); };

async function getRange() {
  const s = surahs[+$('#surah').value]; if (!s) return null;
  const from = Math.max(1, +$('#from').value || 1), to = Math.min(s.count, +$('#to').value || from);
  if (from > to) { msg(`النطاق غير صحيح: في السورة ${s.count} آية`); return null; }
  try { msg(''); return { n: s.n, from, list: (await getSurah(s.n)).slice(from - 1, to) }; }
  catch { msg('تعذّر جلب نص السورة، تحقق من الاتصال'); return null; }
}
const txt = (r, k) => r.list[k] + (S.num ? ` ﴿${AR(r.from + k)}﴾` : '');
async function preview() { const r = await getRange(); if (r) { cur.text = txt(r, 0); await loadFont(); } }

const wait = (id, ms) => new Promise(res => { const t = setInterval(() => { if (id !== token || performance.now() - cur.t0 >= ms) { clearInterval(t); res(); } }, 50); });
const resetUI = () => { cur.mode = 'idle'; $('#play').textContent = 'تشغيل'; $('#exp').textContent = 'تصدير الفيديو'; };

function stop() { token++; audio.stop(); rec?.stop(); rec = null; resetUI(); preview(); }

async function play(record) {
  if (S.audio) audio.init(); // داخل نقرة المستخدم
  const id = ++token; cur.mode = 'run';
  $('#play').textContent = $('#exp').textContent = 'إيقاف';
  const r = await getRange(); if (!r) return resetUI();
  const rc = reciters[+$('#reciter').value] || reciters[0], ov = S.audio ? await overrides(rc, r.n) : {};
  if (id !== token) return;
  if (record) rec = startRecording(cv, S.audio ? audio.dest.stream : null);
  cur.n = r.list.length;
  do {
    for (let k = 0; k < r.list.length && id === token; k++) {
      cur.k = k; cur.text = txt(r, k); await loadFont(); cur.t0 = performance.now(); cur.mode = 'clock';
      if (!S.audio) { await wait(id, S.sec * 1000); continue; }
      try {
        cur.mode = 'audio'; await audio.play(ayahUrl(rc, r.n, r.from + k, ov));
        if (!audio.cors) msg(record ? 'المضيف لا يدعم CORS: الصوت لن يُدمج في الفيديو' : 'المضيف لا يدعم CORS: تشغيل بلا تحليل للصوت');
      } catch {
        if (id !== token) break;
        msg('تعذّر تحميل الصوت: تابعتُ بدون صوت'); cur.mode = 'clock'; cur.t0 = performance.now(); await wait(id, S.sec * 1000);
      }
    }
  } while (S.loop && !record && id === token);
  if (id !== token) return;
  const r2 = rec; rec = null; let blob = null;
  if (r2) { await new Promise(ok => setTimeout(ok, 700)); r2.stop(); blob = await r2.done; }
  token++; resetUI(); await preview();
  if (blob) $('#msg').innerHTML = `<a download="quran-reel.${r2.ext}" href="${URL.createObjectURL(blob)}">تحميل الفيديو</a>`;
}

function frame(now) {
  const live = cur.mode === 'audio' || cur.mode === 'clock';
  const lvl = cur.mode === 'audio' ? audio.sample() : cur.mode === 'clock' ? .3 + .2 * Math.sin(now / 200) : 0;
  const p = cur.mode === 'audio' ? audio.progress() : cur.mode === 'clock' ? Math.min(1, (now - cur.t0) / (S.sec * 1000)) : .55;
  drawFrame(ctx, W, H, lines, S, p, lvl, live ? (now - cur.t0) / 350 : 1);
  $('#bar').value = live ? (cur.k + p) / cur.n : 0;
  requestAnimationFrame(frame);
}

const fillReciters = async () => { reciters = await loadReciters(); fill($('#reciter'), reciters.map(r => r.name)); };
const refreshPresets = async () => { presetRows = await sb('presets', { query: '?select=*&order=created_at.desc&limit=30' }) || []; fill($('#presets'), presetRows.map(r => r.name), ['قوالب محفوظة…']); };

document.addEventListener('input', e => {
  const id = e.target.id, idle = cur.mode === 'idle';
  if (['surah', 'from', 'to'].includes(id)) return idle && preview();
  if (id.startsWith('r_')) S[id.slice(2)] = +e.target.value;
  else if (id === 'c1' || id === 'c2') S[id] = e.target.value;
  else if (id === 'font') S.font = FONTS[+e.target.value];
  else if (['num', 'audio', 'loop'].includes(id)) S[id] = e.target.checked;
  else return;
  loadFont().then(() => id === 'num' && idle && preview());
});
$('#presets').onchange = e => { const r = presetRows[e.target.value]; if (r) { apply(r.settings || {}); sync(); loadFont(); } };
$('#savePre').onclick = async () => {
  const name = prompt('اسم القالب'); if (!name) return;
  msg(await sb('presets', { method: 'POST', body: { name, settings: S } }) ? 'تم حفظ القالب' : 'تعذّر الحفظ: تحقق من إعداد Supabase');
  refreshPresets();
};
$('#addRec').onclick = async () => {
  const name = prompt('اسم القارئ'), base = name && prompt('رابط المجلد وينتهي بـ / (الملفات بصيغة 001001.mp3)');
  if (!base) return;
  msg(await sb('reciters', { method: 'POST', body: { name, base } }) ? 'تمت إضافة القارئ' : 'تعذّرت الإضافة: تحقق من إعداد Supabase');
  fillReciters();
};
$('#play').onclick = () => cur.mode === 'idle' ? play(false) : stop();
$('#exp').onclick = () => cur.mode === 'idle' ? play(true) : stop();

(async () => {
  sync();
  try {
    surahs = await getSurahs(); fill($('#surah'), surahs.map(s => `${s.n}. ${s.name}`));
    await Promise.all([fillReciters(), refreshPresets()]); await preview();
  } catch { msg('تعذّر جلب قائمة السور: تحقق من الاتصال'); }
  tilt($('#stage'), () => S.fx3d);
  requestAnimationFrame(frame);
})();

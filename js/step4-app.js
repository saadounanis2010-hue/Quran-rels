import { getSurahs, getSurah } from './quran.js';
import { loadReciters, overrides, ayahUrl, AudioEngine } from './audio.js';
import { tilt, Renderer } from './effects3d4d.js';
import { startRecording } from './exporter.js';
import { FORMATS, BOOKS, ADVICE, THEMES, BGS, getHadith } from './content.js';
import { sb } from './supabaseClient.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const rd = new Renderer($('#cv')), audio = new AudioEngine();
const S = { font: 'Amiri Quran', size: 64, lh: 1.9, ws: 0, ls: 0, posX: 50, posY: 50, stroke: 0, fx3d: 40, fx4d: 60, ease: 1.6, sec: 6, c1: '#ffffff', c2: '#e11d48', bg: 0, fmt: 0, q: 1, num: true, src: true, audio: true, loop: false, sig: '' };
const FONTS = ['Amiri Quran', 'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', 'Aref Ruqaa', 'Lateef', 'Reem Kufi', 'Cairo'];
const RANGES = [
  ['look', 'size', 'حجم الخط', 24, 140, 1], ['look', 'lh', 'تباعد الأسطر', 1, 3, .05], ['look', 'ws', 'تباعد الكلمات', -5, 40, 1], ['look', 'ls', 'تباعد الحروف', -2, 10, .5],
  ['look', 'posX', 'الموضع الأفقي %', 10, 90, 1], ['look', 'posY', 'الموضع العمودي %', 10, 90, 1], ['look', 'stroke', 'حدود النص', 0, 12, 1],
  ['fx', 'fx3d', 'عمق 3D', 0, 100, 1], ['fx', 'fx4d', 'توهج ونبض 4D', 0, 100, 1], ['fx', 'ease', 'نعومة الكنس', 1, 4, .1], ['fx', 'sec', 'ثوانٍ لكل شاشة نصية', 2, 20, .5]];
let mode = 'q', surahs = [], reciters = [], token = 0, rec = null, upURL = '', hSrc = '';
const cur = { text: '', credit: '', pages: [], mode: 'idle', t0: 0, dur: 1, k: 0, n: 1 }; // mode: idle|run|clock|audio

const msg = (t, html) => { $('#msg')[html ? 'innerHTML' : 'textContent'] = t || ''; };
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const cr = s => [S.src ? s : '', S.sig].filter(Boolean).join(' · ');
const fill = (sel, labels, first = []) => sel.replaceChildren(...first.map(t => new Option(t, '')), ...labels.map((t, i) => new Option(t, i)));
const loadFont = async t => { try { await document.fonts.load(`${S.size}px "${S.font}"`, t || 'بسم الله'); } catch {} };
const repage = async () => { await loadFont(cur.text); cur.pages = rd.pages(cur.text, S); };

// ---------- الواجهة ----------
const rangesHTML = g => RANGES.filter(r => r[0] === g).map(([, k, l, a, b, s]) => `<label>${l}<input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
$('#look-r').innerHTML = rangesHTML('look'); $('#fx-r').innerHTML = rangesHTML('fx');
fill($('#font'), FONTS); fill($('#fmt'), FORMATS.map(f => f[0])); fill($('#q'), ['عادية 720p — الأنعم', 'عالية 1080p — الأوضح']);
fill($('#bg'), BGS); fill($('#book'), BOOKS.map(b => b[0])); fill($('#advice'), ADVICE.map(a => a.slice(0, 38) + '…'), ['اختر نصيحة جاهزة…']);
$('#themes').replaceChildren(...Object.entries(THEMES).map(([name, [a, b]]) => Object.assign(document.createElement('button'), {
  type: 'button', textContent: name, style: `--c:${b}`, onclick: () => { S.c1 = a; S.c2 = b; sync(); refresh(); } })));

function sync() {
  RANGES.forEach(([, k]) => { $('#r_' + k).value = S[k]; });
  $('#font').value = FONTS.indexOf(S.font);
  ['c1', 'c2', 'sig', 'bg', 'fmt', 'q'].forEach(k => { $('#' + k).value = S[k]; });
  ['num', 'src', 'audio', 'loop'].forEach(k => { $('#' + k).checked = S[k]; });
}
function applySize() {
  const [, w, h] = FORMATS[S.fmt], k = S.q ? 1 : 2 / 3, ev = n => Math.round(n * k / 2) * 2;
  rd.resize(ev(w), ev(h)); $('#fmtTag').textContent = `${rd.cv.width}×${rd.cv.height}`;
}
const refresh = () => cur.mode === 'idle' ? preview() : repage();

$$('.tabs button').forEach(b => b.onclick = () => {
  $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $$('.panel').forEach(p => { p.hidden = p.dataset.t !== b.dataset.t; });
});
$$('#mode button').forEach(b => b.onclick = () => {
  mode = b.dataset.m; $$('#mode button').forEach(x => x.classList.toggle('on', x === b));
  $$('[data-for]').forEach(e => { e.hidden = !e.dataset.for.includes(mode); });
  preview();
});

document.addEventListener('input', e => {
  const id = e.target.id, v = e.target.value;
  if (['surah', 'from', 'to', 'text'].includes(id)) return refresh();
  if (id.startsWith('r_')) S[id.slice(2)] = +v;
  else if (['c1', 'c2', 'sig'].includes(id)) S[id] = v;
  else if (id === 'font') S.font = FONTS[+v];
  else if (['bg', 'fmt', 'q'].includes(id)) { S[id] = +v; if (id !== 'bg') applySize(); }
  else if (['num', 'src', 'audio', 'loop'].includes(id)) S[id] = e.target.checked;
  else return;
  refresh();
});
$('#advice').onchange = e => { if (e.target.value !== '') { $('#text').value = ADVICE[+e.target.value]; refresh(); } };
$('#up').onchange = e => { const f = e.target.files[0]; if (f) { upURL = URL.createObjectURL(f); msg('تم اختيار الصوت: ' + f.name); } };
$('#getH').onclick = async () => {
  const [name, ed] = BOOKS[+$('#book').value], n = +$('#hn').value;
  if (!n) return msg('اكتب رقم الحديث');
  msg('جارٍ الجلب…');
  try { $('#text').value = await getHadith(ed, n); hSrc = `${name} · ${AR(n)}`; msg(''); refresh(); }
  catch { msg('تعذّر جلب الحديث: تأكد من الرقم، أو الصق النص يدوياً'); }
};
$('#addRec').onclick = async () => {
  const name = prompt('اسم القارئ'), base = name && prompt('رابط المجلد وينتهي بـ / (الملفات بصيغة 001001.mp3)');
  if (!base) return;
  msg(await sb('reciters', { method: 'POST', body: { name, base } }) ? 'تمت إضافة القارئ' : 'تعذّرت الإضافة: تحقق من إعداد Supabase');
  reciters = await loadReciters(); fill($('#reciter'), reciters.map(r => r.name));
};

// ---------- المحتوى ----------
async function range() {
  const s = surahs[+$('#surah').value]; if (!s) return null;
  const from = Math.max(1, +$('#from').value || 1), to = Math.min(s.count, +$('#to').value || from);
  if (from > to) { msg(`النطاق غير صحيح: في السورة ${s.count} آية`); return null; }
  try { msg(''); return { n: s.n, s, from, list: (await getSurah(s.n)).slice(from - 1, to) }; }
  catch { msg('تعذّر جلب النص: تحقق من الاتصال'); return null; }
}
const ayahText = (r, k) => r.list[k] + (S.num ? ` ﴿${AR(r.from + k)}﴾` : '');

async function preview() {
  if (mode === 'q') {
    const r = await range(); if (!r) return;
    cur.text = ayahText(r, 0); cur.credit = cr(r.s.name);
  } else { cur.text = $('#text').value.trim() || 'اكتب نصك هنا'; cur.credit = cr(mode === 'h' ? hSrc : ''); }
  await repage();
}
async function job() {
  if (mode === 'q') {
    const r = await range(); if (!r) return null;
    const rc = reciters[+$('#reciter').value] || reciters[0], ov = S.audio ? await overrides(rc, r.n) : {};
    return { credit: cr(r.s.name), units: r.list.map((t, k) => ({ text: ayahText(r, k), url: S.audio ? ayahUrl(rc, r.n, r.from + k, ov) : '' })) };
  }
  const text = $('#text').value.trim();
  if (!text) { msg('اكتب النص أولاً، أو اجلبه من الأعلى'); return null; }
  return { credit: cr(mode === 'h' ? hSrc : ''), units: [{ text, url: S.audio ? upURL : '' }] };
}

// ---------- التشغيل والتصدير ----------
const wait = (id, ms) => new Promise(res => { const t = setInterval(() => { if (id !== token || performance.now() - cur.t0 >= ms) { clearInterval(t); res(); } }, 50); });
const ui = on => { $('#play').textContent = on ? 'إيقاف' : 'تشغيل'; $('#exp').textContent = on ? 'إيقاف' : 'تصدير الفيديو'; };
const idle = () => { cur.mode = 'idle'; document.body.classList.remove('rec'); ui(false); };
function stop() { token++; audio.stop(); rec?.stop(); rec = null; idle(); preview(); }

function done(blob, ext) {
  const name = `bouma-${Date.now()}.${ext}`, url = URL.createObjectURL(blob), file = new File([blob], name, { type: blob.type });
  msg(`<a download="${name}" href="${url}">⬇ تحميل الفيديو</a>${navigator.canShare?.({ files: [file] }) ? '<button id="share" type="button">مشاركة</button>' : ''}`, true);
  $('#share')?.addEventListener('click', () => navigator.share({ files: [file] }).catch(() => {}));
}

async function play(record) {
  if (S.audio) audio.init(); // داخل نقرة المستخدم
  const id = ++token; cur.mode = 'run'; ui(true);
  const j = await job();
  if (!j || id !== token) return id === token && idle();
  if (record) { document.body.classList.add('rec'); rec = startRecording(rd.cv, S.audio ? audio.dest.stream : null); }
  do {
    for (let k = 0; k < j.units.length && id === token; k++) {
      const un = j.units[k]; Object.assign(cur, { k, n: j.units.length, text: un.text, credit: j.credit });
      await repage(); cur.dur = cur.pages.length * S.sec * 1000; cur.t0 = performance.now(); cur.mode = 'clock';
      if (!un.url) { await wait(id, cur.dur); continue; }
      try {
        cur.mode = 'audio'; await audio.play(un.url);
        if (!audio.cors) msg(record ? 'المضيف لا يدعم CORS: الصوت لن يُدمج في الفيديو' : 'المضيف لا يدعم CORS: تشغيل بلا تحليل للصوت');
      } catch {
        if (id !== token) break;
        msg('تعذّر تحميل الصوت: تابعتُ بدون صوت'); cur.mode = 'clock'; cur.t0 = performance.now(); await wait(id, cur.dur);
      }
    }
  } while (S.loop && !record && id === token);
  if (id !== token) return;
  const r2 = rec; rec = null; let blob = null;
  if (r2) { await new Promise(ok => setTimeout(ok, 700)); r2.stop(); blob = await r2.done; }
  token++; idle(); await preview();
  if (blob) done(blob, r2.ext);
}
$('#play').onclick = () => cur.mode === 'idle' ? play(false) : stop();
$('#exp').onclick = () => cur.mode === 'idle' ? play(true) : stop();

function frame(now) {
  const live = cur.mode === 'audio' || cur.mode === 'clock', first = cur.pages[0];
  const u = cur.mode === 'audio' ? audio.progress() : cur.mode === 'clock' ? Math.min(1, (now - cur.t0) / cur.dur) : .55 * (first ? first.b : 1);
  const lvl = cur.mode === 'audio' ? audio.sample() : .3 + .2 * Math.sin(now / (live ? 200 : 500));
  rd.draw(cur.pages, u, lvl, S); rd.credit(cur.credit, S);
  $('#bar').value = live ? (cur.k + u) / cur.n : 0;
  requestAnimationFrame(frame);
}

(async () => {
  sync(); applySize();
  try {
    surahs = await getSurahs(); fill($('#surah'), surahs.map(s => `${s.n}. ${s.name}`));
    reciters = await loadReciters(); fill($('#reciter'), reciters.map(r => r.name));
    await preview();
  } catch { msg('تعذّر جلب قائمة السور: تحقق من الاتصال'); }
  tilt($('#stage'), () => S.fx3d); requestAnimationFrame(frame);
})();

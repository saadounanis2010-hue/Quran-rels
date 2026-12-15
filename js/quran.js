import { sb } from './supabaseClient.js';
const API = 'https://api.alquran.cloud/v1';
const strip = w => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');

// ذاكرة محلية (localStorage) أولاً، ثم المصدر
async function cached(key, load) {
  try { const c = localStorage.getItem(key); if (c) return JSON.parse(c); } catch {}
  const v = await load();
  try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  return v;
}

export const getSurahs = () => cached('q:list', async () =>
  (await (await fetch(`${API}/surah`)).json()).data.map(s => ({ n: s.number, name: s.name, count: s.numberOfAyahs })));

// يعيد مصفوفة آيات مشكولة؛ البسملة المدمجة في أول آية تُحذف (عدا الفاتحة)
export const getSurah = n => cached('q:s' + n, async () => {
  const hit = await sb('quran_cache', { query: `?surah=eq.${n}&select=ayahs` });
  if (hit?.[0]) return hit[0].ayahs;
  const { data } = await (await fetch(`${API}/surah/${n}/quran-uthmani`)).json();
  const ayahs = data.ayahs.map(a => {
    const ws = a.text.split(' ');
    return a.numberInSurah === 1 && n !== 1 && n !== 9 && strip(ws[0]) === 'بسم' ? ws.slice(4).join(' ') : a.text;
  });
  sb('quran_cache', { method: 'POST', body: { surah: n, ayahs } });
  return ayahs;
});

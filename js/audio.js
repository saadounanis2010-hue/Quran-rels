import { sb } from './supabaseClient.js';

// ملفات everyayah: {base}{سورة 3 أرقام}{آية 3 أرقام}.mp3
export const DEFAULT_RECITERS = [
  { name: 'مشاري العفاسي', base: 'https://everyayah.com/data/Alafasy_128kbps/' },
  { name: 'محمود خليل الحصري', base: 'https://everyayah.com/data/Husary_128kbps/' },
  { name: 'عبد الباسط (مرتل)', base: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/' },
  { name: 'المنشاوي (مرتل)', base: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/' },
  { name: 'عبد الرحمن السديس', base: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps/' },
  { name: 'سعود الشريم', base: 'https://everyayah.com/data/Saood_ash-Shuraym_128kbps/' },
  { name: 'ماهر المعيقلي', base: 'https://everyayah.com/data/Maher_AlMuaiqly_128kbps/' },
];
export const loadReciters = async () => [...DEFAULT_RECITERS, ...(await sb('reciters', { query: '?select=*&order=name' }) || [])];

// روابط مخصصة لآيات بعينها من جدول recitations (تتقدم على النمط الافتراضي)
export async function overrides(reciter, surah) {
  if (!reciter.id) return {};
  const rows = await sb('recitations', { query: `?reciter_id=eq.${reciter.id}&surah=eq.${surah}` });
  return Object.fromEntries((rows || []).map(r => [r.ayah, r.url]));
}
const pad = n => String(n).padStart(3, '0');
export const ayahUrl = (r, s, a, ov = {}) => ov[a] || `${r.base}${pad(s)}${pad(a)}.mp3`;

export class AudioEngine {
  constructor() {
    this.el = new Audio(); this.el.crossOrigin = 'anonymous'; // يلزم للتحليل والدمج في التصدير
    this.plain = new Audio(); this.cur = this.el; this.cors = true;
  }
  init() { // يُستدعى من نقرة المستخدم
    if (this.ctx) return;
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaElementSource(this.el);
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 256; this.buf = new Uint8Array(128);
    this.dest = this.ctx.createMediaStreamDestination();
    src.connect(this.an); this.an.connect(this.ctx.destination); this.an.connect(this.dest);
  }
  sample() { // مستوى الصوت 0..1 لنبض 4D
    if (!this.an || !this.cors) return .3 + .2 * Math.sin(performance.now() / 200);
    this.an.getByteFrequencyData(this.buf);
    let s = 0; for (let i = 0; i < 40; i++) s += this.buf[i];
    return s / 40 / 255;
  }
  progress() { const e = this.cur; return e.duration ? e.currentTime / e.duration : 0; }
  run(el, url) {
    return new Promise((res, rej) => {
      this.cur = el; this.res = res; el.onended = res; el.onerror = () => rej(new Error('audio'));
      el.src = url; el.play().catch(rej);
    });
  }
  async play(url) {
    await this.ctx.resume();
    try { this.cors = true; await this.run(this.el, url); }
    catch { this.cors = false; await this.run(this.plain, url); } // المضيف بلا CORS: تشغيل عادي بلا تحليل/دمج
  }
  stop() { this.el.pause(); this.plain.pause(); this.res?.(); }
}

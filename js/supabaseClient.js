// ضع بيانات مشروعك من Supabase ← Settings ← API (اختياري: التطبيق يعمل بدونها)
export const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR-ANON-KEY';

const configured = !SUPABASE_URL.includes('YOUR-');
const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };

// واجهة REST بسيطة: تُرجع JSON أو null عند عدم الإعداد/الفشل
export async function sb(table, { query = '', method = 'GET', body } = {}) {
  if (!configured) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, { method, headers, body: body && JSON.stringify(body) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

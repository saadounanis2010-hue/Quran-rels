// المحتوى: المقاسات، كتب الحديث، النصائح، الألوان، الخلفيات
export const FORMATS = [
  ['9:16 — تيك توك · ريلز · شورتس · سناب', 1080, 1920],
  ['4:5 — إنستغرام · فيسبوك (منشور)', 1080, 1350],
  ['1:1 — مربع: إنستغرام · X · تيليجرام', 1080, 1080],
  ['16:9 — يوتيوب · X · لينكدإن', 1920, 1080]];
export const BOOKS = [['الأربعون النووية', 'ara-nawawi'], ['الأحاديث القدسية', 'ara-qudsi'], ['صحيح البخاري', 'ara-bukhari'], ['صحيح مسلم', 'ara-muslim'],
  ['سنن أبي داود', 'ara-abudawud'], ['جامع الترمذي', 'ara-tirmidhi'], ['سنن النسائي', 'ara-nasai'], ['سنن ابن ماجه', 'ara-ibnmajah'], ['موطأ مالك', 'ara-malik']];
export const ADVICE = [
  'لا تيأس من رحمة الله؛ فبابُه مفتوحٌ لكل من عاد إليه.',
  'اجعل لك وِرداً من القرآن كل يوم؛ فالقليل الدائم خيرٌ من الكثير المنقطع.',
  'أحسِن الظنّ بالله؛ فما أخّر عنك شيئاً إلا لحكمة.',
  'الكلمة الطيبة صدقة، فلا تبخل بها على أحد.',
  'بِرُّ الوالدين من أقرب الأبواب إلى رضا الله.'];
export const THEMES = { 'قرمزي': ['#ffffff', '#e11d48'], 'ذهبي': ['#ffffff', '#d6b25e'], 'زمردي': ['#ffffff', '#34d399'], 'جليدي': ['#ffffff', '#7dd3fc'] };
export const BGS = ['أسود نقي — للمونتاج', 'ليل قرمزي', 'ليل ذهبي', 'أزرق ليلي'];

// الحديث من مجموعة fawazahmed0 عبر jsDelivr (يدعم CORS)
export async function getHadith(edition, n) {
  const base = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}/${n}`;
  let r = await fetch(base + '.min.json');
  if (!r.ok) r = await fetch(base + '.json');
  if (!r.ok) throw new Error('not found');
  const j = await r.json(), h = j.hadiths ? j.hadiths[0] : j;
  return String(h.text || '').trim();
}

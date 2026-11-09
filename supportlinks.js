// Help & Support: extra social / contact links (admin theke add/remove kora jay).
// settings table-e 'support_links' key-te JSON hishebe thake: [{t:'instagram',u:'https://...',l:'optional nam'}]
const KIND = { messenger: 'u', telegram: 'u', instagram: 'u', youtube: 'u', tiktok: 'u', x: 'u', linkedin: 'u', discord: 'u', website: 'u', email: 'e', call: 'p' };
const MAX = 12;

function cleanOne(x) {
  if (!x || typeof x !== 'object') return null;
  const t = String(x.t || '').toLowerCase();
  if (!KIND[t]) return null;
  let u = String(x.u || '').trim().slice(0, 255), l = String(x.l || '').trim().slice(0, 40);
  if (!u) return null;
  if (KIND[t] === 'e') {
    u = u.replace(/^mailto:/i, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return null;
    u = 'mailto:' + u;
  } else if (KIND[t] === 'p') {
    const d = u.replace(/^tel:/i, '').replace(/[^0-9+]/g, '');
    if (d.replace(/\D/g, '').length < 6) return null;
    u = 'tel:' + d;
  } else {
    if (t === 'telegram' && /^@[\w]{3,}$/.test(u)) u = 'https://t.me/' + u.slice(1);
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    if (!/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(u)) return null; // javascript: ইত্যাদি আটকাতে — শুধু http/https
  }
  return { t, u, l };
}
const clean = a => (Array.isArray(a) ? a : []).slice(0, MAX).map(cleanOne).filter(Boolean);
const parse = s => { try { return clean(JSON.parse(s || '[]')); } catch (e) { return []; } };
module.exports = { clean, parse, KIND };

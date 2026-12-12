import { supabase } from '../config/supabase.js';
import { t, getLang } from '../utils/i18n.js';

const SELECT = '*, categories(name), business_hours(*), products(*), offers(*), reviews(*)';
const approved = () => supabase.from('businesses').select(SELECT).eq('status', 'approved');

export const isSponsored = (shop) => Boolean(shop?.sponsored_until && new Date(shop.sponsored_until).getTime() > Date.now());

export async function getShops() {
  const { data, error } = await approved().order('created_at', { ascending: false });
  if (error || !Array.isArray(data)) return { data, error };
  const sorted = [...data].sort((a, b) => Number(isSponsored(b)) - Number(isSponsored(a)));
  return { data: sorted, error: null };
}
export const getShop = (id) => approved().eq('id', id).maybeSingle();

export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function isOpen(hours = []) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const mins = now.getHours() * 60 + now.getMinutes();
  const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const row = (d) => hours.find((h) => h.day === d && !h.is_closed && h.opens_at && h.closes_at);
  const today = row(now.getDay());
  const prev = row((now.getDay() + 6) % 7);
  if (prev && toMin(prev.closes_at) < toMin(prev.opens_at) && mins < toMin(prev.closes_at)) return true;
  if (!today) return false;
  const o = toMin(today.opens_at), c = toMin(today.closes_at);
  return c < o ? mins >= o : mins >= o && mins < c;
}

export function summary(shop) {
  const open = !shop.is_temporarily_closed && isOpen(shop.business_hours);
  const seen = (shop.reviews || []).filter((r) => !r.is_hidden);
  const rating = seen.length
    ? `★ ${(seen.reduce((s, r) => s + r.rating, 0) / seen.length).toFixed(1)} (${seen.length})`
    : t('explore.noRating');
  const line = el('p');
  line.append(el('span', t(open ? 'explore.open' : 'explore.closed'), `badge ${open ? 'badge-approved' : 'badge-pending'}`), ` ${rating}`);
  return line;
}

export function whatsappLink(number = '') {
  const digits = String(number).replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? '91' : ''}${digits}`;
}

export function formatIstTimestamp(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const locale = getLang() === 'kn' ? 'kn-IN' : 'en-IN';
  return date.toLocaleString(locale, {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function getLatestProductTimestamp(products = []) {
  const pool = products.filter((p) => p.is_active && p.availability === 'available');
  const candidates = pool.length ? pool : products.filter((p) => p.is_active);
  let latestMs = 0;
  let latestIso = null;
  for (const p of candidates) {
    const raw = p.updated_at || p.created_at;
    if (!raw) continue;
    const ms = new Date(raw).getTime();
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = raw;
    }
  }
  return latestIso;
}

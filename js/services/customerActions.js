import { supabase } from '../config/supabase.js';
import { t } from '../utils/i18n.js';
import { el, whatsappLink } from './discoverService.js';

export function enquiry(shop) {
  const box = el('div');
  const items = shop.products.filter((p) => p.is_active && p.availability === 'available');
  if (!items.length) return box;
  const inputs = items.map((p) => {
    const wrap = el('div', null, 'field');
    const label = el('label', `${p.name} (₹${p.price}) `);
    const input = el('input');
    input.type = 'number';
    input.min = '0';
    label.append(input);
    wrap.append(label);
    box.append(wrap);
    return { p, input };
  });
  const send = el('button', t('visit.send'), 'btn btn-primary');
  send.type = 'button';
  send.onclick = () => {
    const lines = inputs.filter((x) => Number(x.input.value) > 0).map((x) => `${x.p.name} x ${x.input.value}`);
    if (!lines.length) { alert(t('visit.pick')); return; }
    const text = encodeURIComponent([t('visit.hello'), ...lines].join('\n'));
    window.open(`${whatsappLink(shop.whatsapp_number)}?text=${text}`, '_blank', 'noopener');
  };
  box.prepend(el('h2', t('visit.enquiry')));
  box.append(send);
  return box;
}

export function reviewForm(shop, auth) {
  const box = el('div');
  box.append(el('h2', t('visit.write')));
  if (auth?.profile?.role !== 'customer') {
    const a = el('a', t('visit.login'));
    a.href = 'login.html';
    box.append(auth?.session ? el('p', t('visit.onlyCustomer')) : a);
    return box;
  }
  const own = shop.reviews.find((r) => r.customer_id === auth.user.id);
  const stars = el('select');
  stars.append(...[5, 4, 3, 2, 1].map((n) => new Option(`${n} ★`, n)));
  const comment = el('textarea');
  comment.rows = 3;
  if (own) { stars.value = own.rating; comment.value = own.comment || ''; }
  const save = el('button', t('visit.save'), 'btn btn-primary');
  save.type = 'button';
  save.onclick = async () => {
    save.disabled = true;
    const values = {
      reviewer_name: auth.profile.full_name || 'Customer',
      rating: Number(stars.value),
      comment: comment.value.trim() || null,
    };
    const { error } = own
      ? await supabase.from('reviews').update(values).eq('id', own.id)
      : await supabase.from('reviews').insert({ ...values, business_id: shop.id, customer_id: auth.user.id });
    if (error) { alert(error.message); save.disabled = false; return; }
    location.reload();
  };
  for (const node of [stars, comment]) {
    const wrap = el('div', null, 'field');
    wrap.append(node);
    box.append(wrap);
  }
  stars.setAttribute('aria-label', t('visit.write'));
  comment.setAttribute('aria-label', t('visit.write'));
  box.append(save);
  return box;
}

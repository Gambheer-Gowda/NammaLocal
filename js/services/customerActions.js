import { supabase } from '../config/supabase.js';
import { t } from '../utils/i18n.js';
import { setAlert } from '../utils/ui.js';
import { el, whatsappLink, formatIstTimestamp } from './discoverService.js';
import { openRazorpayCheckout } from './paymentService.js';

export function enquiry(shop) {
  const box = el('div');
  const items = shop.products.filter((p) => p.is_active && p.availability === 'available');
  if (!items.length) return box;
  const totalEl = el('p', `${t('visit.total', 'Total')}: ₹0.00`, 'detail-value');
  totalEl.style.marginBottom = '0.75rem';
  const alertEl = el('div', '', 'alert');
  alertEl.hidden = true;

  const inputs = items.map((p) => {
    const wrap = el('div', null, 'field');
    const qty = p.stock_quantity != null ? Number(p.stock_quantity) : 10;
    const stockNote = ` • ${t('explore.inStock', 'In stock')}: ${qty}`;
    const updatedFmt = formatIstTimestamp(p.stock_updated_at || p.updated_at || p.created_at);
    const labelText = updatedFmt
      ? `${p.name} (₹${p.price}${stockNote}) — ${t('explore.lastUpdated')}: ${updatedFmt} `
      : `${p.name} (₹${p.price}${stockNote}) `;
    const label = el('label', labelText);
    const input = el('input');
    input.type = 'number';
    input.min = '0';
    input.step = '1';
    input.inputMode = 'numeric';
    input.pattern = '[0-9]*';
    input.placeholder = '0';
    input.max = String(qty);
    input.addEventListener('input', () => {
      const clean = input.value.replace(/\D+/g, '');
      if (input.value !== clean) input.value = clean;
    });
    label.append(input);
    wrap.append(label);
    box.append(wrap);
    return { p, input };
  });

  const calcOrder = () => {
    const picked = inputs.filter((x) => Number(x.input.value) > 0);
    const total = picked.reduce((sum, x) => sum + Number(x.p.price) * Number(x.input.value), 0);
    const lines = picked.map((x) => `${x.p.name} x ${x.input.value}`);
    return { picked, total, lines };
  };

  for (const { input } of inputs) {
    input.addEventListener('input', () => {
      const { total } = calcOrder();
      totalEl.textContent = `${t('visit.total', 'Total')}: ₹${total.toFixed(2)}`;
    });
  }

  const send = el('button', t('visit.send'), 'btn btn-outline');
  send.type = 'button';
  send.onclick = () => {
    const { lines } = calcOrder();
    if (!lines.length) { alert(t('visit.pick')); return; }
    const text = encodeURIComponent([t('visit.hello'), ...lines].join('\n'));
    window.open(`${whatsappLink(shop.whatsapp_number)}?text=${text}`, '_blank', 'noopener');
  };

  const payBtn = el('button', t('visit.payRazorpay', 'Pay with UPI'), 'btn btn-primary');
  payBtn.type = 'button';
  payBtn.onclick = async () => {
    const { total, lines } = calcOrder();
    if (!lines.length) { alert(t('visit.pick')); return; }
    setAlert(alertEl, '');
    payBtn.disabled = true;
    try {
      const res = await openRazorpayCheckout({
        amountInr: total,
        shopName: shop.name,
        description: lines.join(', ').slice(0, 250),
      });
      if (res.ok && res.method === 'upi') {
        setAlert(alertEl, t('visit.upiRedirect', 'You will be redirected to your UPI app.'), 'success');
        window.location.href = res.upiUrl;
      } else if (res.ok) {
        setAlert(alertEl, `${t('visit.paymentSuccess', 'Payment successful! Reference ID')}: ${res.paymentId}`, 'success');
      } else if (res.reason !== 'DISMISSED') {
        setAlert(alertEl, res.error || t('auth.errorGeneric'), 'error');
      }
    } catch (err) {
      setAlert(alertEl, err.message || t('auth.errorGeneric'), 'error');
    } finally {
      payBtn.disabled = false;
    }
  };

  const actions = el('div', null, 'actions-row');
  actions.append(payBtn, send);
  box.prepend(el('h2', t('visit.enquiry')));
  box.append(totalEl, alertEl, actions);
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

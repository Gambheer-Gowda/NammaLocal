import { supabase as db } from '../config/supabase.js';
import { initNavbar } from '../utils/ui.js';
import { t } from '../utils/i18n.js';
import { requireAuth } from '../auth/auth.js';
import { getOwnerBusiness } from '../services/businessService.js';
import { el, whatsappLink } from '../services/discoverService.js';

const PAGES = ['products', 'billing', 'sales', 'udhaar', 'expenses', 'day-summary', 'analytics', 'offers', 'qr'];
const L = (k) => t(`shop.${k}`);
const money = (n) => `₹${Number(n).toFixed(2)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const root = document.getElementById('app');
const page = document.body.dataset.page;
let shop;

async function run(query) {
  const { data, error } = await query;
  if (error) { alert(error.message); throw error; }
  return data;
}

function field(key, type = 'text', options) {
  const wrap = el('div', null, 'field');
  const input = el(options ? 'select' : 'input');
  if (options) input.append(...options.map(([value, label]) => new Option(label, value)));
  else input.type = type;
  if (type === 'number') { input.min = '0'; input.step = '0.01'; }
  wrap.append(el('label', L(key)), input);
  wrap.querySelector('label').append(input);
  return { wrap, input };
}

function button(key, action) {
  const b = el('button', L(key), 'btn btn-outline btn-sm');
  b.type = 'button';
  b.onclick = async () => { b.disabled = true; try { await action(); } finally { b.disabled = false; } };
  return b;
}

function row(text, ...actions) {
  const card = el('div', null, 'card');
  card.append(el('p', text), ...actions);
  return card;
}

const list = (items) => (items.length ? items : [el('p', L('empty'))]);
const mine = (table, columns = '*') => db.from(table).select(columns).eq('business_id', shop.id).order('created_at', { ascending: false });
const balance = (c) => c.credit_entries
  .filter((e) => e.bills?.status !== 'cancelled')
  .reduce((s, e) => s + (e.type === 'credit' ? 1 : -1) * Number(e.amount), 0);
const customers = () => run(mine('credit_customers', '*, credit_entries(*, bills(status))'));

const views = {
  async offers() {
    const title = field('title'), details = field('details'), from = field('from', 'date'), to = field('to', 'date');
    from.input.value = to.input.value = today();
    const items = await run(mine('offers'));
    return [title.wrap, details.wrap, from.wrap, to.wrap, button('add', async () => {
      if (!title.input.value.trim() || !from.input.value || to.input.value < from.input.value) { alert(L('checkOffer')); return; }
      await run(db.from('offers').insert({ business_id: shop.id, title: title.input.value.trim(), description: details.input.value.trim() || null, starts_on: from.input.value, ends_on: to.input.value }));
      await draw();
    }), ...list(items.map((o) => row(`${o.title} | ${o.starts_on} - ${o.ends_on}${o.ends_on < today() ? ` (${L('expired')})` : ''}`,
      button('delete', async () => {
        if (confirm(L('confirm'))) { await run(db.from('offers').delete().eq('id', o.id)); await draw(); }
      }))))];
  },

  async qr() {
    if (shop.status !== 'approved') return [el('p', L('needApproval'))];
    const url = new URL(`../business.html?id=${shop.id}`, location.href).href;
    const code = el('div', null, 'card');
    new QRCode(code, { text: url, width: 240, height: 240 });
    return [el('h2', shop.name), code, el('p', url), button('download', async () => {
      const a = el('a');
      a.href = code.querySelector('canvas').toDataURL('image/png');
      a.download = 'shop-qr.png';
      a.click();
    }), button('print', async () => window.print())];
  },

  async products() {
    const name = field('name'), price = field('price', 'number');
    const items = await run(mine('products'));
    return [name.wrap, price.wrap, button('add', async () => {
      if (!name.input.value.trim() || price.input.value === '') return;
      await run(db.from('products').insert({ business_id: shop.id, name: name.input.value.trim(), price: price.input.value }));
      await draw();
    }), ...list(items.map((p) => row(`${p.name}: ${money(p.price)}${p.is_active ? '' : ` (${L('inactive')})`}`,
      button('editPrice', async () => {
        const value = prompt(L('price'), p.price);
        if (value) { await run(db.from('products').update({ price: value }).eq('id', p.id)); await draw(); }
      }),
      button(p.is_active ? 'deactivate' : 'activate', async () => {
        await run(db.from('products').update({ is_active: !p.is_active }).eq('id', p.id)); await draw();
      }))))];
  },

  async billing() {
    const items = (await run(mine('products'))).filter((p) => p.is_active);
    const people = await customers();
    const qty = items.map((p) => ({ p, ...field('qty', 'number') }));
    const discount = field('discount', 'number');
    const type = field('payment', null, [['paid', L('paid')], ['udhaar', L('udhaar')]]);
    const who = field('customer', null, [['', '-'], ...people.map((c) => [c.id, c.name])]);
    const total = el('h2');
    const sum = () => qty.reduce((s, q) => s + q.p.price * Number(q.input.value), 0) - Number(discount.input.value);
    const refresh = () => { total.textContent = `${L('total')}: ${money(sum())}`; };
    [...qty, discount].forEach((f) => { f.input.oninput = refresh; });
    qty.forEach((q) => q.wrap.prepend(el('strong', `${q.p.name} (${money(q.p.price)})`)));
    refresh();
    const result = el('div');
    return [...list(qty.map((q) => q.wrap)), discount.wrap, type.wrap, who.wrap, total, button('save', async () => {
      const chosen = qty.filter((q) => Number(q.input.value) > 0);
      if (!chosen.length) return;
      const bill = await run(db.rpc('create_bill', {
        p_business_id: shop.id,
        p_items: chosen.map((q) => ({ product_id: q.p.id, quantity: Number(q.input.value) })),
        p_discount: Number(discount.input.value),
        p_payment_type: type.input.value,
        p_credit_customer_id: who.input.value || null,
      }));
      const text = [shop.name, bill.bill_number, ...chosen.map((q) => `${q.p.name} x ${q.input.value}`), `${L('total')}: ${money(bill.total_amount)}`].join('\n');
      const send = el('a', L('send'), 'btn btn-primary');
      send.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
      send.target = '_blank';
      const printLink = el('a', L('printBill'), 'btn btn-outline');
      printLink.href = `bill.html?id=${encodeURIComponent(bill.id)}`;
      result.replaceChildren(el('p', `${L('saved')} ${bill.bill_number}`), send, printLink);
      [...qty, discount].forEach((f) => { f.input.value = ''; });
      refresh();
    }), result];
  },

  async sales() {
    const bills = await run(mine('bills', '*, bill_items(*), credit_entries(credit_customers(name, phone))'));
    const search = field('searchSales', 'search');
    const from = field('from', 'date');
    const to = field('to', 'date');
    const payFilter = field('payment', null, [['all', L('all')], ['paid', L('paid')], ['udhaar', L('udhaar')]]);
    const sortOrder = field('sort', null, [['newest', L('newestFirst')], ['oldest', L('oldestFirst')]]);
    const countEl = el('p', '');
    const resultsEl = el('div', null, 'cards-stack');

    const controls = el('div', null, 'card');
    const grid = el('div', null, 'form-grid');
    grid.append(search.wrap, payFilter.wrap, from.wrap, to.wrap, sortOrder.wrap);
    const clearBtn = button('clearFilters', async () => {
      search.input.value = '';
      from.input.value = '';
      to.input.value = '';
      payFilter.input.value = 'all';
      sortOrder.input.value = 'newest';
      renderSales();
    });
    controls.append(grid, clearBtn);

    const istDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const renderSales = () => {
      const q = search.input.value.trim().toLowerCase();
      const pay = payFilter.input.value;
      const fromVal = from.input.value;
      const toVal = to.input.value;
      const asc = sortOrder.input.value === 'oldest';

      const filtered = bills
        .filter((b) => {
          if (pay !== 'all' && b.payment_type !== pay) return false;
          const day = istDay(b.created_at);
          if (fromVal && day < fromVal) return false;
          if (toVal && day > toVal) return false;
          if (q) {
            const cust = b.credit_entries?.[0]?.credit_customers;
            const hay = [b.bill_number, cust?.name, cust?.phone]
              .filter(Boolean)
              .map((v) => v.toLowerCase());
            if (!hay.some((v) => v.includes(q))) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          return asc ? diff : -diff;
        });

      countEl.textContent = `${L('matchingBills')}: ${filtered.length}`;
      resultsEl.replaceChildren(...list(filtered.map((b) => {
        const cust = b.credit_entries?.[0]?.credit_customers;
        const custLabel = cust ? ` | ${cust.name}${cust.phone ? ` (${cust.phone})` : ''}` : '';
        const printLink = el('a', L('printBill'), 'btn btn-outline btn-sm');
        printLink.href = `bill.html?id=${encodeURIComponent(b.id)}`;
        return row(
          `${b.bill_number} | ${new Date(b.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} | ${money(b.total_amount)} | ${L(b.payment_type)} | ${L(b.status)}${custLabel} | ${b.bill_items.map((i) => `${i.item_name} x ${i.quantity}`).join(', ')}`,
          printLink,
          ...(b.status === 'completed' ? [button('cancel', async () => {
            if (confirm(L('confirm'))) { await run(db.rpc('cancel_bill', { bill_id: b.id })); await draw(); }
          })] : [])
        );
      })));
    };

    search.input.oninput = renderSales;
    from.input.onchange = renderSales;
    to.input.onchange = renderSales;
    payFilter.input.onchange = renderSales;
    sortOrder.input.onchange = renderSales;
    renderSales();

    return [controls, countEl, resultsEl];
  },

  async udhaar() {
    const name = field('name'), phone = field('phone', 'tel');
    const people = await customers();
    return [name.wrap, phone.wrap, button('add', async () => {
      if (!name.input.value.trim()) return;
      await run(db.from('credit_customers').insert({ business_id: shop.id, name: name.input.value.trim(), phone: phone.input.value.trim() }));
      await draw();
    }), ...list(people.map((c) => {
      const due = balance(c);
      const entry = (kind) => button(kind === 'credit' ? 'give' : 'receive', async () => {
        const amount = Number(prompt(L('amount')));
        if (amount > 0) { await run(db.from('credit_entries').insert({ credit_customer_id: c.id, type: kind, amount })); await draw(); }
      });
      const remind = el('a', L('remind'), 'btn btn-outline btn-sm');
      remind.href = `${whatsappLink(c.phone)}?text=${encodeURIComponent(`${shop.name}: ${L('due')} ${money(due)}`)}`;
      remind.target = '_blank';
      return row(`${c.name} | ${L('due')}: ${money(due)}`, entry('credit'), entry('payment'), remind);
    }))];
  },

  async expenses() {
    const cats = ['rent', 'electricity', 'stock', 'transport', 'maintenance', 'other'];
    const title = field('title'), amount = field('amount', 'number'), date = field('date', 'date'), note = field('note');
    const category = field('category', null, cats.map((c) => [c, L(c)]));
    date.input.value = today();
    const statusMsg = el('p', '');
    const items = await run(mine('expenses'));

    const dlg = el('dialog', null, 'app-dialog');
    const dlgTitle = el('h2', L('editExpense'), 'card-title');
    const dlgErr = el('p', '');
    const eTitle = field('title');
    const eCategory = field('category', null, cats.map((c) => [c, L(c)]));
    const eAmount = field('amount', 'number');
    const eDate = field('date', 'date');
    const eNote = field('note');
    let editingId = null;
    let dirty = false;

    [eTitle.input, eCategory.input, eAmount.input, eDate.input, eNote.input].forEach((inp) => {
      inp.addEventListener('input', () => { dirty = true; });
      inp.addEventListener('change', () => { dirty = true; });
    });

    const saveBtn = el('button', L('saveChanges'), 'btn btn-primary btn-sm');
    saveBtn.type = 'button';
    saveBtn.onclick = async () => {
      const tVal = eTitle.input.value.trim();
      const aVal = Number(eAmount.input.value);
      const dVal = eDate.input.value;
      if (!tVal || !dVal || !(aVal > 0)) {
        dlgErr.textContent = L('checkExpense');
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = L('saving');
      try {
        await run(db.from('expenses').update({
          title: tVal,
          category: eCategory.input.value,
          amount: aVal,
          expense_date: dVal,
          description: eNote.input.value.trim() || null,
        }).eq('id', editingId));
        dirty = false;
        dlg.close();
        await draw();
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = L('saveChanges');
      }
    };

    const cancelBtn = el('button', L('cancelEdit'), 'btn btn-outline btn-sm');
    cancelBtn.type = 'button';
    cancelBtn.onclick = () => {
      if (dirty && !confirm(L('discardChanges'))) return;
      dirty = false;
      dlg.close();
    };

    const dlgActions = el('div', null, 'actions-row');
    dlgActions.append(saveBtn, cancelBtn);
    dlg.append(dlgTitle, dlgErr, eTitle.wrap, eCategory.wrap, eAmount.wrap, eDate.wrap, eNote.wrap, dlgActions);

    return [title.wrap, category.wrap, amount.wrap, date.wrap, note.wrap, button('add', async () => {
      const aVal = Number(amount.input.value);
      if (!title.input.value.trim() || !date.input.value || !(aVal > 0)) {
        statusMsg.textContent = L('checkExpense');
        return;
      }
      await run(db.from('expenses').insert({
        business_id: shop.id,
        title: title.input.value.trim(),
        category: category.input.value,
        amount: aVal,
        expense_date: date.input.value,
        description: note.input.value.trim() || null,
      }));
      await draw();
    }), statusMsg, dlg, ...list(items.map((x) => row(
      `${x.expense_date} | ${x.title} | ${L(x.category)} | ${money(x.amount)}${x.description ? ` | ${x.description}` : ''}`,
      button('edit', async () => {
        editingId = x.id;
        eTitle.input.value = x.title || '';
        eCategory.input.value = x.category || 'other';
        eAmount.input.value = x.amount;
        eDate.input.value = x.expense_date || today();
        eNote.input.value = x.description || '';
        dlgErr.textContent = '';
        dirty = false;
        dlg.showModal();
      }),
      button('delete', async () => {
        if (confirm(L('confirm'))) { await run(db.from('expenses').delete().eq('id', x.id)); await draw(); }
      })
    )))];
  },

  async 'day-summary'() {
    const from = field('from', 'date'), to = field('to', 'date');
    from.input.value = to.input.value = today();
    const out = el('div');
    const show = async () => {
      const start = new Date(`${from.input.value}T00:00:00+05:30`), end = new Date(`${to.input.value}T23:59:59.999+05:30`);
      const inRange = (x) => new Date(x.created_at) >= start && new Date(x.created_at) <= end;
      const bills = (await run(mine('bills'))).filter((b) => b.status === 'completed' && inRange(b));
      const entries = (await customers()).flatMap((c) => c.credit_entries).filter((e) => e.bills?.status !== 'cancelled' && inRange(e));
      const spent = (await run(mine('expenses'))).filter((x) => x.expense_date >= from.input.value && x.expense_date <= to.input.value);
      const add = (rows, key = 'amount') => rows.reduce((s, r) => s + Number(r[key]), 0);
      const sales = add(bills, 'total_amount');
      const collected = add(entries.filter((e) => e.type === 'payment'));
      out.replaceChildren(...[
        ['totalSales', money(sales)],
        ['received', money(add(bills.filter((b) => b.payment_type === 'paid'), 'total_amount') + collected)],
        ['given', money(add(entries.filter((e) => e.type === 'credit')))],
        ['collected', money(collected)],
        ['expenses', money(add(spent))],
        ['profit', money(sales - add(spent))],
        ['count', bills.length],
        ['average', money(bills.length ? sales / bills.length : 0)],
      ].map(([key, value]) => row(`${L(key)}: ${value}`)));
    };
    await show();
    return [from.wrap, to.wrap, button('show', show), out];
  },
};

async function draw() {
  const nav = el('div', null, 'actions-row');
  nav.append(...['dashboard', ...PAGES].map((p) => {
    const a = el('a', L(p), `btn btn-sm ${p === page ? 'btn-primary' : 'btn-outline'}`);
    a.href = `${p}.html`;
    return a;
  }));
  root.replaceChildren(nav, el('h1', L(page)), ...(shop ? await views[page]() : [el('p', L('noShop'))]));
}

await initNavbar('dashboard');
const auth = await requireAuth(['owner']);
if (auth?.profile) {
  shop = (await getOwnerBusiness(auth.user.id)).data;
  document.addEventListener('languagechange', draw);
  await draw();
}

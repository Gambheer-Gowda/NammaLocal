import { supabase as db } from '../config/supabase.js';
import { initNavbar } from '../utils/ui.js';
import { t } from '../utils/i18n.js';
import { requireAuth } from '../auth/auth.js';
import { getOwnerBusiness } from '../services/businessService.js';
import { el, whatsappLink, formatIstTimestamp } from '../services/discoverService.js';
import {
  IMAGE_MIME_TYPES,
  RECEIPT_MIME_TYPES,
  validateFile,
  uploadPublicImage,
  uploadPrivateReceipt,
  getReceiptSignedUrl,
  deleteOwnedFile,
} from '../services/storageService.js';

const PAGES = ['products', 'billing', 'sales', 'udhaar', 'expenses', 'day-summary', 'analytics', 'offers', 'qr', 'sponsorship', 'settings'];
const L = (k) => t(`shop.${k}`);
const money = (n) => `₹${Number(n).toFixed(2)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const root = document.getElementById('app');
const page = document.body.dataset.page;
let shop;
let ownerId;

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
  const card = el('div', null, 'card nl-subsquare-card');
  const title = el('p', text, 'nl-subsquare-title');
  card.append(title);
  if (actions.length) {
    const actRow = el('div', null, 'actions-row nl-subsquare-actions');
    actRow.append(...actions);
    card.append(actRow);
  }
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
    const box = el('section', null, 'card nl-qr-box');
    const brandPill = el('span', t('app.name', 'ನಮ್ಮ Local').toUpperCase(), 'nl-qr-brand');
    const title = el('h2', shop.name, 'nl-qr-title');
    const loc = el('p', shop.locality || '', 'nl-qr-locality');
    const frame = el('div', null, 'nl-qr-frame');
    new QRCode(frame, { text: url, width: 220, height: 220 });
    const hint = el('p', L('qrHint') !== 'shop.qrHint' ? L('qrHint') : 'Scan this QR code to view our shop, products, offers & WhatsApp contact.', 'nl-qr-hint');
    const linkText = el('p', url, 'nl-qr-url');
    const actions = el('div', null, 'actions-row nl-subsquare-actions');
    actions.style.justifyContent = 'center';

    const copyBtn = el('button', L('copyLink') !== 'shop.copyLink' ? L('copyLink') : 'Copy link', 'btn btn-outline btn-sm');
    copyBtn.type = 'button';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        const orig = copyBtn.textContent;
        copyBtn.textContent = L('copied') !== 'shop.copied' ? L('copied') : 'Copied!';
        setTimeout(() => { copyBtn.textContent = orig; }, 1600);
      } catch {
        prompt(L('copyLink') !== 'shop.copyLink' ? L('copyLink') : 'Copy link', url);
      }
    };

    const dlBtn = button('download', async () => {
      const a = el('a');
      a.href = frame.querySelector('canvas').toDataURL('image/png');
      a.download = 'shop-qr.png';
      a.click();
    });
    const printBtn = button('print', async () => window.print());
    printBtn.className = 'btn btn-primary btn-sm nl-qr-print-btn';

    actions.append(copyBtn, dlBtn, printBtn);
    box.append(brandPill, title, ...(shop.locality ? [loc] : []), frame, hint, linkText, actions);
    return [box];
  },

  async products() {
    const name = field('name'), price = field('price', 'number'), stock = field('stockQty', 'number');
    stock.input.step = '1';
    stock.input.value = '0';
    const imgField = field('image', 'file');
    imgField.input.accept = 'image/jpeg,image/png,image/webp';
    const preview = el('img');
    preview.hidden = true;
    preview.style.maxHeight = '100px';
    preview.style.borderRadius = '8px';
    const errMsg = el('p', '');

    imgField.input.onchange = () => {
      errMsg.textContent = '';
      const file = imgField.input.files?.[0];
      if (!file) { preview.hidden = true; return; }
      const check = validateFile(file, IMAGE_MIME_TYPES);
      if (!check.valid) {
        imgField.input.value = '';
        preview.hidden = true;
        errMsg.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidImageType');
        return;
      }
      preview.src = URL.createObjectURL(file);
      preview.alt = name.input.value || 'Product';
      preview.hidden = false;
    };

    const items = await run(mine('products'));

    async function updateProductRow(productId, patch) {
      const fullPatch = { ...patch, updated_at: new Date().toISOString() };
      const { error } = await db
        .from('products')
        .update(fullPatch)
        .eq('id', productId);
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (msg.includes('updated_at') || msg.includes('stock_quantity') || msg.includes('stock_updated_at')) {
          const { updated_at, stock_quantity, stock_updated_at, ...safePatch } = fullPatch;
          await run(db.from('products').update(safePatch).eq('id', productId));
          return;
        }
        alert(error.message);
        throw error;
      }
    }

    const imgDlg = el('dialog', null, 'app-dialog');
    const dlgTitle = el('h2', L('editImage'), 'card-title');
    const dlgPreview = el('img');
    dlgPreview.style.maxHeight = '160px';
    dlgPreview.style.borderRadius = '8px';
    const dlgFile = field('image', 'file');
    dlgFile.input.accept = 'image/jpeg,image/png,image/webp';
    const dlgErr = el('p', '');
    let editingProduct = null;

    dlgFile.input.onchange = () => {
      dlgErr.textContent = '';
      const f = dlgFile.input.files?.[0];
      if (!f) return;
      const check = validateFile(f, IMAGE_MIME_TYPES);
      if (!check.valid) {
        dlgFile.input.value = '';
        dlgErr.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidImageType');
        return;
      }
      dlgPreview.src = URL.createObjectURL(f);
      dlgPreview.hidden = false;
    };

    const saveImgBtn = el('button', L('saveChanges'), 'btn btn-primary btn-sm');
    saveImgBtn.type = 'button';
    saveImgBtn.onclick = async () => {
      const f = dlgFile.input.files?.[0];
      if (!f || !editingProduct) return;
      saveImgBtn.disabled = true;
      saveImgBtn.textContent = L('uploading');
      try {
        const { url, error } = await uploadPublicImage('product-images', ownerId, f);
        if (error) { dlgErr.textContent = error.message || L('uploadFailed'); return; }
        const oldUrl = editingProduct.image_url;
        await updateProductRow(editingProduct.id, { image_url: url });
        if (oldUrl && oldUrl !== url) await deleteOwnedFile('product-images', ownerId, oldUrl);
        imgDlg.close();
        await draw();
      } finally {
        saveImgBtn.disabled = false;
        saveImgBtn.textContent = L('saveChanges');
      }
    };

    const removeImgBtn = el('button', L('removeImage'), 'btn btn-danger btn-sm');
    removeImgBtn.type = 'button';
    removeImgBtn.onclick = async () => {
      if (!editingProduct?.image_url) return;
      removeImgBtn.disabled = true;
      try {
        const oldUrl = editingProduct.image_url;
        await updateProductRow(editingProduct.id, { image_url: null });
        await deleteOwnedFile('product-images', ownerId, oldUrl);
        imgDlg.close();
        await draw();
      } finally {
        removeImgBtn.disabled = false;
      }
    };

    const closeImgBtn = el('button', L('cancelEdit'), 'btn btn-outline btn-sm');
    closeImgBtn.type = 'button';
    closeImgBtn.onclick = () => imgDlg.close();

    const dlgActions = el('div', null, 'actions-row');
    dlgActions.append(saveImgBtn, removeImgBtn, closeImgBtn);
    imgDlg.append(dlgTitle, dlgErr, dlgPreview, dlgFile.wrap, dlgActions);

    return [name.wrap, price.wrap, stock.wrap, imgField.wrap, preview, errMsg, button('add', async () => {
      errMsg.textContent = '';
      if (!name.input.value.trim() || price.input.value === '') return;
      const qty = Math.max(0, Math.floor(Number(stock.input.value || 0)));
      let imageUrl = null;
      const f = imgField.input.files?.[0];
      if (f) {
        const { url, error } = await uploadPublicImage('product-images', ownerId, f);
        if (error) { errMsg.textContent = error.message || L('uploadFailed'); return; }
        imageUrl = url;
      }
      const insertPayload = {
        business_id: shop.id,
        name: name.input.value.trim(),
        price: price.input.value,
        stock_quantity: qty,
        stock_updated_at: new Date().toISOString(),
        availability: qty > 0 ? 'available' : 'unavailable',
        image_url: imageUrl,
      };
      const { error: insErr } = await db.from('products').insert(insertPayload);
      if (insErr) {
        const msg = String(insErr.message || '').toLowerCase();
        if (msg.includes('stock_quantity') || msg.includes('stock_updated_at')) {
          await run(db.from('products').insert({
            business_id: shop.id,
            name: name.input.value.trim(),
            price: price.input.value,
            availability: qty > 0 ? 'available' : 'unavailable',
            image_url: imageUrl,
          }));
        } else {
          alert(insErr.message);
          throw insErr;
        }
      }
      await draw();
    }), imgDlg, ...list(items.map((p) => {
      const isAvail = p.availability === 'available';
      const displayQty = p.stock_quantity != null ? p.stock_quantity : (isAvail ? 10 : 0);
      const stockText = ` | ${L('stockQty') !== 'shop.stockQty' ? L('stockQty') : 'Stock'}: ${displayQty}`;
      const updatedTs = p.stock_updated_at || p.updated_at || p.created_at;
      const updatedText = updatedTs
        ? ` | ${L('updatedAt') !== 'shop.updatedAt' ? L('updatedAt') : 'Updated'}: ${new Date(updatedTs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}`
        : '';
      const card = row(`${p.name}: ${money(p.price)}${stockText}${updatedText}${p.is_active ? '' : ` (${L('inactive')})`}`,
        button('editPrice', async () => {
          const value = prompt(L('price'), p.price);
          if (value) { await updateProductRow(p.id, { price: value }); await draw(); }
        }),
        button('updateStock', async () => {
          const val = prompt(L('stockQty') !== 'shop.stockQty' ? L('stockQty') : 'Stock quantity', p.stock_quantity ?? 0);
          if (val === null) return;
          const nextQty = Math.max(0, Math.floor(Number(val)));
          if (Number.isNaN(nextQty)) return;
          await updateProductRow(p.id, {
            stock_quantity: nextQty,
            stock_updated_at: new Date().toISOString(),
            availability: nextQty > 0 ? 'available' : 'unavailable',
          });
          await draw();
        }),
        button(isAvail ? 'markUnavailable' : 'markAvailable', async () => {
          await updateProductRow(p.id, {
            availability: isAvail ? 'unavailable' : 'available',
            stock_updated_at: new Date().toISOString(),
          });
          await draw();
        }),
        button('editImage', async () => {
          editingProduct = p;
          dlgFile.input.value = '';
          dlgErr.textContent = '';
          if (p.image_url) {
            dlgPreview.src = p.image_url;
            dlgPreview.alt = p.name;
            dlgPreview.hidden = false;
            removeImgBtn.hidden = false;
          } else {
            dlgPreview.hidden = true;
            removeImgBtn.hidden = true;
          }
          imgDlg.showModal();
        }),
        button(p.is_active ? 'deactivate' : 'activate', async () => {
          await updateProductRow(p.id, { is_active: !p.is_active }); await draw();
        }));
      const updatedTime = formatIstTimestamp(p.updated_at || p.created_at);
      if (updatedTime) {
        const meta = el('p', `${L('lastUpdated')}: ${updatedTime}`, 'nl-product-updated');
        const actRow = card.querySelector('.nl-subsquare-actions');
        if (actRow) card.insertBefore(meta, actRow);
        else card.append(meta);
      }
      if (p.image_url) {
        const thumb = el('img');
        thumb.src = p.image_url;
        thumb.alt = p.name;
        thumb.style.maxHeight = '72px';
        thumb.style.borderRadius = '6px';
        thumb.style.marginBottom = '8px';
        card.prepend(thumb);
      }
      return card;
    }))];
  },

  async billing() {
    const items = (await run(mine('products'))).filter((p) => p.is_active);
    const people = await customers();
    const qty = items.map((p) => {
      const q = { p, ...field('qty', 'number') };
      q.input.step = '1';
      q.input.min = '0';
      q.input.inputMode = 'numeric';
      q.input.pattern = '[0-9]*';
      q.input.placeholder = '0';
      return q;
    });
    const discount = field('discount', 'number');
    const type = field('payment', null, [['paid', L('paid')], ['udhaar', L('udhaar')]]);
    const who = field('customer', null, [['', '-'], ...people.map((c) => [c.id, c.name])]);
    const total = el('h2');
    const sum = () => qty.reduce((s, q) => s + q.p.price * (parseInt(q.input.value, 10) || 0), 0) - Number(discount.input.value || 0);
    const refresh = () => { total.textContent = `${L('total')}: ${money(sum())}`; };
    qty.forEach((f) => {
      f.input.oninput = () => {
        const clean = f.input.value.replace(/\D+/g, '');
        if (f.input.value !== clean) f.input.value = clean;
        refresh();
      };
    });
    discount.input.oninput = refresh;

    const prodGrid = el('div', null, 'nl-subsquare-grid');
    if (qty.length) {
      for (const q of qty) {
        const box = el('div', null, 'nl-subsquare-card');
        const head = el('div', `${q.p.name} (${money(q.p.price)})`, 'nl-subsquare-title');
        box.append(head, q.wrap);
        prodGrid.append(box);
      }
    } else {
      prodGrid.append(el('p', L('empty')));
    }

    refresh();
    const result = el('div');
    return [prodGrid, discount.wrap, type.wrap, who.wrap, total, button('save', async () => {
      const chosen = qty.filter((q) => (parseInt(q.input.value, 10) || 0) > 0);
      if (!chosen.length) return;
      const bill = await run(db.rpc('create_bill', {
        p_business_id: shop.id,
        p_items: chosen.map((q) => ({ product_id: q.p.id, quantity: parseInt(q.input.value, 10) })),
        p_discount: Number(discount.input.value || 0),
        p_payment_type: type.input.value,
        p_credit_customer_id: who.input.value || null,
      }));
      const text = [shop.name, bill.bill_number, ...chosen.map((q) => `${q.p.name} x ${parseInt(q.input.value, 10)}`), `${L('total')}: ${money(bill.total_amount)}`].join('\n');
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
      if (!filtered.length) {
        resultsEl.replaceChildren(el('p', L('empty')));
        return;
      }

      const wrap = el('div', null, 'nl-sales-table-wrap');
      const table = el('table', null, 'nl-sales-table');
      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      for (const col of [L('billNumber') !== 'shop.billNumber' ? L('billNumber') : 'BILL NO.', L('date') !== 'shop.date' ? L('date') : 'DATE', L('customer') !== 'shop.customer' ? L('customer') : 'UDHAAR CUSTOMER', L('payment') !== 'shop.payment' ? L('payment') : 'PAYMENT', L('total') !== 'shop.total' ? L('total') : 'TOTAL', L('details') !== 'shop.details' ? L('details') : 'DETAILS']) {
        headRow.append(el('th', col));
      }
      thead.append(headRow);

      const tbody = document.createElement('tbody');
      for (const b of filtered) {
        const tr = document.createElement('tr');
        const tdBill = document.createElement('td');
        const billNum = el('strong', b.bill_number);
        const statusBadge = el('span', String(L(b.status) || b.status).toUpperCase(), `badge ${b.status === 'completed' ? 'badge-approved' : 'badge-rejected'}`);
        statusBadge.style.marginLeft = '0.5rem';
        tdBill.append(billNum, statusBadge);

        const tdDate = el('td', new Date(b.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }));
        const cust = b.credit_entries?.[0]?.credit_customers;
        const tdCust = el('td', cust ? `${cust.name}${cust.phone ? ` (${cust.phone})` : ''}` : '-');
        const tdPay = el('td', L(b.payment_type));
        const tdTotal = el('td', money(b.total_amount));
        tdTotal.style.fontWeight = '700';

        const tdActions = document.createElement('td');
        const actRow = el('div', null, 'actions-row');
        actRow.style.marginTop = '0';
        const printLink = el('a', L('printBill'), 'btn btn-outline btn-sm');
        printLink.href = `bill.html?id=${encodeURIComponent(b.id)}`;
        actRow.append(printLink);
        if (b.status === 'completed') {
          const cancelBtn = button('cancel', async () => {
            if (confirm(L('confirm'))) { await run(db.rpc('cancel_bill', { bill_id: b.id })); await draw(); }
          });
          cancelBtn.className = 'btn btn-danger btn-sm';
          actRow.append(cancelBtn);
        }
        tdActions.append(actRow);

        tr.append(tdBill, tdDate, tdCust, tdPay, tdTotal, tdActions);
        tbody.append(tr);
      }
      table.append(thead, tbody);
      wrap.append(table);
      resultsEl.replaceChildren(wrap);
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
    const receiptField = field('receipt', 'file');
    receiptField.input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
    const receiptPreview = el('img');
    receiptPreview.hidden = true;
    receiptPreview.style.maxHeight = '100px';
    receiptPreview.style.borderRadius = '8px';
    date.input.value = today();
    const statusMsg = el('p', '');
    const items = await run(mine('expenses'));

    receiptField.input.onchange = () => {
      statusMsg.textContent = '';
      const f = receiptField.input.files?.[0];
      if (!f) { receiptPreview.hidden = true; return; }
      const check = validateFile(f, RECEIPT_MIME_TYPES);
      if (!check.valid) {
        receiptField.input.value = '';
        receiptPreview.hidden = true;
        statusMsg.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidReceiptType');
        return;
      }
      if (f.type.startsWith('image/')) {
        receiptPreview.src = URL.createObjectURL(f);
        receiptPreview.hidden = false;
      } else {
        receiptPreview.hidden = true;
      }
    };

    const dlg = el('dialog', null, 'app-dialog');
    const dlgTitle = el('h2', L('editExpense'), 'card-title');
    const dlgErr = el('p', '');
    const eTitle = field('title');
    const eCategory = field('category', null, cats.map((c) => [c, L(c)]));
    const eAmount = field('amount', 'number');
    const eDate = field('date', 'date');
    const eNote = field('note');
    const eReceipt = field('receipt', 'file');
    eReceipt.input.accept = 'image/jpeg,image/png,image/webp,application/pdf';
    const eRemoveReceiptBtn = el('button', L('removeReceipt'), 'btn btn-danger btn-sm');
    eRemoveReceiptBtn.type = 'button';
    let editingId = null;
    let existingReceiptPath = null;
    let receiptRemoved = false;
    let dirty = false;

    [eTitle.input, eCategory.input, eAmount.input, eDate.input, eNote.input, eReceipt.input].forEach((inp) => {
      inp.addEventListener('input', () => { dirty = true; });
      inp.addEventListener('change', () => { dirty = true; });
    });

    eReceipt.input.onchange = () => {
      dlgErr.textContent = '';
      const f = eReceipt.input.files?.[0];
      if (!f) return;
      const check = validateFile(f, RECEIPT_MIME_TYPES);
      if (!check.valid) {
        eReceipt.input.value = '';
        dlgErr.textContent = check.reason === 'size' ? L('invalidFileSize') : L('invalidReceiptType');
        return;
      }
      receiptRemoved = false;
    };

    eRemoveReceiptBtn.onclick = () => {
      eReceipt.input.value = '';
      receiptRemoved = true;
      dirty = true;
      eRemoveReceiptBtn.hidden = true;
    };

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
        let nextReceipt = receiptRemoved ? null : existingReceiptPath;
        const newFile = eReceipt.input.files?.[0];
        if (newFile) {
          const { path, error } = await uploadPrivateReceipt(ownerId, newFile);
          if (error) { dlgErr.textContent = error.message || L('uploadFailed'); return; }
          nextReceipt = path;
        }
        await run(db.from('expenses').update({
          title: tVal,
          category: eCategory.input.value,
          amount: aVal,
          expense_date: dVal,
          description: eNote.input.value.trim() || null,
          receipt_url: nextReceipt,
        }).eq('id', editingId));
        if (existingReceiptPath && (newFile || receiptRemoved) && existingReceiptPath !== nextReceipt) {
          await deleteOwnedFile('receipts', ownerId, existingReceiptPath);
        }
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
    dlg.append(dlgTitle, dlgErr, eTitle.wrap, eCategory.wrap, eAmount.wrap, eDate.wrap, eNote.wrap, eReceipt.wrap, eRemoveReceiptBtn, dlgActions);

    return [title.wrap, category.wrap, amount.wrap, date.wrap, note.wrap, receiptField.wrap, receiptPreview, button('add', async () => {
      statusMsg.textContent = '';
      const aVal = Number(amount.input.value);
      if (!title.input.value.trim() || !date.input.value || !(aVal > 0)) {
        statusMsg.textContent = L('checkExpense');
        return;
      }
      let receiptPath = null;
      const f = receiptField.input.files?.[0];
      if (f) {
        const { path, error } = await uploadPrivateReceipt(ownerId, f);
        if (error) { statusMsg.textContent = error.message || L('uploadFailed'); return; }
        receiptPath = path;
      }
      await run(db.from('expenses').insert({
        business_id: shop.id,
        title: title.input.value.trim(),
        category: category.input.value,
        amount: aVal,
        expense_date: date.input.value,
        description: note.input.value.trim() || null,
        receipt_url: receiptPath,
      }));
      await draw();
    }), statusMsg, dlg, (() => {
      if (!items.length) return el('p', L('empty'));
      const wrap = el('div', null, 'nl-sales-table-wrap');
      const table = el('table', null, 'nl-sales-table');
      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      for (const col of [L('date'), L('title'), L('category'), L('amount'), L('note'), L('details') !== 'shop.details' ? L('details') : 'ACTIONS']) {
        headRow.append(el('th', col));
      }
      thead.append(headRow);
      const tbody = document.createElement('tbody');
      for (const x of items) {
        const tr = document.createElement('tr');
        const tdDate = el('td', x.expense_date);
        const tdTitle = document.createElement('td');
        tdTitle.append(el('strong', x.title));
        const tdCat = el('td', L(x.category));
        const tdAmt = el('td', money(x.amount));
        tdAmt.style.fontWeight = '700';
        const tdNote = el('td', x.description || '-');
        const tdAct = document.createElement('td');
        const actRow = el('div', null, 'actions-row');
        actRow.style.marginTop = '0';
        if (x.receipt_url) {
          actRow.append(button('viewReceipt', async () => {
            const { signedUrl, error } = await getReceiptSignedUrl(x.receipt_url);
            if (error || !signedUrl) { alert(error?.message || L('uploadFailed')); return; }
            window.open(signedUrl, '_blank', 'noopener');
          }));
        }
        actRow.append(
          button('edit', async () => {
            editingId = x.id;
            existingReceiptPath = x.receipt_url || null;
            receiptRemoved = false;
            eTitle.input.value = x.title || '';
            eCategory.input.value = x.category || 'other';
            eAmount.input.value = x.amount;
            eDate.input.value = x.expense_date || today();
            eNote.input.value = x.description || '';
            eReceipt.input.value = '';
            eRemoveReceiptBtn.hidden = !existingReceiptPath;
            dlgErr.textContent = '';
            dirty = false;
            dlg.showModal();
          }),
          (() => {
            const delBtn = button('delete', async () => {
              if (confirm(L('confirm'))) {
                await run(db.from('expenses').delete().eq('id', x.id));
                if (x.receipt_url) await deleteOwnedFile('receipts', ownerId, x.receipt_url);
                await draw();
              }
            });
            delBtn.className = 'btn btn-danger btn-sm';
            return delBtn;
          })(),
        );
        tdAct.append(actRow);
        tr.append(tdDate, tdTitle, tdCat, tdAmt, tdNote, tdAct);
        tbody.append(tr);
      }
      table.append(thead, tbody);
      wrap.append(table);
      return wrap;
    })()];
  },

  async 'day-summary'() {
    const from = field('from', 'date'), to = field('to', 'date');
    from.input.value = to.input.value = today();
    const out = el('div', null, 'nl-subsquare-grid');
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
    const actions = el('div', null, 'actions-row');
    const showBtn = button('show', show);
    showBtn.className = 'btn btn-primary btn-sm';
    const printBtn = button('print', async () => window.print());
    actions.append(showBtn, printBtn);
    return [from.wrap, to.wrap, actions, out];
  },
};

async function draw() {
  const nav = el('nav', null, 'nl-owner-nav');
  nav.setAttribute('aria-label', 'Owner sections');
  nav.append(...['dashboard', ...PAGES].map((p) => {
    const a = el('a', L(p), `nl-owner-tab${p === page ? ' is-active' : ''}`);
    a.href = `${p}.html`;
    if (p === page) a.setAttribute('aria-current', 'page');
    return a;
  }));
  const content = shop ? await views[page]() : [el('p', L('noShop'))];
  const stack = el('div', null, 'cards-stack');
  let formBox = null;
  let itemGrid = null;
  const flushForm = () => { if (formBox) { stack.append(formBox); formBox = null; } };
  const flushGrid = () => { if (itemGrid) { stack.append(itemGrid); itemGrid = null; } };
  for (const node of content) {
    const isRowCard = node.classList?.contains('nl-subsquare-card');
    const isBlock = node.tagName === 'DIALOG' || node.classList?.contains('card') || node.classList?.contains('cards-stack') || node.classList?.contains('nl-subsquare-grid');
    if (isRowCard) {
      flushForm();
      if (!itemGrid) itemGrid = el('div', null, 'nl-subsquare-grid');
      itemGrid.append(node);
    } else if (isBlock) {
      flushForm();
      flushGrid();
      stack.append(node);
    } else {
      flushGrid();
      if (!formBox) formBox = el('div', null, 'card');
      formBox.append(node);
    }
  }
  flushForm();
  flushGrid();
  root.replaceChildren(nav, el('h1', L(page)), stack);
}

await initNavbar('dashboard');
const auth = await requireAuth(['owner']);
if (auth?.profile) {
  ownerId = auth.user.id;
  shop = (await getOwnerBusiness(auth.user.id)).data;
  document.addEventListener('languagechange', draw);
  await draw();
}

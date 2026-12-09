import { apiUrl } from '../config/api.js';

async function callGemini(prompt) {
  const endpoint = apiUrl('/api/ai');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI backend ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = await res.json();
  const text = data?.text || '';
  if (!text) {
    throw new Error('Empty response from AI backend');
  }
  return text.trim();
}

function parseJsonBlock(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : text.trim();
  return JSON.parse(raw);
}

function localRecommendShops(query, shops) {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0C80-\u0CFF]+/)
    .filter((w) => w.length > 1);

  const scored = shops.map((s) => {
    const products = (s.products || []).filter((p) => p.is_active).map((p) => p.name);
    const haystack = [
      s.name,
      s.categories?.name,
      s.locality,
      s.description,
      ...products,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    let score = 0;
    const matchedProducts = [];
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 2;
      if ((s.name || '').toLowerCase().includes(tok)) score += 2;
      if ((s.categories?.name || '').toLowerCase().includes(tok)) score += 2;
      for (const p of products) {
        if (p.toLowerCase().includes(tok) && !matchedProducts.includes(p)) {
          matchedProducts.push(p);
        }
      }
    }

    const reasonParts = [];
    if (s.categories?.name) reasonParts.push(s.categories.name);
    if (s.locality) reasonParts.push(s.locality);
    if (matchedProducts.length) reasonParts.push(`Items: ${matchedProducts.slice(0, 3).join(', ')}`);
    else if (products.length) reasonParts.push(`Offers ${products.slice(0, 2).join(', ')}`);

    return {
      id: s.id,
      score,
      reason: reasonParts.join(' • ') || s.description || 'Local verified shop',
    };
  });

  return scored
    .filter((item) => (tokens.length ? item.score > 0 : true))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ id, reason }) => ({ id, reason }));
}

export async function recommendShops({ query, shops, lang = 'en' }) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery || !Array.isArray(shops) || !shops.length) {
    return { recommendations: [], source: 'local' };
  }

  const catalog = shops.slice(0, 30).map((s) => ({
    id: s.id,
    name: s.name,
    category: s.categories?.name || '',
    locality: s.locality || '',
    description: (s.description || '').slice(0, 120),
    products: (s.products || [])
      .filter((p) => p.is_active)
      .slice(0, 8)
      .map((p) => `${p.name} (₹${p.price})`),
  }));

  const languageName = lang === 'kn' ? 'Kannada' : 'English';
  const prompt = [
    'You are a helpful local neighbourhood shopping assistant.',
    `Respond in ${languageName}.`,
    `User request: "${cleanQuery}"`,
    `Available approved shops JSON: ${JSON.stringify(catalog)}`,
    'Pick up to 3 best matching shops. Return ONLY valid JSON in this exact format:',
    '{"recommendations":[{"id":"<shop_id>","reason":"<short 1-sentence reason>"}]}',
  ].join('\n');

  try {
    const raw = await callGemini(prompt);
    const parsed = parseJsonBlock(raw);
    const validIds = new Set(shops.map((s) => s.id));
    const recs = (parsed?.recommendations || [])
      .filter((r) => r && validIds.has(r.id))
      .slice(0, 3);
    if (recs.length) {
      return { recommendations: recs, source: 'gemini' };
    }
  } catch (err) {
    return {
      recommendations: localRecommendShops(cleanQuery, shops),
      source: 'local',
      error: err.message,
    };
  }

  return {
    recommendations: localRecommendShops(cleanQuery, shops),
    source: 'local',
  };
}

function localOwnerInsights({ kpis, topProducts, expensesByCategory, lang }) {
  const insights = [];
  const sales = Number(kpis.totalSales || 0);
  const received = Number(kpis.moneyReceived || 0);
  const expenses = Number(kpis.expenses || 0);
  const uncollected = Math.max(0, sales - received);

  if (lang === 'kn') {
    if (topProducts.length) {
      insights.push(`ಅತಿ ಹೆಚ್ಚು ಮಾರಾಟವಾದ ಉತ್ಪನ್ನ "${topProducts[0].name}" ಆಗಿದೆ — ಇದಕ್ಕೆ ವಿಶೇಷ ಆಫರ್ ನೀಡಿ ಹೆಚ್ಚಿನ ಗ್ರಾಹಕರನ್ನು ಆಕರ್ಷಿಸಿ.`);
    }
    if (uncollected > 0) {
      insights.push(`₹${uncollected.toFixed(2)} ಬಾಕಿ ಉಧಾರ್ ಇದೆ — ಉಧಾರ್ ಪುಟದಿಂದ WhatsApp ನೆನಪಿಸುವಿಕೆ ಕಳುಹಿಸಿ.`);
    }
    if (expensesByCategory.length) {
      const topExp = expensesByCategory[0];
      insights.push(`ನಿಮ್ಮ ಹೆಚ್ಚಿನ ವೆಚ್ಚ "${topExp.category}" ವಿಭಾಗದಲ್ಲಿದೆ (₹${Number(topExp.total).toFixed(2)}).`);
    }
    if (!insights.length) {
      insights.push(`ಒಟ್ಟು ಮಾರಾಟ ₹${sales.toFixed(2)} ಮತ್ತು ವೆಚ್ಚ ₹${expenses.toFixed(2)} ದಾಖಲಾಗಿದೆ.`);
    }
    return insights;
  }

  if (topProducts.length) {
    insights.push(`"${topProducts[0].name}" is your top seller — feature it in an active offer to drive repeat visits.`);
  }
  if (uncollected > 0) {
    insights.push(`₹${uncollected.toFixed(2)} is pending in udhaar/credit — send gentle WhatsApp reminders from the Udhaar ledger.`);
  }
  if (expensesByCategory.length) {
    const topExp = expensesByCategory[0];
    insights.push(`Your highest expense category is "${topExp.category}" (₹${Number(topExp.total).toFixed(2)}). Review supplier rates to improve margin.`);
  }
  if (!insights.length) {
    insights.push(`Recorded ₹${sales.toFixed(2)} in sales and ₹${expenses.toFixed(2)} in expenses for this period.`);
  }
  return insights;
}

export async function generateOwnerInsights({ shop, kpis, topProducts = [], expensesByCategory = [], lang = 'en' }) {
  const languageName = lang === 'kn' ? 'Kannada' : 'English';
  const summary = {
    shopName: shop?.name,
    category: shop?.categories?.name || '',
    locality: shop?.locality || '',
    kpis,
    topProducts: topProducts.slice(0, 5),
    expensesByCategory: expensesByCategory.slice(0, 5),
  };

  const prompt = [
    'You are a practical small-business advisor for a local neighbourhood shop in India.',
    `Respond in ${languageName}.`,
    `Shop analytics JSON: ${JSON.stringify(summary)}`,
    'Give 3 short, actionable recommendations (promotion, pricing/udhaar collection, or cost control).',
    'Return ONLY valid JSON: {"insights":["...","...","..."]}',
  ].join('\n');

  try {
    const raw = await callGemini(prompt);
    const parsed = parseJsonBlock(raw);
    const list = Array.isArray(parsed?.insights) ? parsed.insights.filter(Boolean).slice(0, 3) : [];
    if (list.length) {
      return { insights: list, source: 'gemini' };
    }
  } catch (err) {
    return {
      insights: localOwnerInsights({ kpis, topProducts, expensesByCategory, lang }),
      source: 'local',
      error: err.message,
    };
  }

  return {
    insights: localOwnerInsights({ kpis, topProducts, expensesByCategory, lang }),
    source: 'local',
  };
}

const SITE_GUIDE_CONTEXT = `
NammaLocal is a Local Business Promotion & Market Analytics Portal (supports English and Kannada via the navbar language toggle, plus Light/Dark theme).
Roles and pages:
1. Visitor / Customer:
   - Home (index.html), Explore Shops (explore.html): browse/search approved local shops by name, category, product, or locality.
   - Shop Profile (business.html?id=...): view shop details, live Open/Closed status (Asia/Kolkata time), hours, map directions, product catalogue with prices & availability, active offers, customer reviews, WhatsApp contact, and Enquiry List (select item quantities and send a pre-filled WhatsApp message; no online payment/checkout).
   - Customer Login/Register (login.html, register.html) & Customer Dashboard (customer/profile.html): logged-in customers can post/edit 1-5 star reviews (one per shop).
   - About (about.html) & Contact (contact.html).
2. Shop Owner (owner/dashboard.html):
   - Business Profile (owner/business-profile.html): register shop (starts as "pending" for admin approval), edit details, upload shop photo, set daily hours; if rejected, view reason and resubmit.
   - Products (owner/products.html): add/edit/deactivate products & services with price, availability, and image.
   - Offers (owner/offers.html): create time-bound offers (expired offers hide automatically).
   - New Bill / Billing (owner/billing.html): pick products, quantities, discount, mark as "paid" or "udhaar", save bill, print/view receipt (owner/bill.html), or send summary on WhatsApp.
   - Sales History (owner/sales.html): search, filter by date, reprint, or cancel bills (cancelling excludes the bill & its udhaar entry).
   - Udhaar Ledger (owner/udhaar.html): manage credit customers, record credit/payments, view pending balance, send WhatsApp reminders.
   - Expenses (owner/expenses.html): record rent, electricity, stock, transport, maintenance, or other expenses with optional receipt upload.
   - Day-End Summary (owner/day-summary.html) & Analytics (owner/analytics.html): view total sales, money received, estimated profit (sales - expenses), charts, top products, and recent bills.
   - Shop QR (owner/qr.html): downloadable/printable QR code for approved shops.
   - Settings (owner/settings.html): edit profile, reset password, configure Gemini API key.
3. Admin (admin/dashboard.html):
   - Review pending business applications (approve/reject with reason), manage businesses, users, categories, and hide abusive reviews.
`;

function localAssistantFallback(question, lang) {
  const q = question.toLowerCase();
  if (lang === 'kn') {
    if (q.includes('register') || q.includes('shop') || q.includes('ನೋಂದಣಿ') || q.includes('ಅಂಗಡಿ')) {
      return 'ಅಂಗಡಿ ನೋಂದಾಯಿಸಲು "Register" ಪುಟದಲ್ಲಿ Shop Owner ಆಯ್ಕೆಮಾಡಿ, ನಂತರ Owner Dashboard -> Business Profile ನಲ್ಲಿ ಅಂಗಡಿ ವಿವರಗಳನ್ನು ಸಲ್ಲಿಸಿ. Admin ಅನುಮೋದನೆಯ ನಂತರ ನಿಮ್ಮ ಅಂಗಡಿ Explore ಪುಟದಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.';
    }
    if (q.includes('bill') || q.includes('udhaar') || q.includes('ಬಿಲ್') || q.includes('ಉಧಾರ್')) {
      return 'Owner Dashboard ನಲ್ಲಿ "New bill" (billing.html) ಮೂಲಕ ಉತ್ಪನ್ನಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ Paid ಅಥವಾ Udhaar ಬಿಲ್ ರಚಿಸಬಹುದು. Udhaar ಬಾಕಿ ಮತ್ತು ಪಾವತಿಗಳನ್ನು Udhaar ಪುಟದಲ್ಲಿ ನಿರ್ವಹಿಸಬಹುದು.';
    }
    return 'ನಮ್ಮಲೋಕಲ್‌ನಲ್ಲಿ ಗ್ರಾಹಕರು Explore ಪುಟದ ಮೂಲಕ ಅಂಗಡಿಗಳನ್ನು ಹುಡುಕಬಹುದು ಮತ್ತು WhatsApp ವಿಚಾರಣೆ ಕಳುಹಿಸಬಹುದು. ಮಾಲೀಕರು Products, Billing, Udhaar, Expenses, Analytics ಮತ್ತು QR ಕೋಡ್ ನಿರ್ವಹಿಸಬಹುದು.';
  }

  if (q.includes('register') || q.includes('approval') || q.includes('shop')) {
    return 'To list a shop, register as a Shop Owner (register.html), then submit your shop details in Owner Dashboard → Business Profile. An admin reviews and approves it before it appears in Explore Shops.';
  }
  if (q.includes('bill') || q.includes('udhaar') || q.includes('credit')) {
    return 'Go to Owner Dashboard → New Bill (owner/billing.html) to select items, apply discounts, and save as Paid or Udhaar. Track pending customer balances and record payments in Owner Dashboard → Udhaar.';
  }
  if (q.includes('whatsapp') || q.includes('enquiry') || q.includes('review')) {
    return 'On any shop profile (business.html), visitors can pick item quantities in the Enquiry List and click Send on WhatsApp. Logged-in customers can also post a 1–5 star review.';
  }
  if (q.includes('qr') || q.includes('analytics') || q.includes('expense')) {
    return 'Approved shops can download/print their Shop QR from owner/qr.html, record daily costs in owner/expenses.html, and view sales vs. expense charts and profit estimates in owner/analytics.html.';
  }
  return 'NammaLocal lets customers discover local shops, send WhatsApp enquiries, and write reviews, while shop owners manage their catalogue, billing, udhaar ledger, expenses, analytics, and shop QR. Ask me about any specific feature!';
}

export async function askWebsiteAssistant({ question, history = [], page = '', role = '', lang = 'en' }) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) return { answer: '', source: 'local' };

  const languageName = lang === 'kn' ? 'Kannada' : 'English';
  const recentHistory = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const prompt = [
    'You are the built-in AI Help Assistant for the NammaLocal website.',
    `Reply concisely and clearly in ${languageName} (2-4 short sentences max, plain text, no markdown tables).`,
    'Only explain features that exist in NammaLocal based on the guide below.',
    SITE_GUIDE_CONTEXT,
    page ? `Current page: ${page}` : '',
    role ? `Current user role: ${role}` : '',
    recentHistory ? `Recent conversation:\n${recentHistory}` : '',
    `User question: ${cleanQ}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const answer = await callGemini(prompt);
    return { answer, source: 'gemini' };
  } catch (err) {
    return {
      answer: localAssistantFallback(cleanQ, lang),
      source: 'local',
      error: err.message,
    };
  }
}

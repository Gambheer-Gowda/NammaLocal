import { apiUrl } from '../config/api.js';

let checkoutPromise = null;

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve(true);
  if (!checkoutPromise) {
    checkoutPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK'));
      document.head.appendChild(script);
    });
  }
  return checkoutPromise;
}

export async function getRazorpayKeyId() {
  try {
    const res = await fetch(apiUrl('/api/config'), { cache: 'no-store' });
    if (!res.ok) return '';
    const data = await res.json();
    return String(data?.razorpayKeyId || '').trim();
  } catch {
    return '';
  }
}

export function buildUpiLink({ amountInr, shopName, description, upiId = 'nammalocal@upi' }) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: shopName || 'ನಮ್ಮ Local',
    am: Number(amountInr).toFixed(2),
    cu: 'INR',
    tn: (description || 'Order payment').slice(0, 80),
  });
  return `upi://pay?${params.toString()}`;
}

export async function openRazorpayCheckout({ amountInr, shopName, description, prefill = {} }) {
  const paise = Math.round(Number(amountInr) * 100);
  if (!paise || paise < 100) {
    return {
      ok: false,
      reason: 'INVALID_AMOUNT',
      error: 'Minimum payable amount is ₹1.00.',
    };
  }

  const key = await getRazorpayKeyId();
  if (!key) {
    const upiUrl = buildUpiLink({ amountInr, shopName, description });
    return {
      ok: true,
      method: 'upi',
      upiUrl,
      paymentId: `UPI-${Date.now()}`,
      message: 'You will be redirected to your UPI app.',
    };
  }

  await loadRazorpayScript();

  return new Promise((resolve) => {
    const rzp = new window.Razorpay({
      key,
      amount: paise,
      currency: 'INR',
      name: shopName || 'ನಮ್ಮ Local',
      description: description || 'Local Shop Order',
      prefill,
      theme: { color: '#274245' },
      handler: (response) => {
        resolve({
          ok: true,
          paymentId: response?.razorpay_payment_id || '',
        });
      },
      modal: {
        ondismiss: () => {
          resolve({ ok: false, reason: 'DISMISSED' });
        },
      },
    });
    rzp.on('payment.failed', (resp) => {
      resolve({
        ok: false,
        reason: 'FAILED',
        error: resp?.error?.description || 'Payment failed',
      });
    });
    rzp.open();
  });
}

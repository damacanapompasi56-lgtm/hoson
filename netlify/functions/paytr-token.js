const crypto = require('crypto');

/* Ürün adı ve fiyat YALNIZ burada sabit. Tarayıcıdan gelen fiyata güvenilmez. */
const URUN = { ad: 'Mix & Mastering Kursu', tl: 150 };

const hazir = () => ['PAYTR_MERCHANT_ID', 'PAYTR_MERCHANT_KEY', 'PAYTR_MERCHANT_SALT'].every(k => process.env[k]);
const json = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod === 'GET') return json(200, { ready: hazir() });
  if (event.httpMethod !== 'POST') return json(405, { error: 'Desteklenmeyen yöntem' });
  if (!hazir()) return json(503, { error: 'Ödeme yakında' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Geçersiz istek' }); }
  const name = String(b.name || '').trim().slice(0, 60);
  const email = String(b.email || '').trim().slice(0, 100);
  const phone = String(b.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
  if (name.length < 3 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.replace(/\D/g, '').length < 10) {
    return json(400, { error: 'Ad, e-posta ve telefon bilgisini kontrol et' });
  }

  const id = process.env.PAYTR_MERCHANT_ID;
  const key = process.env.PAYTR_MERCHANT_KEY;
  const salt = process.env.PAYTR_MERCHANT_SALT;
  const h = event.headers || {};
  const ip = h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim();
  const oid = 'HOSON' + Date.now() + crypto.randomBytes(4).toString('hex');
  const amount = String(URUN.tl * 100);
  const basket = Buffer.from(JSON.stringify([[URUN.ad, URUN.tl.toFixed(2), 1]])).toString('base64');
  const noInst = '0', maxInst = '0', cur = 'TL';
  const test = process.env.PAYTR_TEST_MODE === '0' ? '0' : '1';

  const hashStr = id + ip + oid + email + amount + basket + noInst + maxInst + cur + test;
  const token = crypto.createHmac('sha256', key).update(hashStr + salt).digest('base64');
  const base = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');

  const form = new URLSearchParams({
    merchant_id: id, user_ip: ip, merchant_oid: oid, email, payment_amount: amount,
    paytr_token: token, user_basket: basket, debug_on: process.env.PAYTR_DEBUG === '1' ? '1' : '0',
    no_installment: noInst, max_installment: maxInst, user_name: name, user_address: 'Dijital ürün',
    user_phone: phone, merchant_ok_url: base + '/odeme-sonuc.html?s=ok',
    merchant_fail_url: base + '/odeme-sonuc.html?s=hata', timeout_limit: '30', currency: cur,
    test_mode: test, lang: 'tr'
  });

  try {
    const r = await fetch('https://www.paytr.com/odeme/api/get-token', { method: 'POST', body: form });
    const j = await r.json();
    if (j.status !== 'success') {
      console.error('PayTR token hatası:', j.reason);
      return json(502, { error: 'Ödeme başlatılamadı' });
    }
    return json(200, { token: j.token });
  } catch (e) {
    console.error('PayTR bağlantı hatası:', e.message);
    return json(502, { error: 'Ödeme başlatılamadı' });
  }
};

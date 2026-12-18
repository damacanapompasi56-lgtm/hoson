const crypto = require('crypto');

/* PayTR bildirim (callback) URL'i: https://SITENIZ/.netlify/functions/paytr-callback
   PayTR Mağaza Paneli > Ayarlar > Bildirim URL'ine yazılır. Başarılıysa "OK" dönmek zorundadır. */
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
  const key = process.env.PAYTR_MERCHANT_KEY;
  const salt = process.env.PAYTR_MERCHANT_SALT;
  if (!key || !salt) return { statusCode: 503, body: 'not configured' };

  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : (event.body || '');
  const p = Object.fromEntries(new URLSearchParams(raw));

  const hash = crypto.createHmac('sha256', key).update(String(p.merchant_oid) + salt + String(p.status) + String(p.total_amount)).digest('base64');
  const a = Buffer.from(hash), b = Buffer.from(String(p.hash || ''));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { statusCode: 400, body: 'PAYTR notification failed: bad hash' };
  }

  /* Sonuç Netlify > Functions > paytr-callback loglarında görünür. Kurs erişimi bu kayda göre verilir. */
  if (p.status === 'success') console.log('ODEME BASARILI', p.merchant_oid, p.total_amount, 'kurus');
  else console.log('ODEME BASARISIZ', p.merchant_oid, p.failed_reason_code, p.failed_reason_msg);

  return { statusCode: 200, body: 'OK' };
};

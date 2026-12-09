'use strict';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_PUBLIC_BASE_URL = 'https://versans.com';

function emailConfig() {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = String(process.env.EMAIL_FROM || '').trim();
  const replyTo = String(process.env.EMAIL_REPLY_TO || '').trim();
  const publicBaseUrl = String(process.env.PUBLIC_BASE_URL || DEFAULT_PUBLIC_BASE_URL).trim().replace(/\/+$/, '');
  return { apiKey, from, replyTo, publicBaseUrl };
}

function isEmailConfigured() {
  const cfg = emailConfig();
  return !!(cfg.apiKey && cfg.from);
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function absoluteUrl(pathOrUrl) {
  const cfg = emailConfig();
  const value = String(pathOrUrl || '').trim();
  if (!value) return cfg.publicBaseUrl + '/';
  if (/^https?:\/\//i.test(value)) return value;
  return cfg.publicBaseUrl + '/' + value.replace(/^\/+/, '');
}

async function sendEmail({ to, subject, html, text, idempotencyKey, headers = {}, attachments = [] }) {
  const cfg = emailConfig();
  if (!cfg.apiKey || !cfg.from) {
    const err = new Error('email_not_configured');
    err.code = 'email_not_configured';
    throw err;
  }

  const payload = {
    from: cfg.from,
    to: Array.isArray(to) ? to : [to],
    subject: String(subject || ''),
    html: String(html || ''),
    text: String(text || '')
  };
  if (attachments.length) payload.attachments = attachments;
  if (cfg.replyTo) payload.reply_to = cfg.replyTo;
  if (headers && Object.keys(headers).length) payload.headers = headers;

  const requestHeaders = {
    Authorization: `Bearer ${cfg.apiKey}`,
    'Content-Type': 'application/json'
  };
  if (idempotencyKey) requestHeaders['Idempotency-Key'] = String(idempotencyKey).slice(0, 256);

  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data && data.message ? data.message : `resend_${response.status}`);
    err.code = data && data.name ? data.name : `resend_${response.status}`;
    err.status = response.status;
    err.details = data;
    throw err;
  }
  return data;
}

function emailFrame(content, footer = '') {
  const logo = absoluteUrl('/images/VerSansLogoBlackJewlery.png');
  return `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f2ef;font-family:Arial,Helvetica,sans-serif;color:#142333;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f2ef;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background:#ffffff;border:1px solid #e6e0d9;border-radius:18px;overflow:hidden;box-shadow:0 12px 36px rgba(20,35,51,.08);">
        <tr><td style="padding:30px 34px 18px;text-align:center;border-bottom:1px solid #eee8e2;">
          <img src="${logo}" alt="VerSans" width="170" style="display:block;margin:0 auto;max-width:170px;height:auto;">
        </td></tr>
        <tr><td style="padding:34px;">${content}</td></tr>
        <tr><td style="padding:0 34px 30px;text-align:center;color:#7b858d;font-size:12px;line-height:1.7;">${footer}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function button(label, href) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:26px auto 6px;"><tr><td style="background:#142333;border-radius:10px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 28px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;">${escapeHtml(label)}</a></td></tr></table>`;
}

function welcomeEmail({ name, couponCode = '', couponExpiresAt = null, couponPercent = 3 }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || 'ברוכים הבאים';
  const shopUrl = absoluteUrl('/');
  const safeCouponCode = String(couponCode || '').trim().toUpperCase();
  const percent = Math.max(1, Math.min(100, Number(couponPercent) || 3));
  let expiryLabel = '';
  if (couponExpiresAt) {
    try {
      expiryLabel = new Intl.DateTimeFormat('he-IL', {
        timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric'
      }).format(new Date(Number(couponExpiresAt)));
    } catch (_) {}
  }
  const couponBox = safeCouponCode ? `
      <div style="margin:28px auto 8px;max-width:470px;border:1px solid #d7c7ac;background:#fbf8f2;border-radius:16px;padding:22px 18px;text-align:center;">
        <div style="font-size:12px;letter-spacing:1.8px;color:#9a7440;font-weight:700;margin-bottom:8px;">מתנת הצטרפות</div>
        <div style="font-size:28px;line-height:1.15;font-weight:800;color:#142333;">${percent}% הנחה</div>
        <p style="margin:8px 0 14px;font-size:13px;line-height:1.7;color:#68737c;">קופון אישי להזמנה אחת${expiryLabel ? `, בתוקף עד ${escapeHtml(expiryLabel)}` : ', בתוקף ל-14 ימים'}.</p>
        <div style="display:inline-block;direction:ltr;border:1px dashed #9a7440;border-radius:10px;background:#ffffff;padding:11px 18px;font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:800;letter-spacing:1.4px;color:#142333;">${escapeHtml(safeCouponCode)}</div>
        <p style="margin:12px 0 0;font-size:12px;color:#7b858d;">הקוד אישי לחשבון שלכם וניתן למימוש פעם אחת.</p>
      </div>` : '';
  const content = `
    <div style="text-align:center;">
      <div style="font-size:12px;letter-spacing:2.4px;color:#9a7440;font-weight:700;margin-bottom:12px;">WELCOME TO VERSANS</div>
      <h1 style="margin:0 0 14px;font-size:34px;line-height:1.15;color:#142333;font-weight:700;">ברוכים הבאים, ${escapeHtml(firstName)}</h1>
      <p style="margin:0 auto;max-width:470px;font-size:16px;line-height:1.8;color:#56616a;">החשבון שלכם נוצר בהצלחה. מעכשיו תוכלו להתחבר ל-VerSans, לנהל את פרטי החשבון ולהמשיך לחנות בצורה מהירה ופשוטה.</p>
      ${couponBox}
      ${button('לחנות', shopUrl)}
      <div style="margin-top:28px;padding-top:22px;border-top:1px solid #eee8e2;font-size:13px;line-height:1.8;color:#7b858d;">זהו אימייל שירותי שנשלח בעקבות יצירת החשבון שלכם.</div>
    </div>`;
  const couponText = safeCouponCode
    ? `\nקופון הצטרפות: ${safeCouponCode} - ${percent}% הנחה להזמנה אחת, בתוקף ${expiryLabel ? `עד ${expiryLabel}` : 'ל-14 ימים'}.`
    : '';
  return {
    subject: 'ברוכים הבאים ל-VerSans',
    html: emailFrame(content, 'VerSans • versans.com'),
    text: `ברוכים הבאים ל-VerSans, ${firstName}. החשבון שלכם נוצר בהצלחה.${couponText}\nלחנות: ${shopUrl}`
  };
}


function termsUpdateEmail({ name, termsUrl, effectiveDate = '' }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || '';
  const url = String(termsUrl || absoluteUrl('/policies'));
  const content = `
    <div style="text-align:center;">
      <div style="font-size:12px;letter-spacing:2.4px;color:#9a7440;font-weight:700;margin-bottom:12px;">עדכון תנאים</div>
      <h1 style="margin:0 0 14px;font-size:30px;line-height:1.2;color:#142333;font-weight:700;">עודכנו תנאי VerSans${firstName ? `, ${escapeHtml(firstName)}` : ''}</h1>
      <p style="margin:0 auto;max-width:490px;font-size:16px;line-height:1.8;color:#56616a;">בוצע עדכון מהותי בתנאי האתר או במדיניות. אפשר לעיין בנוסח המעודכן בקישור שלמטה. השינוי אינו מוחל רטרואקטיבית באופן שפוגע בזכויות שנוצרו לפני העדכון.</p>
      ${button('לעיון בתנאים המעודכנים', url)}
      ${effectiveDate ? `<p style="margin:18px 0 0;font-size:13px;color:#7b858d;">גרסה בתוקף: ${escapeHtml(effectiveDate)}</p>` : ''}
      <p style="margin:20px auto 0;max-width:490px;font-size:13px;line-height:1.8;color:#7b858d;">זהו אימייל שירותי על שינוי בתנאים, ואינו תלוי בהסכמה לקבלת פרסום.</p>
    </div>`;
  return {
    subject: 'עדכון בתנאי VerSans',
    html: emailFrame(content, 'VerSans • versans.com'),
    text: `עודכנו תנאי VerSans${firstName ? `, ${firstName}` : ''}. אפשר לעיין בנוסח המעודכן: ${url}${effectiveDate ? `\nגרסה בתוקף: ${effectiveDate}` : ''}\nהשינוי אינו מוחל רטרואקטיבית באופן שפוגע בזכויות קיימות.`
  };
}

function passwordResetEmail({ name, resetUrl, expiresMinutes = 30 }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || '';
  const minutes = Math.max(1, Number(expiresMinutes) || 30);
  const content = `
    <div style="text-align:center;">
      <div style="font-size:12px;letter-spacing:2.4px;color:#9a7440;font-weight:700;margin-bottom:12px;">איפוס סיסמה</div>
      <h1 style="margin:0 0 14px;font-size:32px;line-height:1.2;color:#142333;font-weight:700;">איפוס סיסמה${firstName ? `, ${escapeHtml(firstName)}` : ''}</h1>
      <p style="margin:0 auto;max-width:480px;font-size:16px;line-height:1.8;color:#56616a;">קיבלנו בקשה לשינוי הסיסמה בחשבון VerSans שלכם. לחצו על הכפתור כדי לבחור סיסמה חדשה.</p>
      ${button('שינוי סיסמה', resetUrl)}
      <p style="margin:24px auto 0;max-width:480px;font-size:13px;line-height:1.8;color:#7b858d;">הקישור תקף למשך ${minutes} דקות וניתן לשימוש פעם אחת בלבד. אם לא ביקשתם לשנות סיסמה, אפשר להתעלם מהאימייל.</p>
    </div>`;
  return {
    subject: 'איפוס סיסמה לחשבון VerSans',
    html: emailFrame(content, 'VerSans • versans.com'),
    text: `קיבלנו בקשה לשינוי הסיסמה בחשבון VerSans שלכם.\n\nלבחירת סיסמה חדשה: ${resetUrl}\n\nהקישור תקף למשך ${minutes} דקות וניתן לשימוש פעם אחת בלבד. אם לא ביקשתם לשנות סיסמה, אפשר להתעלם מהאימייל.`
  };
}


function moneyLabel(amount, currency = 'ILS') {
  const value = Number(amount) || 0;
  const code = String(currency || 'ILS').toUpperCase();
  return `${value.toFixed(2)} ${code === 'ILS' ? '₪' : code}`;
}

// Keep order mail self-contained: email clients often strip the document's
// direction/font settings and do not implement flexbox or grid consistently.
const ORDER_FONT = 'Arial,Helvetica,sans-serif';
function orderTable(content, extra = '') {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="ltr" style="width:100%;border-collapse:collapse;${extra}">${content}</table>`;
}
function orderCell(content, extra = '', align = 'right', dir = 'rtl', attributes = '') {
  return `<td ${attributes} dir="${dir}" align="${align}" valign="top" style="direction:${dir};text-align:${align};vertical-align:top;font-family:${ORDER_FONT};font-size:15px;line-height:1.65;color:#202020;${extra}">${content}</td>`;
}
function ltr(value) {
  return `<span dir="ltr" style="direction:ltr;unicode-bidi:embed;display:inline-block;">${escapeHtml(value)}</span>`;
}
function readable(value) {
  const clean = String(value == null ? '' : value).replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
  return clean.split(/([A-Za-z0-9][A-Za-z0-9 ._+/%\-]*[A-Za-z0-9%]|[A-Za-z0-9])/g).map((part, i) => i % 2 ? ltr(part) : escapeHtml(part)).join('');
}
function orderButton(label, href, primary = true) {
  const bg = primary ? '#171717' : '#ffffff';
  const fg = primary ? '#ffffff' : '#171717';
  return orderTable(`<tr>${orderCell(`<a href="${escapeHtml(href)}" dir="rtl" style="display:block;padding:13px 12px;font-family:${ORDER_FONT};font-size:16px;line-height:1.5;font-weight:bold;color:${fg};text-decoration:none;text-align:center;direction:rtl;">${escapeHtml(label)}</a>`, `background:${bg};border:1px solid #171717;padding:0;`, 'center')}</tr>`, 'margin:0;');
}
function orderConfirmationEmail({ orderRef, customer = {}, items = [], orderTotal = 0, currency = 'ILS', receiptUrl = '', pricing = null, couponCode = '', couponDiscount = 0 }) {
  const fullName = String(customer.fullName || [customer.firstName, customer.lastName].filter(Boolean).join(' ')).trim();
  const firstName = String(customer.firstName || fullName).trim().split(/\s+/)[0] || '';
  const addressParts = [
    [customer.street, customer.houseNumber].filter(Boolean).join(' '),
    [customer.apartment ? `דירה ${customer.apartment}` : '', customer.entrance ? `כניסה ${customer.entrance}` : '', customer.floor ? `קומה ${customer.floor}` : ''].filter(Boolean).join(', '),
    [customer.city, customer.zip ? `מיקוד ${customer.zip}` : '', customer.country].filter(Boolean).join(', ')
  ].filter(Boolean);
  const notes = String(customer.notes || '').trim();
  const shippingMethodLabel = customer.shippingMethod === 'home' ? 'משלוח עד הבית' : customer.shippingMethod === 'pickup' ? 'משלוח לנקודת איסוף' : 'פרטי משלוח';
  const money = amount => ltr(moneyLabel(amount, currency));
  const lines = (Array.isArray(items) ? items : []).map(item => {
    const details = [
      ...String(item.selectionsText || '').split(/\s*\|\s*/).filter(Boolean),
      item.customName ? `התאמה אישית: ${item.customName}` : '',
      item.greeting && item.greeting.textSummary ? `ברכה אישית: ${item.greeting.textSummary}` : ''
    ].filter(Boolean);
    const qty = Math.max(1, Number(item.quantity) || 1);
    return {name: String(item.productName || item.productId || 'מוצר'), details, qty, total: Number(item.lineTotal) || 0};
  });
  const itemRows = lines.map(item => `<tr>${orderCell(money(item.total), 'padding:15px 0 15px 8px;border-bottom:1px solid #e5e5e5;font-weight:bold;white-space:nowrap;', 'left', 'ltr', 'width="31%"')}${orderCell(`<strong style="font-size:16px;line-height:1.55;">${readable(item.name)}</strong><br><span style="font-size:14px;color:#555555;">כמות: ${ltr(item.qty)}</span>${item.details.map(detail => `<br><span style="font-size:14px;color:#555555;line-height:1.65;">${readable(detail)}</span>`).join('')}`, 'padding:15px 0 15px 8px;border-bottom:1px solid #e5e5e5;word-break:break-word;', 'right', 'rtl', 'width="69%"')}</tr>`).join('');
  const summary = [];
  if (pricing) {
    summary.push(['מחיר הפריטים לפני הנחות', pricing.subtotal, false]);
    for (const row of pricing.discountRows || []) summary.push([row.label, row.amount, true]);
    if (pricing.couponDiscount > 0) summary.push([`קופון${pricing.couponCode ? ' ' + pricing.couponCode : ''}${pricing.couponPercent > 0 ? ` (${pricing.couponPercent}%)` : ''}`, pricing.couponDiscount, true]);
    summary.push(['משלוח', pricing.shipping, false]);
    if (pricing.discount + pricing.couponDiscount > 0) summary.push(['סה״כ חיסכון', pricing.discount + pricing.couponDiscount, false]);
  } else if (Number(couponDiscount) > 0) {
    // Historical orders without a full stored quote: show only known facts.
    summary.push([`הנחת קופון${couponCode ? ' ' + couponCode : ''}`, Number(couponDiscount), true]);
  }
  const summaryRows = summary.map(([label, amount, negative]) => `<tr>${orderCell(ltr(`${negative ? '−' : ''}${moneyLabel(amount, currency)}`), `padding:5px 0;white-space:nowrap;${negative ? 'color:#22613f;' : ''}`, 'left', 'ltr', 'width="36%"')}${orderCell(readable(label), 'padding:5px 0 5px 8px;', 'right', 'rtl', 'width="64%"')}</tr>`).join('');
  const totalRow = `<tr>${orderCell(money(orderTotal), 'padding:14px 12px;font-size:21px;font-weight:bold;color:#ffffff;background:#171717;white-space:nowrap;', 'left', 'ltr', 'width="44%"')}${orderCell('סה״כ שולם', 'padding:14px 12px;font-size:17px;font-weight:bold;color:#ffffff;background:#171717;')}</tr>`;
  const section = (title, body) => orderTable(`<tr>${orderCell(`<strong style="font-size:18px;">${title}</strong>`, 'padding:22px 0 8px;')}</tr><tr>${orderCell(body, 'padding:0;')}</tr>`);
  const receipt = receiptUrl ? section('הקבלה שלכם', orderButton('צפייה / הורדת קבלה', receiptUrl) + orderTable(`<tr>${orderCell('ייתכן שיידרשו מספר שניות להפקת הקבלה. הקישור אישי ותקף לשנה מיום הרכישה.', 'padding:9px 0 0;font-size:13px;color:#555555;', 'center')}</tr>`)) : '';
  const content = orderTable(`<tr>${orderCell(`<strong style="font-size:28px;line-height:1.25;">אישור הזמנה</strong><br><span style="font-size:17px;line-height:1.8;">${firstName ? `תודה, ${readable(firstName)}!` : 'תודה שבחרתם בנו!'}</span><br><span style="font-size:15px;color:#555555;">ההזמנה התקבלה בהצלחה ונעבור לטיפול בה.</span>`, 'padding:4px 0 24px;', 'center')}</tr><tr>${orderCell(`<span style="font-size:14px;color:#555555;">מספר ההזמנה</span><br><strong style="font-size:24px;">${ltr(orderRef || '')}</strong>`, 'background:#f5f3ef;border:1px solid #e2ded6;padding:15px 10px;', 'center')}</tr>`)
    + section('פרטי ההזמנה', orderTable(`<tr>${orderCell('סכום', 'padding:8px 0;border-bottom:1px solid #b9b9b9;font-size:14px;font-weight:bold;', 'left', 'rtl', 'width="31%"')}${orderCell('מוצר וכמות', 'padding:8px 0;border-bottom:1px solid #b9b9b9;font-size:14px;font-weight:bold;')}</tr>${itemRows}`) + orderTable(summaryRows, 'margin-top:12px;') + orderTable(totalRow, 'margin-top:12px;'))
    + receipt
    + section('פרטי משלוח', orderTable(`<tr>${orderCell(`<strong>${escapeHtml(shippingMethodLabel)}</strong>${fullName ? '<br>' + readable(fullName) : ''}${customer.phone ? '<br>' + ltr(customer.phone) : ''}${addressParts.map(x => '<br>' + readable(x)).join('')}${notes ? '<br><strong>הערה:</strong> ' + readable(notes) : ''}`, 'background:#f5f3ef;border:1px solid #e2ded6;padding:15px;')}</tr>`))
    + section('מעקב אחר ההזמנה', orderButton('למעקב משלוחים', absoluteUrl('/track'), false));
  // Center the email card explicitly: Gmail may right-align a nested table in
  // an RTL cell even when the cell has align="center". Keep layout LTR and
  // retain RTL on the actual content cells.
  const cardRows = `<tr>${orderCell(`<img src="${escapeHtml(absoluteUrl('/images/versans-order-email-logo.png'))}" alt="VerSans" width="190" height="55" style="display:block;margin:0 auto;width:190px;max-width:100%;height:auto;background-color:#ffffff;border:0;font-family:Arial,Helvetica,sans-serif;font-size:28px;color:#171717;" />`, 'padding:25px 16px 20px;border-top:4px solid #a68b55;border-bottom:1px solid #e5e5e5;background:#ffffff;', 'center')}</tr><tr>${orderCell(content, 'padding:24px 20px;background:#ffffff;')}</tr><tr>${orderCell(`<a href="${escapeHtml(absoluteUrl('/'))}" dir="ltr" style="font-family:${ORDER_FONT};font-size:14px;color:#333333;text-decoration:underline;">versans.com</a><br>תודה שבחרתם ב-VerSans`, 'padding:18px 12px;background:#ffffff;border-top:1px solid #e5e5e5;font-size:13px;color:#555555;', 'center')}</tr>`;
  const card = `<table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0" border="0" dir="ltr" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border:1px solid #e5e5e5;">${cardRows}</table>`;
  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body dir="rtl" style="margin:0;padding:0;background:#f2f1ef;font-family:${ORDER_FONT};color:#202020;">${orderTable(`<tr>${orderCell(card, 'padding:18px 10px;', 'center', 'ltr')}</tr>`, 'background:#f2f1ef;')}</body></html>`;
  const textItems = lines.map(item => `- ${item.name}${item.details.length ? '\n  ' + item.details.join('\n  ') : ''}\n  כמות: ${item.qty} | סכום: ${moneyLabel(item.total, currency)}`).join('\n');
  const textSummary = summary.map(([label, amount, negative]) => `${label}: ${negative ? '−' : ''}${moneyLabel(amount, currency)}`).join('\n');
  return {
    subject: 'אישור הזמנה VerSans', html,
    text: `ההזמנה שלכם התקבלה בהצלחה. מספר ההזמנה: ${orderRef || ''}\n\n${textItems}\n\n${textSummary ? textSummary + '\n' : ''}סה״כ שולם: ${moneyLabel(orderTotal, currency)}\n\n${shippingMethodLabel}:\n${[fullName, customer.phone, ...addressParts].filter(Boolean).join('\n')}${notes ? `\nהערה: ${notes}` : ''}\n\nמעקב משלוחים: ${absoluteUrl('/track')}${receiptUrl ? `\n\nצפייה / הורדת קבלה: ${receiptUrl}\nהקישור אישי ותקף לשנה מיום הרכישה.` : ''}`
  };
}

function productAnnouncementEmail({ name, productTitle, productUrl, imageUrl, unsubscribeUrl }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || '';
  const greeting = firstName ? `היי ${escapeHtml(firstName)},` : 'היי,';
  const safeTitle = escapeHtml(productTitle || 'מוצר חדש');
  const image = imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${safeTitle}" width="520" style="display:block;width:100%;max-width:520px;height:auto;margin:22px auto;border-radius:14px;border:1px solid #eee8e2;">` : '';
  const content = `
    <div style="text-align:center;">
      <div style="font-size:12px;letter-spacing:2.4px;color:#9a7440;font-weight:700;margin-bottom:12px;">NEW AT VERSANS</div>
      <p style="margin:0 0 8px;font-size:15px;color:#56616a;">${greeting}</p>
      <h1 style="margin:0 0 12px;font-size:30px;line-height:1.25;color:#142333;font-weight:700;">חדש באתר</h1>
      <p style="margin:0 auto;max-width:500px;font-size:17px;line-height:1.7;color:#263642;font-weight:600;">${safeTitle}</p>
      ${image}
      ${button('לצפייה במוצר', productUrl)}
    </div>`;
  const footer = `קיבלתם את האימייל כי בחרתם לקבל עדכונים מ-VerSans.<br><a href="${escapeHtml(unsubscribeUrl)}" style="color:#6c7780;text-decoration:underline;">הסרה מרשימת הדיוור</a>`;
  return {
    subject: `חדש ב-VerSans: ${String(productTitle || 'מוצר חדש')}`,
    html: emailFrame(content, footer),
    text: `${firstName ? `היי ${firstName},\n` : ''}חדש ב-VerSans: ${String(productTitle || 'מוצר חדש')}\n${productUrl}\n\nהסרה מרשימת הדיוור: ${unsubscribeUrl}`
  };
}

module.exports = {
  absoluteUrl,
  emailConfig,
  isEmailConfigured,
  orderConfirmationEmail,
  passwordResetEmail,
  productAnnouncementEmail,
  sendEmail,
  termsUpdateEmail,
  welcomeEmail
};

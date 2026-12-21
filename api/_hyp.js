/* ============================================================================
   ליבת התשלום מול HYP (יעד שריג)
   ----------------------------------------------------------------------------
   כל הקוד שמדבר עם חברת הסליקה נמצא כאן בלבד.

   משתני סביבה נדרשים (מוגדרים בפאנל של Vercel / Netlify, לא בקוד):
     HYP_MASOF    – מספר המסוף
     HYP_API_KEY  – מפתח ה-API
     HYP_PASSP    – סיסמת ה-API (PassP)

   חשוב: הסכום לחיוב מחושב כאן מהמחירים שב-products.js, ולא ממה שהדפדפן שלח.
   ============================================================================ */
'use strict';

const { STORE_CONFIG } = require('../assets/config.js');
const { PRODUCTS } = require('../assets/products.js');
const { isRealColorSelector, selectedColorProductName } = require('../lib/product-variant-identity.js');
const PRICING = require('../assets/pricing.js');
const SHIPPING = require('../assets/shipping-rates.js');
const { strictAmountAgorot } = require('../lib/payment-verification.js');

const HYP_ENDPOINT = 'https://icom.yaad.net/p/';

function credentials() {
  const Masof = process.env.HYP_MASOF;
  const KEY = process.env.HYP_API_KEY;
  const PassP = process.env.HYP_PASSP;
  if (!Masof || !KEY || !PassP) {
    const err = new Error('Missing HYP credentials. Set HYP_MASOF, HYP_API_KEY and HYP_PASSP.');
    err.status = 500;
    throw err;
  }
  return { Masof, KEY, PassP };
}

function clean(value, max) {
  return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 60);
}


function shippingStreet(customer) {
  const c = customer || {};
  const base = [clean(c.street, 60), clean(c.houseNumber, 20)].filter(Boolean).join(' ');
  const extras = [];
  if (c.apartment) extras.push('דירה ' + clean(c.apartment, 20));
  if (c.entrance) extras.push('כניסה ' + clean(c.entrance, 20));
  if (c.floor) extras.push('קומה ' + clean(c.floor, 20));
  return [base].concat(extras).filter(Boolean).join(', ');
}

function newOrderId() {
  return 'KW-' + Date.now().toString(36).toUpperCase() + '-' +
         Math.random().toString(36).slice(2, 5).toUpperCase();
}

/* מחשב את ההזמנה מהמחירים האמיתיים שבקטלוג */
function optionById(list, id) {
  if (!Array.isArray(list)) return null;
  return list.find((option) => option.id === id) || null;
}

function localText(value, lang) {
  if (!value) return '';
  return value[lang] || value.he || value.en || '';
}

function priceOrder(items, lang, coupon = null, bundleRules = null, shippingMethod = null) {
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Cart is empty'); err.status = 400; throw err;
  }

  const lines = [];
  const itemIds = new Set(items.map((item) => item && item.id).filter(Boolean));
  items.forEach((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) { const err = new Error('invalid_cart_item'); err.status = 400; throw err; }
    const product = PRODUCTS.find((p) => p.id === item.id);
    if (!product) { const err = new Error('product_not_available'); err.status = 409; throw err; }
    if (product.inStock === false) { const err = new Error('product_out_of_stock'); err.status = 409; throw err; }

    // Reject invalid quantities; never silently charge for fewer units than requested.
    const rawQty = item.qty;
    const qty = typeof rawQty === 'string' && /^(?:[1-9]|1[0-9]|20)$/.test(rawQty) ? Number(rawQty) : rawQty;
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 20) {
      const err = new Error('invalid_cart_quantity'); err.status = 400; throw err;
    }
    let unitPrice = Number(product.price);
    const nameParts = [localText(product.title, lang) || product.id];
    if (product.id === 'love-forever-rose-gift-box-01') {
      const err = new Error('LOVE FOREVER packaging must be attached to a necklace cart line');
      err.status = 400;
      throw err;
    }

    const hasNecklaceOptions = Array.isArray(product.necklaces) && product.necklaces.length;
    const hasBoxOptions = Array.isArray(product.boxes) && product.boxes.length;
    const hasSizeOptions = Array.isArray(product.sizes) && product.sizes.length;
    const hasColorOptions = Array.isArray(product.colors) && product.colors.length;
    const needsCustomName = !!(product.customName && product.customName.required);
    const needsCustomPhoto = !!(product.customPhoto && product.customPhoto.required);

    if (product.requiresCompanion && product.requiresCompanion.required && Array.isArray(product.requiresCompanion.productIds) && product.requiresCompanion.productIds.length) {
      const hasCompanion = product.requiresCompanion.productIds.some((id) => itemIds.has(id));
      if (!hasCompanion) {
        const err = new Error('A compatible necklace is required with this packaging');
        err.status = 400;
        throw err;
      }
    }

    if (hasNecklaceOptions) {
      const necklace = optionById(product.necklaces, item.necklace);
      if (!necklace) {
        const err = new Error('A valid necklace selection is required');
        err.status = 400;
        throw err;
      }
      if (necklace.inStock === false) { const err = new Error('option_out_of_stock'); err.status=409; throw err; }
      unitPrice += Number(necklace.addPrice || 0);
      nameParts.push(localText(necklace.label, lang) || necklace.id);
    }

    if (hasBoxOptions) {
      const box = optionById(product.boxes, item.box);
      if (!box) {
        const err = new Error('A valid box selection is required');
        err.status = 400;
        throw err;
      }
      if (box.inStock === false) { const err = new Error('option_out_of_stock'); err.status=409; throw err; }
      unitPrice += Number(box.addPrice || 0);
      nameParts.push(localText(box.label, lang) || box.id);
    }

    if (hasSizeOptions) {
      const size = optionById(product.sizes, item.size);
      if (!size) {
        const err = new Error('A valid size selection is required');
        err.status = 400;
        throw err;
      }
      if (size.inStock === false) { const err = new Error('option_out_of_stock'); err.status=409; throw err; }
      unitPrice += Number(size.addPrice || 0);
      nameParts.push(localText(size.label, lang) || size.id);
    }

    if (hasColorOptions) {
      const color = optionById(product.colors, item.color);
      if (!color) {
        const err = new Error('A valid color selection is required');
        err.status = 400;
        throw err;
      }
      if (color.inStock === false) { const err = new Error('option_out_of_stock'); err.status=409; throw err; }
      if(product.cloverBraceletFamily==='clover-bracelets-v1' && color.targetProductSlug!==product.slug){const err=new Error('product_variant_mismatch');err.status=409;throw err;}
      unitPrice += Number(color.addPrice || 0);
      if (isRealColorSelector(product, color)) {
        nameParts[0] = selectedColorProductName(product, item, lang);
      } else {
        nameParts.push(localText(color.label, lang) || color.id);
      }
    }

    if (item.packaging) {
      if (!product.giftPackaging || !Array.isArray(product.giftPackaging.options)) {
        const err = new Error('Packaging is not available for this product');
        err.status = 400;
        throw err;
      }
      const packaging = optionById(product.giftPackaging.options, item.packaging);
      if (!packaging) {
        const err = new Error('A valid packaging selection is required');
        err.status = 400;
        throw err;
      }
      if (packaging.inStock === false) { const err = new Error('option_out_of_stock'); err.status=409; throw err; }
      unitPrice += Number(packaging.addPrice || 0);
      nameParts[0] += lang === 'he' ? ' + מארז LOVE FOREVER' : ' + LOVE FOREVER packaging';
      nameParts.push((lang === 'he' ? 'אריזה: ' : 'Packaging: ') + (localText(packaging.label, lang) || packaging.id));
    }

    // Keep private personalization text and file identifiers off fiscal documents.
    const receiptNameParts = nameParts.slice();

    if (needsCustomName) {
      const maxLength = Math.max(1, Number(product.customName.maxLength) || 20);
      let customName = clean(item.customName, maxLength).replace(/[|~\[\]]/g, ' ').trim();
      if (product.customName.lettersOnly) {
        customName = customName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, maxLength);
      }
      if (!customName) {
        const err = new Error('A custom name is required');
        err.status = 400;
        throw err;
      }
      if (product.customName.lettersOnly && !/^[A-Z]+$/.test(customName)) {
        const err = new Error('A valid English initial is required');
        err.status = 400;
        throw err;
      }
      const customLabel = localText(product.customName.cartLabel, lang) || (lang === 'he' ? 'שם' : 'Name');
      nameParts.push(customLabel + ': ' + customName);
      receiptNameParts.push(lang === 'he' ? 'התאמה אישית' : 'Personalized');
    }

    if (needsCustomPhoto) {
      const photo = item.customPhoto && typeof item.customPhoto === 'object' ? item.customPhoto : null;
      const assetId = clean(photo && photo.assetId, 100).replace(/[^A-Za-z0-9._-]/g, '');
      const fileName = clean(photo && photo.fileName, 140).replace(/[|~\[\]]/g, ' ');
      if (!assetId) {
        const err = new Error('A custom photo is required');
        err.status = 400;
        throw err;
      }
      if (item.customPhotoRightsConfirmed !== true) {
        const err = new Error('Custom photo rights confirmation is required');
        err.status = 400;
        err.code = 'custom_photo_rights_required';
        throw err;
      }
      const photoLabel = localText(product.customPhoto.cartLabel, lang) || (lang === 'he' ? 'תמונה אישית' : 'Custom photo');
      nameParts.push(photoLabel + ': ' + (fileName || assetId));
      receiptNameParts.push(lang === 'he' ? 'תמונה אישית' : 'Custom photo');
    }

    if (/^product-[1-9]$/.test(String(product.slug || '')) && item.greeting && typeof item.greeting === 'object') {
      const allowedTemplates = new Set(['template-1','template-2','template-4','template-5','template-6','template-7','template-8','template-9','template-10','template-11','template-12','template-13','template-15','template-17']);
      const greetingTemplate = allowedTemplates.has(String(item.greeting.template || '')) ? String(item.greeting.template) : 'template-1';
      const signatureMax = greetingTemplate === 'template-1' ? 30 : 28;
      const greetingTitle = clean(item.greeting.title, 15).replace(/[|~\[\]]/g, ' ');
      const greetingMessage = clean(item.greeting.message, 170).replace(/[|~\[\]]/g, ' ');
      const greetingSignature = clean(item.greeting.signature, signatureMax).replace(/[|~\[\]]/g, ' ');
      if (greetingTitle && greetingMessage && greetingSignature) {
        const greetingParts = [greetingTemplate, greetingTitle, greetingMessage, greetingSignature];
        if (greetingTemplate === 'template-1' && /^#[0-9A-Fa-f]{6}$/.test(String(item.greeting.backgroundColor || ''))) greetingParts.push((lang === 'he' ? 'צבע רקע' : 'Background') + ': ' + String(item.greeting.backgroundColor).toUpperCase());
        if (greetingTemplate === 'template-1' && /^#[0-9A-Fa-f]{6}$/.test(String(item.greeting.textColor || ''))) greetingParts.push((lang === 'he' ? 'צבע טקסט' : 'Text color') + ': ' + String(item.greeting.textColor).toUpperCase());
        if (greetingTemplate === 'template-1') {
          const allowedGreetingFonts = new Set(['noto-serif','frank-ruhl','david','heebo','assistant','rubik','alef','varela','miriam','secular']);
          const greetingFont = allowedGreetingFonts.has(String(item.greeting.fontKey || '')) ? String(item.greeting.fontKey) : 'noto-serif';
          greetingParts.push((lang === 'he' ? 'גופן' : 'Font') + ': ' + greetingFont);
        }
        const assetId = clean(item.greeting.assetId, 80).replace(/[^A-Za-z0-9_-]/g, '');
        if (assetId) greetingParts.push((lang === 'he' ? 'קובץ' : 'File') + ': ' + assetId);
        const hasCustomBackground = greetingTemplate === 'template-1' && item.greeting.hasCustomBackground === true;
        if (hasCustomBackground) greetingParts.push(lang === 'he' ? 'תמונת רקע אישית' : 'Custom background image');
        const greetingUpgrade = greetingTemplate !== 'template-1' || hasCustomBackground;
        const greetingPrice = 20 + (greetingUpgrade ? 15 : 0);
        unitPrice += greetingPrice;
        receiptNameParts.push(lang === 'he' ? 'ברכה אישית' : 'Custom greeting');
        nameParts.push((lang === 'he' ? 'ברכה אישית (+' + greetingPrice + ' ₪)' : 'Custom greeting (+₪' + greetingPrice + ')') + ': ' + greetingParts.join(' / '));
      }
    }

    if (Array.isArray(product.unavailableCombinations) && product.unavailableCombinations.some(combo =>
      combo && combo.size === item.size && combo.color === item.color)) {
      const err = new Error('combination_out_of_stock'); err.status = 409; throw err;
    }
    unitPrice = Number(unitPrice.toFixed(2));
    // The browser's displayed price is advisory. Never charge a new DB price
    // without asking the customer to refresh and review it first.
    if (item._displayedUnitPrice != null && Number.isFinite(Number(item._displayedUnitPrice)) &&
        Math.abs(unitPrice - Number(item._displayedUnitPrice)) > 0.009) {
      const err = new Error('price_changed'); err.status = 409; throw err;
    }
    const productCollections = Array.isArray(product.categories) && product.categories.length ? product.categories : [product.category];
    lines.push({
      id: product.id,
      setIdentity: PRICING.setIdentity(product, item),
      setClaim: PRICING.validSetClaim(PRICING.setIdentity(product, item), product.id, item.setClaim),
      name: nameParts.join(' - '),
      receiptName: receiptNameParts.join(' - '),
      price: unitPrice,
      qty: qty,
      total: Number((unitPrice * qty).toFixed(2)),
      categories: productCollections.slice(),
      isGlasses: productCollections.includes('glasses'),
      isHats: productCollections.includes('hats')
    });
  });

  if (!lines.length) { const err = new Error('No valid items'); err.status = 400; throw err; }

  const subtotal = Number(lines.reduce((sum, l) => sum + l.total, 0).toFixed(2));
  const delivery = SHIPPING.calculate(lines, shippingMethod);
  // Only the server-resolved managed 100% coupon grants free shipping.
  const shipping = coupon && coupon.freeShipping === true && coupon.type === 'percent' && Number(coupon.value) === 100 && Number(coupon.percent) === 100 ? 0 : delivery.price;
  const couponPercent = coupon && Number(coupon.percent) > 0
    ? Math.min(100, Math.max(0, Number(coupon.percent)))
    : 0;
  const priced = PRICING.calculate(lines, {
    lang,
    couponPercent,
    couponAmount: coupon && coupon.type === 'fixed' ? Number(coupon.value) : 0,
    bundleRules,
    couponCode: coupon && coupon.code ? clean(coupon.code, 40).toUpperCase() : '',
    shipping
  });
  const discountLabel = (priced.discountRows || []).map((row) => row.label).join(' + ');

  return {
    lines,
    subtotal: priced.subtotal,
    discount: priced.discount,
    discountLabel,
    discountRows: priced.discountRows || [],
    bundleDiscount: priced.bundleDiscount,
    setDiscount: priced.setDiscount,
    buy2Get1Discount: priced.buy2Get1Discount,
    couponDiscount: priced.couponDiscount,
    couponPercent: priced.couponPercent,
    couponCode: priced.couponCode,
    shipping: priced.shipping,
    shippingMethod: delivery.method,
    jewelryCount: delivery.jewelryCount,
    total: priced.total,
    totalSavings: priced.totalSavings,
    effectiveUnitPrices: priced.effectiveUnitPrices
  };
}


/* HYP Pritim: adjacent [code~description~quantity~price] records, no separators.
   Use the frozen server quote; never use browser-supplied prices or descriptions.
   Preserve promotion allocations from pricing.js and allocate coupon cents across
   the remaining units. Avoid undocumented negative-price discount rows. */
function invoiceRows(order, lang) {
  const invalid = () => Object.assign(new Error('invalid_receipt_total'), { status: 500 });
  const cents = value => {
    const result = strictAmountAgorot(value);
    if (result === null) throw invalid();
    return result;
  };
  const money = value => (value / 100).toFixed(2);
  const description = value => String(value || (lang === 'en' ? 'Product' : 'מוצר'))
    .replace(/[~\[\]\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim() || (lang === 'en' ? 'Product' : 'מוצר');
  const rows = [];
  const effective = order.effectiveUnitPrices;
  if (!Array.isArray(order.lines) || !order.lines.length || !Array.isArray(effective)) throw invalid();
  const units = effective.map(cents);
  const base = units.reduce((sum, amount) => sum + amount, 0);
  const coupon = cents(order.couponDiscount);
  const shipping = cents(order.shipping);
  const total = cents(order.total);
  if (coupon > base || base - coupon + shipping !== total ||
      base !== cents(order.subtotal) - cents(order.discount)) throw invalid();
  let offset = 0, cumulative = 0, allocated = 0, sum = 0;
  const add = (label, qty, price) => {
    rows.push(`[0~${description(label)}~${qty}~${money(price)}]`);
    sum += qty * price;
  };
  for (const line of order.lines) {
    if (!Number.isSafeInteger(line.qty) || line.qty < 1 || line.qty > 20) throw invalid();
    const groups = new Map();
    for (let i = 0; i < line.qty; i++) {
      if (offset >= units.length) throw invalid();
      const unit = units[offset++];
      cumulative += unit;
      // Cumulative integer division assigns every coupon agora exactly once.
      const next = base ? Number(BigInt(cumulative) * BigInt(coupon) / BigInt(base)) : 0;
      const net = unit - (next - allocated);
      allocated = next;
      if (net < 0) throw invalid();
      groups.set(net, (groups.get(net) || 0) + 1);
    }
    for (const [price, qty] of groups) add(line.receiptName || line.name, qty, price);
  }
  if (shipping) add(lang === 'en' ? 'Home delivery' : 'משלוח עד הבית', 1, shipping);
  if (offset !== units.length || allocated !== coupon || sum !== total) throw invalid();
  return rows.join('');
}

// HYP/EZcount can render the shekel glyph in comments as a question mark.
// Use words for currency and report only discounts actually applied by pricing.
function invoiceDiscountComment(order, lang) {
  const he = lang === 'he';
  const promotion = strictAmountAgorot(order.discount) || 0;
  const coupon = strictAmountAgorot(order.couponDiscount) || 0;
  if (!promotion && !coupon) return '';
  const money = cents => he ? `${(cents / 100).toFixed(2)} שקלים` : `ILS ${(cents / 100).toFixed(2)}`;
  const label = value => clean(String(value || '').replace(/₪/g, he ? 'שקלים' : 'ILS')
    .replace(/[\x00-\x1f\x7f|;<>]/g, ' '), 100);
  const grouped = new Map();
  let described = 0;
  for (const row of Array.isArray(order.discountRows) ? order.discountRows : []) {
    if (!row) continue;
    const amount = strictAmountAgorot(row.amount) || 0;
    if (!amount) continue;
    let name = label(row.label);
    if (row.type === 'buy-2-get-1') {
      const offer = he ? 'מבצע 2+1' : 'Buy 2 Get 1 (2+1)';
      name = !name || name === 'מבצע 2+1' || name === offer ? offer : `${offer} (${name})`;
    }
    if (!name) name = he ? 'הנחת מבצע' : 'Promotion discount';
    const previous = grouped.get(name) || { amount: 0, count: 0 };
    previous.amount += amount;
    previous.count++;
    grouped.set(name, previous);
    described += amount;
  }
  // A legacy or incomplete quote can still show the authoritative totals.
  // Never print a contradictory breakdown if its rows do not reconcile.
  // Keep this a plain-text block: the provider owns the PDF layout.
  const parts = [he ? 'פירוט מבצעים והנחות:' : 'Promotions and discounts:',
    (he ? 'מחיר המוצרים לפני הנחות: ' : 'Products before discounts: ') + money(strictAmountAgorot(order.subtotal))];
  if (promotion) {
    if (described <= promotion) {
      for (const [name, entry] of grouped) {
        const count = entry.count > 1 ? (he ? ` (${entry.count} מימושים)` : ` (${entry.count} applications)`) : '';
        parts.push(`${name}${count}: ${money(entry.amount)}`);
      }
      if (promotion > described) parts.push((he ? 'הנחת מבצעים' : 'Promotion discount') + ': ' + money(promotion - described));
    } else {
      parts.push((he ? 'הנחת מבצעים' : 'Promotion discount') + ': ' + money(promotion));
    }
  }
  if (coupon) {
    const code = label(order.couponCode);
    const percent = Number(order.couponPercent);
    const rate = Number.isFinite(percent) && percent > 0 && percent <= 100 ? ` (${percent}%)` : '';
    parts.push((he ? 'הנחת קופון' : 'Coupon discount') + (code ? ` ${code}` : '') + rate + ': ' + money(coupon));
  }
  parts.push((he ? 'סה"כ חיסכון' : 'Total savings') + ': ' + money(promotion + coupon));
  parts.push((he ? 'משלוח' : 'Shipping') + ': ' + money(strictAmountAgorot(order.shipping)));
  parts.push((he ? 'סה"כ שולם' : 'Total paid') + ': ' + money(strictAmountAgorot(order.total)));
  parts.push(he ? 'מחירי הפריטים בטבלה כבר כוללים את ההנחות.'
    : 'Item prices in the table already include the discounts.');
  // Each row has a self-contained label and amount, even if line breaks are flattened.
  // Never pass through user-supplied line breaks in labels.
  return parts.join('\n');
}

/* יוצר קישור לדף התשלום המאובטח */
async function createPaymentUrl(body, options = {}) {
  const { Masof, KEY, PassP } = credentials();
  const lang = body.lang === 'en' ? 'en' : 'he';
  const customer = body.customer || {};
  const order = options.pricedOrder || priceOrder(body.items, lang, options.coupon || null, options.bundleRules || null, body.shippingMethod);
  const orderId = options.orderRef === undefined ? newOrderId() : String(options.orderRef);
  if (options.orderRef !== undefined && !/^VS-[0-9]+$/.test(orderId)) throw new Error('invalid_server_order_ref');
  const hyp = STORE_CONFIG.hyp;

  const params = {
    action: 'APISign',
    What: 'SIGN',
    KEY: KEY,
    PassP: PassP,
    Masof: Masof,

    Amount: order.total.toFixed(2),
    Coin: String(STORE_CONFIG.currency.hypCoin),
    Order: orderId,
    Info: clean((STORE_CONFIG.brand.name[lang] || 'Order') + ' ' + orderId + ' / ' + (order.shippingMethod === 'home' ? 'Home delivery' : 'Pickup point'), 60),

    ClientName: clean(customer.firstName, 40),
    ClientLName: clean(customer.lastName, 40),
    email: clean(customer.email, 60),
    phone: clean(customer.phone, 20),
    street: clean(shippingStreet(customer), 100),
    city: clean(customer.city, 40),
    zip: clean(customer.zip, 12),

    Tash: String(hyp.maxPayments || 1),
    FixTash: 'False',
    Postpone: 'False',
    J5: 'False',
    MoreData: 'True',
    Sign: 'True', // Ask HYP to sign the payment result for VERIFY.
    sendemail: hyp.sendCustomerEmail ? 'True' : 'False',
    PageLang: hyp.pageLang[lang] || 'HEB',
    tmp: String(hyp.template || '1'),
    UTF8: 'True',
    UTF8out: 'True'
  };

  // Automatic document generation is already enabled on the HYP terminal.
  // SendHesh controls email delivery, not whether itemization is included.
  params.Pritim = 'True';
  params.heshDesc = invoiceRows(order, lang);
  params['EZ.lang'] = lang;
  const discountComment = invoiceDiscountComment(order, lang);
  if (discountComment) params['EZ.comment'] = discountComment;
  if (hyp.sendInvoice) params.SendHesh = 'True';

  const signUrl = HYP_ENDPOINT + '?' + new URLSearchParams(params).toString();
  const response = await fetch(signUrl, { method: 'GET', signal: AbortSignal.timeout(20000) });
  const text = (await response.text()).trim();

  if (!text || text.indexOf('signature=') === -1) {
    const err = new Error('HYP did not return a signature: ' + text.slice(0, 200));
    err.status = 502;
    throw err;
  }

  const query = text.indexOf('action=') === -1 ? 'action=pay&' + text : text;

  return {
    url: HYP_ENDPOINT + '?' + query,
    order: orderId,
    total: order.total,
    couponDiscount: order.couponDiscount || 0,
    couponCode: order.couponCode || '',
    currency: STORE_CONFIG.currency.code
  };
}

/* מאמת מול HYP שהתשלום שחזר באמת אושר */
async function verifyPayment(query) {
  const { Masof, KEY, PassP } = credentials();

  const params = new URLSearchParams();
  params.set('action', 'APISign');
  params.set('What', 'VERIFY');
  params.set('KEY', KEY);
  params.set('PassP', PassP);
  params.set('Masof', Masof);

  Object.keys(query || {}).forEach((k) => {
    // These must ALWAYS come from server secrets, never from the browser.
    if (!['action', 'what', 'key', 'passp', 'masof'].includes(k.toLowerCase())) params.set(k, query[k]);
  });

  const response = await fetch(HYP_ENDPOINT + '?' + params.toString(), { method: 'GET' });
  if (!response.ok) throw Object.assign(new Error('hyp_verification_unavailable'), { status: 502 });
  const text = (await response.text()).trim();
  const result = Object.fromEntries(new URLSearchParams(text));
  const callbackAmount = strictAmountAgorot(query && query.Amount);
  const verifiedResponseAmount = result.Amount == null ? callbackAmount : strictAmountAgorot(result.Amount);
  const orderMatches = !result.Order || result.Order === (query && query.Order);
  const amountMatches = callbackAmount !== null && verifiedResponseAmount === callbackAmount;
  const approved = result.CCode === '0' && query && query.CCode === '0' &&
    !!String(query.Order || '').trim() && orderMatches && amountMatches;

  return {
    ok: !!approved,
    ccode: result.CCode || null,
    // Callback values are only trusted *after* HYP verifies the signed return.
    order: approved ? query.Order : null,
    amount: approved ? query.Amount : null,
    // Never return HYP's raw verification body to a public browser.
    raw: approved ? 'verified' : 'not_verified',
    // Id is part of the HYP-signed payment return. Do not expose this
    // internal identifier in the public payment response.
    transactionId: approved && /^[0-9]{1,30}$/.test(String(query.Id || '')) &&
      (!result.Id || result.Id === query.Id) ? String(query.Id) : null
  };
}

// Retrieve an existing document; never create a new invoice or charge here.
async function receiptDownloadUrl(transactionId, terminal) {
  const { Masof, KEY, PassP } = credentials();
  if (!/^[0-9]{1,30}$/.test(String(transactionId)) || String(terminal) !== Masof) throw new Error('receipt_unavailable');
  const endpoint = 'https://pay.hyp.co.il/p/';
  const params = new URLSearchParams({ Masof, action:'APISign', KEY, What:'SIGN', PassP, TransId:String(transactionId), type:'EZCOUNT', ACTION:'PrintHesh' });
  const response = await fetch(endpoint + '?' + params.toString(), { method:'GET', redirect:'error', signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('receipt_unavailable');
  const raw = (await response.text()).trim();
  if (raw.length > 4096) throw new Error('receipt_unavailable');
  const signed = new URLSearchParams(raw);
  const expected = { Masof, TransId:String(transactionId), action:'PrintHesh', type:'EZCOUNT' };
  // Never redirect to an arbitrary URL or pass through credentials/extra fields.
  const allowed = new Set([...Object.keys(expected), 'signature']);
  if ([...signed.keys()].some(k => !allowed.has(k)) ||
      Object.entries(expected).some(([k,v]) => signed.getAll(k).length !== 1 || signed.get(k) !== v) ||
      signed.getAll('signature').length !== 1 || !/^[a-f0-9]{64}$/i.test(signed.get('signature') || '')) throw new Error('receipt_unavailable');
  return endpoint + '?' + signed.toString();
}

// Signing alone does not mean EasyCount has finished generating the document.
// Probe the existing document (never create one) and confirm PDF bytes, not a
// 200 HTML error page. Do not follow arbitrary redirect destinations.
async function receiptDocumentReady(signedUrl) {
  const signal = AbortSignal.timeout(8000);
  let url = new URL(signedUrl);
  for (let hop = 0; hop <= 4; hop++) {
    const trusted = ['hyp.co.il','ezcount.co.il','yaad.net'].some(domain =>
      url.hostname === domain || url.hostname.endsWith('.' + domain));
    if (!trusted || url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    const response = await fetch(url.href, { method:'GET', redirect:'manual', signal, headers:{ Range:'bytes=0-4', Accept:'application/pdf, */*;q=0.1' } });
    if ([301,302,303,307,308].includes(response.status)) {
      const next = response.headers.get('location');
      if (response.body) await response.body.cancel();
      if (!next || hop === 4) return false;
      url = new URL(next, url);
      continue;
    }
    if (!response.ok || !response.body) { if (response.body) await response.body.cancel(); return false; }
    const reader = response.body.getReader();
    const prefix = [];
    try {
      while (prefix.length < 5) {
        const {done,value} = await reader.read();
        if (done) break;
        for (let i=0; i<value.length && prefix.length<5; i++) prefix.push(value[i]);
      }
      return Buffer.from(prefix).toString('ascii') === '%PDF-';
    } finally { await reader.cancel().catch(() => {}); }
  }
  return false;
}

module.exports = { createPaymentUrl, verifyPayment, priceOrder, receiptDownloadUrl, receiptDocumentReady };


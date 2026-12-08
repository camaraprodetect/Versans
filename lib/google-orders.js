// VS_SITE_ONLY_V1
'use strict';

const { PRODUCTS } = require('../assets/products.js');
const { priceOrder } = require('../api/_hyp.js');
const { absoluteUrl } = require('./email.js');
const { variantSupplierLink } = require('./tennis-clover-six-inch.js');
const { orderProductLink } = require('./order-product-links.js');
const { applyLiveProductLinks } = require('./live-product-links.js');
const { orderItemRef } = require('./order-item-refs.js');
const { selectedColorProductName, selectedColorProductImage } = require('./product-variant-identity.js');

function googleOrdersConfig(){return {url:'',secret:''};}
function isGoogleOrdersConfigured(){return false;}

function parseItems(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}


function parseObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value || '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function cleanCustomer(order) {
  const raw = parseObject(order && order.customer_json);
  const firstName = String(raw.firstName || '').trim();
  const lastName = String(raw.lastName || '').trim();
  return {
    firstName,
    lastName,
    fullName: [firstName, lastName].filter(Boolean).join(' '),
    email: String(raw.email || (order && order.customer_email) || '').trim(),
    phone: String(raw.phone || (order && order.customer_phone) || '').trim(),
    country: String(raw.country || '').trim(),
    city: String(raw.city || '').trim(),
    street: String(raw.street || '').trim(),
    houseNumber: String(raw.houseNumber || '').trim(),
    apartment: String(raw.apartment || '').trim(),
    entrance: String(raw.entrance || '').trim(),
    floor: String(raw.floor || '').trim(),
    zip: String(raw.zip || '').trim(),
    notes: String(raw.notes || '').trim()
  };
}

function localTitle(product) {
  if (!product) return '';
  const title = product.title;
  if (title && typeof title === 'object') return String(title.he || title.en || product.id || '');
  return String(title || product.id || '');
}


function localLabel(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return String(value.he || value.en || value.id || '').trim();
  return String(value || '').trim();
}

function optionById(list, id) {
  if (!Array.isArray(list) || !id) return null;
  return list.find((entry) => String(entry && entry.id || '') === String(id || '')) || null;
}

function absoluteImage(path) {
  return path ? absoluteUrl(path) : '';
}

function normalizeSelectionEntry(type, option, prefix) {
  if (!option) return null;
  const label = localLabel(option.label || option.title || option.name || option.id);
  return {
    type,
    id: String(option.id || ''),
    label,
    text: (prefix ? prefix + ': ' : '') + label,
    imageUrl: absoluteImage(option.image || '')
  };
}

function sanitizeAssetDataUrl(dataUrl) {
  const text = String(dataUrl || '').trim();
  if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(text)) return '';
  return text;
}

function buildItemSelections(product, item) {
  const selections = [];
  const necklace = normalizeSelectionEntry('necklace', optionById(product && product.necklaces, item && item.necklace), product && product.cloverBraceletFamily==='clover-bracelets-v1'?'צבע שרשרת':'דגם');
  const box = normalizeSelectionEntry('box', optionById(product && product.boxes, item && item.box), product && product.cloverBraceletFamily==='clover-bracelets-v1'?'חומר':'קופסה');
  const size = normalizeSelectionEntry('size', optionById(product && product.sizes, item && item.size), 'מידה');
  const color = normalizeSelectionEntry('color', optionById(product && product.colors, item && item.color), 'צבע');
  const packaging = normalizeSelectionEntry('packaging', optionById(product && product.giftPackaging && product.giftPackaging.options, item && item.packaging), 'אריזה');
  [necklace, box, size, color, packaging].forEach((entry) => { if (entry) selections.push(entry); });

  let selectionImageUrl = '';
  const optionImage = selections.find((entry) => entry && entry.imageUrl);
  if (optionImage) selectionImageUrl = optionImage.imageUrl;
  if (!selectionImageUrl && product && product.variantImages) {
    const keys = [
      [item && item.size, item && item.necklace, item && item.color].filter(Boolean).join('|'),
      [item && item.size, item && item.necklace].filter(Boolean).join('|'),
      [item && item.necklace, item && item.color].filter(Boolean).join('|')
    ].filter(Boolean);
    for (const key of keys) {
      if (product.variantImages[key]) {
        selectionImageUrl = absoluteImage(product.variantImages[key]);
        break;
      }
    }
  }

  return {
    selections,
    selectionsText: selections.map((entry) => entry.text).join(' | '),
    selectionImageUrl
  };
}

function buildGreetingSummary(greeting) {
  if (!greeting || typeof greeting !== 'object') return null;
  const parts = [
    greeting.eyebrow ? 'שורת עליונה: ' + String(greeting.eyebrow).trim() : '',
    greeting.title ? 'כותרת: ' + String(greeting.title).trim() : '',
    greeting.subtitle ? 'כותרת משנה: ' + String(greeting.subtitle).trim() : '',
    greeting.message ? 'טקסט: ' + String(greeting.message).trim() : '',
    greeting.signature ? 'חתימה: ' + String(greeting.signature).trim() : ''
  ].filter(Boolean);
  return {
    assetId: String(greeting.assetId || ''),
    fileName: String(greeting.imageFileName || greeting.pngFileName || greeting.fileName || ''),
    dataUrl: sanitizeAssetDataUrl(greeting.imageDataUrl),
    textSummary: parts.join(' | '),
    title: String(greeting.title || '').trim(),
    signature: String(greeting.signature || '').trim(),
    template: String(greeting.template || ''),
    fontKey: String(greeting.fontKey || '')
  };
}

function buildCustomPhotoSummary(customPhoto) {
  if (!customPhoto || typeof customPhoto !== 'object') return null;
  return {
    assetId: String(customPhoto.assetId || ''),
    fileName: String(customPhoto.imageFileName || customPhoto.fileName || ''),
    dataUrl: sanitizeAssetDataUrl(customPhoto.imageDataUrl)
  };
}

function buildPersonalizationText(item, greeting, customPhoto) {
  const parts = [];
  const customName = String(item && item.customName || '').trim();
  if (customName) parts.push('שם/טקסט: ' + customName);
  if (greeting && greeting.textSummary) parts.push('ברכה אישית: ' + String(greeting.textSummary));
  if (customPhoto && customPhoto.assetId) parts.push('הועלתה תמונת לקוח ✓');
  return parts.join(' | ');
}

function buildPaidOrderPayload(order, pricedOrder = null) {
  if (!order) throw new Error('google_orders_missing_order');

  const rawItems = parseItems(order.items_json);
  let pricedLines = [];
  try {
    pricedLines = pricedOrder ? pricedOrder.lines : (rawItems.length && !rawItems.every(r=>r && r._vsOrderDisplayV1 && r._vsOrderDisplayV1.pricingVersion===2) ? priceOrder(rawItems, 'he').lines : []);
  } catch (err) {
    console.error('Google orders pricing fallback:', err && err.message ? err.message : err);
  }

  
const items = rawItems.map((item, index) => {
  const product = PRODUCTS.find((candidate) => candidate.id === item.id) || null;
  const priced = pricedLines[index] || null;
  const frozen = item && item._vsOrderDisplayV1;
  const canonical = frozen && frozen.pricingVersion === 2 && frozen.productId === item.id && frozen.quantity === item.qty && Number.isSafeInteger(item.qty) && item.qty >= 1 && item.qty <= 20 && Number.isFinite(frozen.unitPrice) && Number.isFinite(frozen.lineTotal);
  const qty = pricedOrder && priced ? priced.qty : canonical ? frozen.quantity : Math.min(20, Math.max(1, parseInt(item && item.qty, 10) || 1));
  const unitPrice = Number(pricedOrder && priced ? priced.price : canonical ? frozen.unitPrice : priced && priced.price != null ? priced.price : (product && product.price) || 0);
  const selectedProductName = selectedColorProductName(product, item, 'he') || String(item && (item.selectedName || item.name) || '') || localTitle(product);
  const selectedImagePath = selectedColorProductImage(product, item);
  const imagePath = selectedImagePath || (product && Array.isArray(product.images) && product.images.length ? product.images[0] : '');
  const selectionMeta = buildItemSelections(product, item);
  const customName = String(item && item.customName || '').trim();
  const greeting = buildGreetingSummary(item && item.greeting);
  const customPhoto = buildCustomPhotoSummary(item && item.customPhoto);

  return {
    itemOrderRef: orderItemRef(order.order_ref, index),
    productId: product ? String(product.id || '') : String(item && item.id || ''),
    productSlug: product ? String(product.slug || '') : '',
    productName: String(selectedProductName || (priced && priced.name) || localTitle(product) || (item && item.id) || ''),
    imageUrl: imagePath ? absoluteUrl(imagePath) : '',
    selectionImageUrl: (selectedImagePath ? absoluteUrl(selectedImagePath) : '') || selectionMeta.selectionImageUrl || '',
    selectionsText: selectionMeta.selectionsText || '',
    selections: selectionMeta.selections,
    customName,
    greeting,
    customPhoto,
    personalizationText: buildPersonalizationText(item, greeting, customPhoto),
    unitPrice: Number.isFinite(unitPrice) ? Number(unitPrice.toFixed(2)) : 0,
    quantity: qty,
    lineTotal: pricedOrder && priced ? priced.total : canonical ? frozen.lineTotal : Number.isFinite(unitPrice) ? Number((unitPrice * qty).toFixed(2)) : 0,
    productLink: variantSupplierLink(item,product) || orderProductLink(product)
  };
}).filter((item) => item.productId || item.productName);


  const customer = cleanCustomer(order);

  return {
    event: 'paid_order',
    orderRef: String(order.order_ref || ''),
    createdAt: order.created_at ? new Date(Number(order.created_at)).toISOString() : null,
    paidAt: order.paid_at ? new Date(Number(order.paid_at)).toISOString() : null,
    currency: String(order.currency || 'ILS'),
    orderTotal: Number((Number(order.amount_agorot || 0) / 100).toFixed(2)),
    customerEmail: customer.email,
    customerPhone: customer.phone,
    customer,
    items
  };
}

async function sendPaidOrderToGoogleSheet(){return {ok:true,disabled:true,reason:'site_only'};}
async function sendGoogleOrderItemStatusToSheet(){return {ok:true,disabled:true,reason:'site_only'};}
async function sendGoogleOrderStatusToSheet(){return {ok:true,disabled:true,reason:'site_only'};}
async function fetchGoogleOrderSnapshots(){return {ok:true,disabled:true,data:{snapshots:{}}};}
async function pingGoogleOrdersSheet(){return {ok:true,disabled:true,reason:'site_only'};}

module.exports = {
  googleOrdersConfig,
  isGoogleOrdersConfigured,
  buildPaidOrderPayload,
  sendPaidOrderToGoogleSheet,
  sendGoogleOrderItemStatusToSheet,
  sendGoogleOrderStatusToSheet,
  fetchGoogleOrderSnapshots,
  pingGoogleOrdersSheet
};

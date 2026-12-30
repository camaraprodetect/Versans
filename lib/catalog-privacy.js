'use strict';
// Private source data is never imported by browser scripts. Match stable identity
// as well as the slug so a replacement product cannot inherit a previous link.
const privateLinks = require('./catalog-private-links.json');
function privateFields(product) {
  const row = product && privateLinks[product.slug];
  return row && row.id === product.id ? {...row.fields} : {};
}
function restorePrivateFields(product) {
  return {...privateFields(product), ...product};
}
function privateSourceLink(product) {
  const p = restorePrivateFields(product);
  return p.sourceUrl || p.supplierUrl || p.purchaseUrl || p.productLink || '';
}
// Recursively strip private purchasing metadata, including nested options and
// historical overrides. Normalize separators/case used in legacy imports.
const privateKey = /^(?:watchwaterresistancebar|sourceurl|sourceuri|sourcelink|supplier(?:url|uri|link|links|id|name|cost|price|sku|productid|producturl|data|info|metadata)?|purchase(?:url|uri|link|links)|productlink(?:live)?|aliexpress(?:url|link|id)?|vendor(?:url|link|id|name|cost)|wholesale(?:url|link|cost|price)|procurement(?:url|link|cost|data))$/i;
// These are supplier domains present in this catalog, not generic external URLs.
// WhatsApp business contacts outside the catalog's Chinese supplier numbers remain intact.
const vendorUrl = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:aliexpress\.[a-z.]+|alibaba\.com|1688\.com|taobao\.com|a\.aliexpress\.com)(?:\/[^\s<>"']*)?|(?:https?:\/\/)?wa\.me\/\+?86\d+(?:\?[^\s<>"']*)?/gi;
function publicCatalogValue(value) {
  if (typeof value === 'string') return value.replace(vendorUrl,'');
  if (Array.isArray(value)) return value.map(publicCatalogValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([key])=>!privateKey.test(key.replace(/[^a-z0-9]/gi,''))).map(([key,v])=>[key,publicCatalogValue(v)]));
  return value;
}
module.exports = {privateFields,restorePrivateFields,privateSourceLink,publicCatalogValue};

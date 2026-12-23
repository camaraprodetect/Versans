/* Shared checkout shipping policy. The SERVER always derives prices from trusted catalog lines. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VERSANS_SHIPPING = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  // Every actual cart product counts, regardless of category. Product options
  // (such as gift packaging) are not separate cart units.
  function eligible(product) {
    return !!product && typeof product === 'object' && !Array.isArray(product);
  }
  function count(lines) {
    return (Array.isArray(lines) ? lines : []).reduce(function (n, l) {
      if (!l || !eligible(l.p || l.product || l)) return n;
      var qty = Number(l.qty);
      return n + (Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0);
    }, 0);
  }
  function calculate(lines, method) {
    var items = count(lines);
    var selected = method === 'home' ? 'home' : method === 'pickup' ? 'pickup' : null;
    return {method:selected, itemCount:items, homeFree:items >= 2,
      price: selected === 'home' && items < 2 ? 19.90 : 0};
  }
  return {eligible:eligible, count:count, calculate:calculate};
});

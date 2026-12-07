(function () {
  'use strict';
  // Start of January 6, 2027 in Israel (midnight after January 5).
  var deadline = Date.parse('2027-01-06T00:00:00+02:00');
  var bars = Array.prototype.slice.call(document.querySelectorAll('[data-vs-promo-countdown]'));
  if (!bars.length) return;
  function render() {
    var remaining = deadline - Date.now();
    var active = remaining > 0;
    var seconds = Math.max(0, Math.floor(remaining / 1000));
    var values = {days: Math.floor(seconds / 86400), hours: Math.floor(seconds % 86400 / 3600), minutes: Math.floor(seconds % 3600 / 60), seconds: seconds % 60};
    bars.forEach(function (bar) {
      bar.classList.toggle('vs-promo-countdown--active', active);
      bar.querySelector('[data-vs-promo-offer]').hidden = !active;
      Object.keys(values).forEach(function (key) {
        var node = bar.querySelector('[data-vs-count="' + key + '"]');
        if (node) node.textContent = String(values[key]).padStart(2, '0');
      });
    });
    return active;
  }
  if (!render()) return;
  var timer = setInterval(function () { if (!render()) clearInterval(timer); }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
})();

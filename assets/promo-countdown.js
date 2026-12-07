(function () {
  'use strict';
  // End of January 6, 2027 in Israel (midnight entering January 7).
  var deadline = Date.parse('2027-01-07T00:00:00+02:00');
  var bars = Array.prototype.slice.call(document.querySelectorAll('[data-vs-promo-countdown]'));
  if (!bars.length) return;
  function render() {
    var remaining = deadline - Date.now();
    var active = remaining > 0;
    var minutes = Math.max(0, Math.ceil(remaining / 60000));
    var values = {days: Math.floor(minutes / 1440), hours: Math.floor(minutes % 1440 / 60), minutes: minutes % 60};
    bars.forEach(function (bar) {
      bar.classList.toggle('vs-promo-countdown--active', active);
      bar.querySelector('[data-vs-promo-offer]').hidden = !active;
      Object.keys(values).forEach(function (key) {
        bar.querySelector('[data-vs-count="' + key + '"]').textContent = String(values[key]).padStart(2, '0');
      });
    });
    return active;
  }
  if (!render()) return;
  var timer = setInterval(function () { if (!render()) clearInterval(timer); }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
})();

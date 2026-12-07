(function(){
  'use strict';
  var key = 'versans-storefront-theme';
  function enforceLight(){
    document.documentElement.setAttribute('data-versans-theme', 'light');
    try { if (localStorage.getItem(key) !== null) localStorage.removeItem(key); } catch (_) {}
  }
  function removeControls(){
    enforceLight();
    document.querySelectorAll('.vs-theme-desktop,.vs-theme-mobile,[data-versans-theme-toggle]').forEach(function(node){ node.remove(); });
  }
  enforceLight();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', removeControls);
  else removeControls();
  window.addEventListener('pageshow', removeControls);
  window.addEventListener('storage', function(event){ if (event.key === key || event.key === null) enforceLight(); });
})();

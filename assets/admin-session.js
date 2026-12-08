(function () {
  'use strict';
  var endpoint = '/api/admin/session/activity';
  var deadline = null, locked = false, pending = false, timer = null;
  function lock() {
    if (locked) return;
    locked = true;
    clearTimeout(timer);
    document.documentElement.style.visibility = 'hidden';
    window.location.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
  }
  function checkDeadline() {
    if (deadline !== null && performance.now() >= deadline) { lock(); return true; }
    return false;
  }
  async function check() {
    if (locked || checkDeadline() || pending) return;
    pending = true;
    try {
      var started = performance.now();
      var res = await fetch(endpoint, {credentials:'same-origin',cache:'no-store',method:'GET',headers:{Accept:'application/json'}});
      if (res.status === 401 || res.status === 403) { lock(); return; }
      if (!res.ok) return;
      var data = await res.json();
      if (data.ok && Number.isFinite(data.remainingMs) && !locked) {
        deadline = started + Math.max(0,data.remainingMs);
        clearTimeout(timer);
        if (!checkDeadline()) timer = window.setTimeout(lock, Math.max(0,deadline-performance.now()));
      }
    } catch (_) { /* Network errors never extend an already known deadline. */ }
    finally { pending = false; }
  }
  window.addEventListener('pageshow',check);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});
  window.setInterval(function(){if(!checkDeadline()&&!document.hidden)check();},15000);
  check();
})();

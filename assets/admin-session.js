(function () {
  'use strict';
  var endpoint = '/api/admin/session/activity';
  var lastActivityRequest = -Infinity, deadline = performance.now() + 30 * 60 * 1000, locked = false;
  var activityPending = false, statusPending = false;
  function lock() {
    if (locked) return;
    locked = true;
    // Remove private information from the visible page while redirecting.
    document.documentElement.style.visibility = 'hidden';
    window.location.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
  }
  async function check(activity) {
    if (locked || (activity ? activityPending : statusPending)) return;
    if (activity) activityPending = true; else statusPending = true;
    try {
      var started = performance.now();
      var options = {credentials:'same-origin',cache:'no-store',method:activity?'POST':'GET',headers:{Accept:'application/json'}};
      if (activity) options.headers['X-VerSans-Activity'] = '1';
      var res = await fetch(endpoint, options);
      if (res.status === 401 || res.status === 403) { lock(); return; }
      if (!res.ok) return;
      var data = await res.json();
      if (data.ok && Number.isFinite(data.remainingMs)) {
        deadline = started + Math.max(0,data.remainingMs);
        if (deadline > performance.now() && !locked) document.documentElement.style.visibility = '';
        if (data.remainingMs <= 0) lock();
      }
    } catch (_) { /* A temporary network failure does not extend the deadline. */ }
    finally { if (activity) activityPending=false; else statusPending=false; }
  }
  function onActivity(event) {
    if (!event.isTrusted || document.hidden || locked) return;
    var now = performance.now();
    if (now - lastActivityRequest < 60000) return;
    lastActivityRequest = now;
    check(true);
  }
  ['pointerdown','keydown','input','wheel','touchstart'].forEach(function(type){
    document.addEventListener(type,onActivity,{capture:true,passive:true});
  });
  // Checking session status is intentionally read-only, including background polls.
  window.addEventListener('pageshow',function(){check(false);});
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check(false);});
  window.setInterval(function(){if(performance.now()>=deadline){document.documentElement.style.visibility='hidden';check(false); if(!navigator.onLine)lock();}else if(!document.hidden)check(false);},15000);
  check(false);
})();

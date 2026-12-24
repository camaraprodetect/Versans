(function () {
  'use strict';

  var root = document.documentElement;
  var attr = 'data-versans-reviews-admin';
  var authorized = false;
  var pending = null;
  var initialized = false;

  function checkVisibility() {
    if (pending) return pending;
    pending = fetch('/api/reviews/visibility', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }).then(function (response) {
      if (!response.ok) return false;
      return response.json().then(function (result) {
        return result.ok === true && result.canView === true;
      });
    }).catch(function () {
      return false;
    }).then(function (canView) {
      var previous = authorized;
      authorized = canView;
      pending = null;
      if (canView && !document.hidden) root.setAttribute(attr, '1');
      else root.removeAttribute(attr);
      // Initialize/revalidate review widgets in-place, even after a transient
      // session check failure. Never reload the storefront to update reviews.
      var changed = !initialized || previous !== canView;
      initialized = true;
      if (changed) window.dispatchEvent(new CustomEvent('versans:review-visibility', {
        detail: { canView: canView }
      }));
      return canView;
    });
    return pending;
  }

  window.VERSANS_REVIEW_VISIBILITY_READY = checkVisibility();

  // Revalidate the server session when a tab returns from the background
  // or the back/forward cache. Don't leave old admin content visible.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) root.removeAttribute(attr);
    else checkVisibility();
  });
  window.addEventListener('pagehide', function () { root.removeAttribute(attr); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) checkVisibility();
  });
  window.setInterval(function () {
    if (authorized && !document.hidden) checkVisibility();
  }, 60000);
}());

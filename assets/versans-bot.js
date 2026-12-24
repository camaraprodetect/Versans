/* VerSans Bot is retired. Keep this legacy asset inert for cached pages. */
(function () {
  'use strict';
  window.__versansBotLoaded = true;
  document.querySelectorAll('.vs-bot').forEach(function (node) { node.remove(); });
  document.documentElement.classList.remove('vs-bot-open');
}());

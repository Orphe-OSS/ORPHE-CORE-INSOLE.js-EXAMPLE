/* Compatibility entry point. site-kit owns the official-host and privacy gates. */
(function () {
  'use strict';
  try {
    if (window.OrpheSite && window.OrpheSite.version) return;
    if (document.querySelector('script[src*="site-kit.js"]')) return;
    var current = document.currentScript;
    if (!current || !current.src) return;
    var script = document.createElement('script');
    script.src = current.src.replace(/site-analytics\.js(?:[?#].*)?$/, 'site-kit.js');
    ['data-page', 'data-site', 'data-feedback', 'data-feedback-position'].forEach(function (key) {
      if (current.hasAttribute(key)) script.setAttribute(key, current.getAttribute(key));
    });
    script.defer = true;
    document.head.appendChild(script);
  } catch (_) { /* Older pages remain usable if instrumentation is unavailable. */ }
})();

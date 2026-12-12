/* Presentation only: the SDK owns the report UI, storage and telemetry. */
(function () {
  'use strict';
  try {
    var site = window.OrpheSite;
    if (!site || !site.feedback) return;
    var own = document.querySelector('[data-site-feedback]');
    if (own) {
      // A full-screen canvas leaves no safe floating-button position.
      own.setAttribute('aria-label', site.lang === 'en' ? 'Feedback' : '不具合・要望');
      own.querySelector('small').textContent = site.lang === 'en' ? 'Report' : '報告';
      own.addEventListener('click', function () { site.feedback.open({ kind: 'bug' }); });
      own.addEventListener('keydown', function (event) { event.stopPropagation(); });
    } else site.feedback.show();
  } catch (_) { /* A feedback entry must never prevent a page from starting. */ }
})();

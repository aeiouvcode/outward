// The registration lives in its own file so the page's inline script keeps its CSP hash. The
// worker is network-first for the page, so a new build always lands on the next load.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(() => { window.__swState = 'registered'; },
      e => { window.__swState = 'failed: ' + (e && e.message); });
  });
} else { window.__swState = 'unsupported'; }

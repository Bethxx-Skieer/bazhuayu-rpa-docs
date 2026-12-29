// Match the Wiki iframe's height to its document, including after SPA navigation.
(() => {
  const wiki = 'https://rpa-docs.bazhuayu.com';
  const selector = '.rpa-reader iframe';
  function isWikiArticle(value) {
    try {
      const url = new URL(value);
      return url.origin === 'https://rpa-docs.bazhuayu.com' &&
        /^\/(?:[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]+)*\/)?flow-packages\/[^/]+\/[^/]+$/.test(url.pathname);
    } catch { return false; }
  }
  function isArticle(frame) {
    return frame && isWikiArticle(frame.src);
  }
  function measure() {
    document.querySelectorAll(selector).forEach(frame => {
      if (isArticle(frame)) frame.contentWindow?.postMessage({type:'rpa:measure'}, wiki);
    });
  }
  window.addEventListener('message', e => {
    if (e.origin !== wiki || e.data?.type !== 'rpa:height') return;
    const {height, path} = e.data;
    if (!Number.isFinite(height) || height < 24 || height > 200000) return;
    const frame = [...document.querySelectorAll(selector)].find(el => el.contentWindow === e.source);
    if (!isArticle(frame) || new URL(frame.src).pathname !== path) return;
    frame.style.height = Math.ceil(height) + 'px';
    frame.dataset.measured = 'true';
  });
  document.addEventListener('load', e => {
    if (e.target.matches?.(selector)) measure();
  }, true);
  window.addEventListener('mintlify:navigate', () => requestAnimationFrame(measure));
  measure();
})();

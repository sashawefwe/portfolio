(() => {
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const pages = new Set(['index.html', 'pinterest.html', 'orbita.html']);
  const directory = new URL('.', location.href);
  const storageKey = 'portfolio-transition-target';
  let entering = false;
  let leaving = false;
  let curtain;

  try {
    entering = sessionStorage.getItem(storageKey) === location.href;
    sessionStorage.removeItem(storageKey);
  } catch {
    return;
  }

  if (entering && !reducedMotion.matches) root.classList.add('page-transition-pending');

  function runCurtain(reveal) {
    curtain = document.createElement('div');
    curtain.className = 'page-transition-curtain';
    curtain.setAttribute('aria-hidden', 'true');
    document.body.append(curtain);
    const animations = Array.from({ length: 15 }, (_, index) => {
      const strip = document.createElement('span');
      curtain.append(strip);
      return strip.animate(reveal ? [
        { transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }
      ] : [
        { transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }
      ], { duration: 240, delay: index * 20, easing: 'ease-in-out', fill: 'both' });
    });
    return Promise.all(animations.map(animation => animation.finished));
  }

  if (root.classList.contains('page-transition-pending')) {
    document.addEventListener('DOMContentLoaded', async () => {
      // Resolve fonts after the browser has laid out the destination page.
      document.body.getBoundingClientRect();
      let timeout;
      await Promise.race([
        document.fonts?.ready,
        new Promise(resolve => { timeout = setTimeout(resolve, 1800); })
      ]);
      clearTimeout(timeout);
      if (reducedMotion.matches) {
        root.classList.remove('page-transition-pending');
        return;
      }
      const reveal = runCurtain(true);
      root.classList.remove('page-transition-pending');
      await reveal;
      curtain.remove();
    }, { once: true });
  }

  document.addEventListener('click', async event => {
    if (event.defaultPrevented || event.button !== 0 || reducedMotion.matches ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const destination = new URL(link.href);
    if (destination.origin !== location.origin ||
        new URL('.', destination).href !== directory.href ||
        !pages.has(destination.pathname.split('/').pop() || 'index.html') ||
        destination.hash ||
        destination.pathname === location.pathname) return;

    event.preventDefault();
    if (leaving) return;
    leaving = true;
    await runCurtain(false);
    sessionStorage.setItem(storageKey, destination.href);
    location.assign(destination.href);
  });

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    curtain?.remove();
    leaving = false;
  });
})();

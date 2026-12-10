/* Enish Menu Enhancements
   - Active tab highlighting (header + footer) kept in view on small screens
   - Compact header once the page scrolls
   - Endless menu: the next category loads below as you reach the end
   - Gentle fade-in of menu rows
*/
(function () {
  const PAGE_SEQUENCE = ['index.html', 'classic.html', 'spirits.html', 'whisky.html', 'wine.html', 'beer.html', 'misc.html'];
  const currentFile = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const loadedPages = new Set([currentFile]);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // A refresh on any page other than index.html starts the menu from the top.
  try {
    const navEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const isReload = navEntry ? navEntry.type === 'reload' : (performance.navigation && performance.navigation.type === 1);
    if (isReload && !/index\.html?$/.test(currentFile) && currentFile !== '') {
      location.replace('index.html');
    }
  } catch (_) { /* ignore */ }

  const qs = (sel, ctx = document) => ctx.querySelector(sel);
  const qsa = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function navs() {
    return [qs('.site-header .menu-nav'), qs('footer .menu-nav')].filter(Boolean);
  }

  function centerActive(nav, smooth) {
    const active = nav && nav.querySelector('a.active');
    if (!active || nav.scrollWidth <= nav.clientWidth) return;
    const left = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  }

  function setActive(pageFile, smooth) {
    navs().forEach(nav => {
      qsa('a', nav).forEach(a => {
        const on = (a.getAttribute('href') || '').toLowerCase() === pageFile;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    });
    centerActive(qs('.site-header .menu-nav'), smooth);
  }

  function initHeader() {
    const header = qs('.site-header');
    if (!header) return;
    const setHeight = () => document.documentElement.style.setProperty('--header-h', header.getBoundingClientRect().height + 'px');
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 24);
    onScroll();
    setHeight();
    document.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => { setHeight(); centerActive(qs('.site-header .menu-nav')); }, { passive: true });

    // Logo: on the first page scroll back to the top instead of reloading
    const brand = qs('.brand');
    if (brand && currentFile === 'index.html') {
      brand.addEventListener('click', e => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    }

    const back = qs('.back-to-top');
    if (back) back.addEventListener('click', e => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  function initReveal(root) {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    const items = qsa('.menu-item, .misc-item', root || document);
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
    items.forEach(it => { it.classList.add('reveal'); io.observe(it); });
  }

  /* ---------- Endless menu ---------- */
  function nextPage(file) {
    const idx = PAGE_SEQUENCE.indexOf(file);
    return idx === -1 ? null : (PAGE_SEQUENCE[idx + 1] || null);
  }

  function initSequential() {
    const main = qs('main');
    if (!main || !('IntersectionObserver' in window)) return;
    main.dataset.page = currentFile;
    if (!nextPage(currentFile)) return;

    const sentinel = document.createElement('div');
    sentinel.id = 'page-end-sentinel';
    sentinel.style.height = '1px';
    main.insertAdjacentElement('afterend', sentinel);

    const sectionObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.target.dataset.page) setActive(entry.target.dataset.page, true);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sectionObserver.observe(main);

    let loading = false;
    const loader = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) loadNext();
    }, { rootMargin: '0px 0px 600px 0px' });
    loader.observe(sentinel);

    function lastLoaded() {
      let last = currentFile;
      PAGE_SEQUENCE.forEach(p => { if (loadedPages.has(p)) last = p; });
      return last;
    }

    function loadNext() {
      if (loading) return;
      const nxt = nextPage(lastLoaded());
      if (!nxt || loadedPages.has(nxt)) { finish(); return; }
      loading = true;
      fetch(nxt, { cache: 'no-store' })
        .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(html => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const m = doc.querySelector('main');
          if (!m) throw new Error('no main');
          const chunk = document.createElement('section');
          chunk.className = 'page-chunk';
          chunk.dataset.page = nxt;
          const hero = doc.querySelector('.page-hero');
          if (hero) {
            const h = document.importNode(hero, true);
            const title = h.querySelector('h1');
            if (title) {
              const h2 = document.createElement('h2');
              h2.className = title.className;
              h2.innerHTML = title.innerHTML;
              title.replaceWith(h2);
            }
            chunk.appendChild(h);
          }
          Array.from(m.children).forEach(ch => chunk.appendChild(document.importNode(ch, true)));
          sentinel.parentNode.insertBefore(chunk, sentinel);
          loadedPages.add(nxt);
          sectionObserver.observe(chunk);
          initReveal(chunk);
        })
        .catch(() => { loadedPages.add(nxt); })
        .finally(() => {
          loading = false;
          if (!nextPage(lastLoaded())) { finish(); return; }
          // re-check in case the sentinel is still on screen
          loader.unobserve(sentinel);
          loader.observe(sentinel);
        });
    }

    function finish() { loader.disconnect(); sentinel.remove(); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initHeader();
    setActive(currentFile, false);
    initReveal();
    initSequential();
  });
})();

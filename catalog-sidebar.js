// Mintlify owns the navigation. Mount the live tree only at the catalog page link.
(() => {
  const endpoint = '/api/officialSite/flows/packageStore/helpCenterCatalog';
  const base = location.pathname.startsWith('/helpcenter/') ? '/helpcenter' : '';
  const path = base + '/custom-commands/catalog';
  const anchor = ':is(#navigation-items, #mobile-nav, [data-sidebar-section="items"]) li > a[href="' + path + '"]';
  const opened = new Set();
  let packages = [];
  let loading = false;
  let warning = '';
  let revision = 0;
  let activeUrl = '';

  function element(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function isWikiCommand(command) {
    try {
      const url = new URL(command.helpUrl);
      return command.symbol && command.name && url.origin === 'https://rpa-docs.bazhuayu.com' &&
        /^\/(?:zh-CN\/)?flow-packages\/[^/]+\/[^/]+$/.test(url.pathname);
    } catch {
      return false;
    }
  }

  function urlFor(pkg, command) {
    return path + '?' + new URLSearchParams({ packageKey: pkg.key, symbol: command.symbol });
  }

  function selected() {
    if (location.pathname !== path) return {};
    const query = new URLSearchParams(location.search);
    const pkg = query.has('packageKey') ? packages.find(p => p.key === query.get('packageKey')) : packages[0];
    const command = query.has('symbol') ? pkg?.commands.find(c => c.symbol === query.get('symbol')) : pkg?.commands[0];
    return { pkg, command };
  }

  function navigate(event) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.currentTarget.getAttribute('href');
    document.querySelector('#mobile-nav button[aria-label="Close navigation"]')?.click();
    if (location.pathname !== path) {
      if (window.mintlify?.navigate) window.mintlify.navigate(next);
      else location.assign(next);
      return;
    }
    if (next !== location.pathname + location.search) history.pushState(history.state, '', next);
    update();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderTree(host) {
    const tree = element('ul', 'rpa-tree');
    tree.dataset.revision = String(revision);
    if (warning) {
      const retry = element('button', 'rpa-retry', warning + ' · 重试');
      retry.type = 'button';
      retry.onclick = load;
      const row = document.createElement('li');
      row.append(retry);
      tree.append(row);
    } else if (!packages.length) {
      tree.append(element('li', 'rpa-hint', revision ? '暂无上架指令' : '正在加载…'));
    }

    for (const pkg of packages) {
      const item = element('li', 'rpa-package');
      const button = element('button', 'rpa-row rpa-trigger', pkg.name);
      const list = element('ul', 'rpa-children');
      function expand(open) {
        button.setAttribute('aria-expanded', String(open));
        list.hidden = !open;
        if (open) opened.add(pkg.key);
        else opened.delete(pkg.key);
        if (!open || list.childElementCount) return;
        for (const command of pkg.commands) {
          const row = document.createElement('li');
          const link = element('a', 'rpa-row rpa-link', command.name);
          link.href = urlFor(pkg, command);
          if (link.getAttribute('href') === activeUrl) link.setAttribute('aria-current', 'page');
          link.addEventListener('click', navigate);
          row.append(link);
          list.append(row);
        }
      }
      button.type = 'button';
      button.onclick = () => expand(list.hidden);
      expand(opened.has(pkg.key));
      item.dataset.key = pkg.key;
      item.append(button, list);
      tree.append(item);
    }

    const old = host.querySelector(':scope > .rpa-tree');
    if (old) old.replaceWith(tree);
    else host.append(tree);
    host.classList.add('rpa-mounted');
  }

  function renderArticle(outlet, command) {
    const label = command?.name || '指令目录';
    const title = label + ' - 八爪鱼RPA';
    if (document.title !== title) document.title = title;
    const crumb = document.querySelector('#navbar button.lg\\:hidden .truncate');
    if (crumb && crumb.textContent !== label) crumb.textContent = label;
    if (!command) {
      const message = warning || (!revision ? '正在加载指令目录…' :
        packages.length ? '该指令不在当前上架列表，请从目录重新选择。' : '暂无上架指令。');
      if (outlet.textContent !== message) outlet.textContent = message;
      return;
    }
    const current = outlet.querySelector('iframe');
    if (current?.src === command.helpUrl) {
      if (current.title !== command.name) current.title = command.name;
      return;
    }
    const frame = document.createElement('iframe');
    frame.title = command.name;
    frame.referrerPolicy = 'no-referrer';
    frame.width = '100%';
    frame.height = '760';
    frame.src = command.helpUrl;
    outlet.replaceChildren(frame);
  }

  function update() {
    const entries = document.querySelectorAll(anchor);
    const outlet = location.pathname === path && document.getElementById('rpa-article');
    if (!entries.length && !outlet) return;
    if (!revision && !loading) load();

    const { pkg, command } = selected();
    const next = command ? urlFor(pkg, command) : '';
    const changed = activeUrl !== next;
    activeUrl = next;
    if (changed && command) opened.add(pkg.key);
    for (const entry of entries) {
      const host = entry.parentElement;
      const tree = host.querySelector(':scope > .rpa-tree');
      if (!tree || tree.dataset.revision !== String(revision)) {
        renderTree(host);
      } else if (changed) {
        tree.querySelector('[aria-current]')?.removeAttribute('aria-current');
        if (!command) continue;
        const group = tree.querySelector('[data-key="' + CSS.escape(pkg.key) + '"]');
        const button = group?.querySelector('button');
        if (button?.getAttribute('aria-expanded') === 'false') button.click();
        group?.querySelector('a[href="' + next + '"]')?.setAttribute('aria-current', 'page');
      } else {
        continue;
      }
      // The native page link points to the entire tree. Reveal the actual selected row.
      const active = host.querySelector('.rpa-link[aria-current]');
      if (active) requestAnimationFrame(() => active.scrollIntoView({ block: 'nearest', container: 'nearest' }));
    }
    if (outlet) renderArticle(outlet, command);
  }

  async function load() {
    if (loading || document.hidden || (location.pathname !== path && !document.querySelector(anchor))) return;
    loading = true;
    try {
      const response = await fetch(endpoint, {
        credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(13000)
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const next = data.packages.map(pkg => ({
        key: pkg.key, name: pkg.name, commands: pkg.commands.filter(isWikiCommand)
      })).filter(pkg => pkg.commands.length);
      if (!revision || warning || JSON.stringify(next) !== JSON.stringify(packages)) revision++;
      packages = next;
      warning = '';
    } catch {
      // Keep the last successful response available during transient outages.
      if (!warning) revision++;
      warning = packages.length ? '目录刷新失败' : '目录服务暂不可用';
    } finally {
      loading = false;
      update();
    }
  }

  // The sidebar is remounted on navigation and when the mobile drawer opens.
  let pending;
  function schedule() {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = null;
      update();
    });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('mintlify:navigate', schedule);
  window.addEventListener('popstate', schedule);
  window.addEventListener('focus', load);
  document.addEventListener('visibilitychange', load);
  setInterval(load, 30000);
  update();
})();

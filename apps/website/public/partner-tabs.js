(() => {
  const tabs = Array.from(document.querySelectorAll('.partner-tabs [role="tab"]'));
  const frame = document.querySelector('#partner-affiliate iframe');
  const merchantInfo = document.querySelectorAll('[data-merchant-info]');
  const merchantCTA = document.querySelector('.merchant-nav .nav-cta');
  let resizeObserver;

  frame.addEventListener('load', () => {
    resizeObserver?.disconnect();
    const form = frame.contentDocument?.querySelector('.partner-form-only');
    if (!form) return;
    resizeObserver = new ResizeObserver(() => {
      const height = Math.ceil(form.getBoundingClientRect().height);
      if (height > 0) frame.style.height = `${height}px`;
    });
    resizeObserver.observe(form);
  });

  function select(tab, updateURL = false) {
    const affiliate = tab.id === 'partner-affiliate-tab';
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
    merchantInfo.forEach(section => { section.hidden = affiliate; });
    merchantCTA.href = affiliate ? '#partner-affiliate' : '#merchant-registration';
    merchantCTA.textContent = affiliate ? 'Daftar Affiliate' : 'Daftar jadi merchant';
    if (affiliate && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
    if (updateURL) {
      const url = new URL(location.href);
      if (affiliate) url.searchParams.set('tab', 'affiliate');
      else url.searchParams.delete('tab');
      url.hash = '';
      history.pushState(null, '', url);
    }
  }

  function syncURL() {
    select(tabs[new URLSearchParams(location.search).get('tab') === 'affiliate' ? 1 : 0]);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab, tab.getAttribute('aria-selected') !== 'true'));
    tab.addEventListener('keydown', event => {
      const target = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      tabs[target].focus();
      tabs[target].click();
    });
  });
  addEventListener('popstate', syncURL);
  syncURL();
})();

(()=>{
  const root=document.getElementById('experiences');
  if(!root)return;
  const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const m=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
  const safeImage=value=>{try{const url=new URL(value,location.origin);return url.protocol==='https:'||url.origin===location.origin?url.href:''}catch{return ''}};
  const regionFor=city=>{
    const place=String(city||'').trim().toLowerCase();
    if(!place||/lokasi menyusul|belum ditentukan|menyusul/.test(place))return '';
    if(/bali|gianyar|sukawati|nusa dua/.test(place))return 'Bali';
    if(/jakarta|pik/.test(place))return 'Jakarta';
    if(/jawa barat|bandung|bekasi|pangalengan/.test(place))return 'Jawa Barat';
    if(/jawa timur|sidoarjo|mojokerto|surabaya|pacet/.test(place))return 'Jawa Timur';
    if(/jawa tengah|dieng|wonosobo|yogyakarta|jogja/.test(place))return 'Jawa Tengah';
    if(/sulawesi|makassar|gowa|palopo|malino/.test(place))return 'Sulawesi';
    if(/sumatera|pekanbaru|riau|harau|lima puluh kota/.test(place))return 'Sumatera';
    return String(city || '').split(',')[0].trim();
  };
  const filterBar = document.getElementById('destinationFilters');
  const prev = document.getElementById('experiencePrev');
  const next = document.getElementById('experienceNext');
  const count = document.getElementById('experienceCount');
  const dots = document.getElementById('experienceDots');
  const en = () => document.documentElement.lang === 'en';
  const cityRegions = new Map();
  let destinations = [], configured = [], selected = '', active = 0, visible = [], state = 'loading';
  let start, suppressClickUntil = 0;
  const region = d => cityRegions.get(String(d.city || '').trim().toLowerCase()) || regionFor(d.city);
  function card(d) {
    const prices = (d.tickets || []).map(t => t.promoPrice > 0 && t.promoPrice < t.price ? t.promoPrice : t.price).filter(p => Number.isFinite(p) && p > 0);
    const image = d.coverImage ? safeImage(d.coverImage) : '';
    const address = d.address || d.city || '';
    return `<a class="gondola-card" href="/destination/${encodeURIComponent(d.slug)}/" draggable="false"><div class="gondola-card-photo">${image ? `<img src="${e(image)}" alt="" decoding="async" draggable="false">` : ''}${d.city ? `<span>${e(d.city)}</span>` : ''}</div><div class="gondola-card-body"><h3>${e(d.name)}</h3>${address ? `<div class="gondola-address" title="${e(address)}">⌖ ${e(address)}</div>` : ''}<div class="gondola-card-bottom"><div>${prices.length ? `<small>${en() ? 'From' : 'Mulai dari'}</small><strong>${m(Math.min(...prices))}</strong>` : `<small>${en() ? 'Pricing coming soon' : 'Harga segera hadir'}</small>`}</div><b>${en() ? 'View tickets' : 'Lihat tiket'} →</b></div></div></a>`;
  }
  function update(index) {
    const n = visible.length;
    if (n) active = (index + n) % n;
    [...root.querySelectorAll('.gondola-card')].forEach((el,i) => {
      const x = (i - active + n + Math.floor(n/2)) % n - Math.floor(n/2);
      const depth = Math.abs(x);
      el.style.setProperty('--x', x);
      el.style.setProperty('--depth', depth);
      el.style.setProperty('--scale', depth === 0 ? 1 : depth === 1 ? .87 : .74);
      el.style.setProperty('--layer', 6 - depth);
      el.setAttribute('aria-hidden', String(depth > 2));
      el.tabIndex = depth === 0 ? 0 : -1;
    });
    [...dots.children].forEach((dot,i) => dot.setAttribute('aria-current', String(active === i)));
    count.textContent = n ? `${active + 1} / ${n}: ${visible[active].name}` : '';
    prev.disabled = next.disabled = n <= 1;
  }
  function filters() {
    const used = new Set(destinations.map(region).filter(Boolean));
    const names = [...configured.filter(name => used.delete(name)), ...[...used].sort((a,b) => a.localeCompare(b,'id'))];
    filterBar.setAttribute('aria-label',en() ? 'Filter by region' : 'Filter wilayah');
    filterBar.innerHTML = ['', ...names].map(name => `<button type="button" data-region="${e(name)}" aria-pressed="${name === selected}">${e(name || (en() ? 'All destinations' : 'Semua destinasi'))}</button>`).join('');
  }
  function render() {
    visible = destinations.filter(d => !selected || region(d) === selected).slice(0,12);
    if (active >= visible.length) active = 0;
    const message = state === 'loading' ? (en() ? 'Loading destinations…' : 'Memuat rekomendasi…') : state === 'error' ? (en() ? 'Destinations could not load. Try Explore.' : 'Rekomendasi belum bisa dimuat. Coba buka Destinasi.') : (en() ? 'New destinations are coming soon.' : 'Destinasi baru sedang disiapkan.');
    root.innerHTML = visible.length ? visible.map(card).join('') : `<p class="section-sub loading-note">${message}</p>`;
    dots.innerHTML = visible.length > 1 ? visible.map((d,i) => `<button type="button" data-index="${i}" aria-label="${e(d.name)}"></button>`).join('') : '';
    prev.setAttribute('aria-label',en() ? 'Previous destination' : 'Destinasi sebelumnya');
    next.setAttribute('aria-label',en() ? 'Next destination' : 'Destinasi berikutnya');
    if (destinations.length) filters();
    update(active);
  }
  prev.addEventListener('click',() => update(active-1));
  next.addEventListener('click',() => update(active+1));
  dots.addEventListener('click',event => {
    const button = event.target.closest('button[data-index]');
    if (button) update(Number(button.dataset.index));
  });
  filterBar.addEventListener('click',event => {
    const button = event.target.closest('button[data-region]');
    if (!button) return;
    selected = button.dataset.region;
    active = 0;
    render();
    [...filterBar.children].find(item => item.dataset.region === selected)?.focus({preventScroll:true});
  });
  root.addEventListener('keydown',event => {
    if (visible.length < 2 || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    update(active + (event.key === 'ArrowRight' ? 1 : -1));
    root.querySelector('.gondola-card[tabindex="0"]')?.focus({preventScroll:true});
  });
  root.addEventListener('pointerdown',event => { start = {x:event.clientX,y:event.clientY,id:event.pointerId}; });
  root.addEventListener('pointercancel',() => {start = null;});
  root.addEventListener('pointerup',event => {
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX-start.x, dy = event.clientY-start.y;
    start = null;
    if (visible.length > 1 && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
      suppressClickUntil = performance.now()+400;
      update(active+(dx < 0 ? 1 : -1));
    }
  });
  root.addEventListener('click',event => {
    if (performance.now() < suppressClickUntil) { event.preventDefault(); suppressClickUntil = 0; }
  });
  document.addEventListener('home-language',render);
  Promise.all([
    fetch('/api/destinations',{cache:'no-store'}).then(r => {if (!r.ok) throw Error(); return r.json();}),
    fetch('/api/destination-regions',{cache:'no-store'}).then(r => r.ok ? r.json() : {}).catch(() => ({}))
  ]).then(([data,config]) => {
    if (Array.isArray(config.regions)) {
      configured = config.regions.map(r => r.name);
      for (const r of config.regions) for (const city of r.cities || []) cityRegions.set(String(city).trim().toLowerCase(),r.name);
    }
    const ranking = ['asia-heritage','bali-taman-sari-water-sport','citraharmony-waterpark','dieng-jeep-explorer','gswing-driving-range','kampuang-sarosah','keramas-park','motion-studio-asia-pik'];
    const list = Array.isArray(data.destinations) ? data.destinations : [];
    const bySlug = new Map(list.map(d => [d.slug,d]));
    destinations = [...ranking.map(slug => bySlug.get(slug)).filter(Boolean), ...list.filter(d => !ranking.includes(d.slug))];
    state = 'ready';
    render();
  }).catch(() => {state = 'error'; render();});
})();

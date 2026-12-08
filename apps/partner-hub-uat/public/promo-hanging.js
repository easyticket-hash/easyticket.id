(() => {
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const hint = document.querySelector('.promo-flip-hint');
  if (hover.matches && hint) hint.textContent = 'Arahkan kursor atau balik kartu untuk lihat detail';

  for (const card of document.querySelectorAll('.promo-pass')) {
    const button = card.querySelector('.promo-pass-toggle');
    const front = card.querySelector('.promo-pass-front');
    const back = card.querySelector('.promo-pass-back');
    let pinned = false;
    let hovered = false;
    function showDetail(open) {
      card.classList.toggle('is-flipped', open);
      button.setAttribute('aria-expanded', String(open));
      front.inert = open;
      back.inert = !open;
    }
    showDetail(false);
    card.addEventListener('pointerenter', event => {
      if (!hover.matches || event.pointerType !== 'mouse') return;
      hovered = true;
      showDetail(true);
    });
    card.addEventListener('pointerleave', () => {
      hovered = false;
      if (!pinned && !back.contains(document.activeElement)) showDetail(false);
    });
    card.addEventListener('focusout', event => {
      if (!card.contains(event.relatedTarget) && !pinned && !hovered) showDetail(false);
    });
    button.addEventListener('click', () => {
      pinned = button.getAttribute('aria-expanded') !== 'true';
      showDetail(pinned);
    });
    card.addEventListener('click', event => {
      if (event.target.closest('.promo-pass-front')) {
        pinned = true;
        showDetail(true);
      }
    });
    card.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !card.classList.contains('is-flipped')) return;
      pinned = false;
      button.focus();
      showDetail(false);
    });
  }
  document.documentElement.classList.add('promo-flip-ready');
})();

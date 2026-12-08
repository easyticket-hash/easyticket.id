(() => {
  const intro = document.getElementById('ticketIntro');
  const hero = document.getElementById('heroCarousel');
  const replay = document.getElementById('gondolaReplay');
  const motion = document.getElementById('gondolaMotion');
  const scene = document.getElementById('gondolaScene');
  const sound = document.getElementById('introSound');
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  let audio;
  const skip = document.getElementById('introSkip');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const background = [...document.querySelectorAll('body > header, body > main, body > footer')];
  let timer, finish, previousFocus, currentScene = 0;
  function close() {
    clearTimeout(timer);
    clearTimeout(finish);
    intro.hidden = true;
    intro.classList.remove('tearing');
    document.body.classList.remove('intro-open');
    background.forEach(el => { el.inert = false; });
    if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
  }
  function enableSound() {
    if (!AudioEngine) return;
    try {
      audio ||= new AudioEngine();
      return audio.resume().catch(() => {});
    } catch { /* The visual transition works without audio. */ }
  }
  function playTear() {
    if (audio?.state !== 'running') return;
    const duration = .32;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    let previousNoise = 0;
    for (let i = 0; i < samples.length; i++) {
      const progress = i / samples.length;
      const noise = Math.random() * 2 - 1;
      const fibers = .34 + .66 * Math.pow(Math.abs(Math.sin(progress * 49)), 5);
      const envelope = Math.min(1, progress * 65) * Math.pow(1 - progress, 1.65);
      samples[i] = (noise - previousNoise * .62) * fibers * envelope * .19;
      previousNoise = noise;
    }
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2350;
    filter.Q.value = .65;
    source.buffer = buffer;
    source.connect(filter).connect(audio.destination);
    source.start();
  }
  function tear() {
    if (intro.hidden || intro.classList.contains('tearing')) return;
    clearTimeout(timer);
    intro.classList.add('tearing');
    playTear();
    finish = setTimeout(close, 760);
  }
  function play() {
    if (reduced.matches) return;
    previousFocus = document.activeElement;
    intro.hidden = false;
    document.body.classList.add('intro-open');
    background.forEach(el => { el.inert = true; });
    skip.focus({preventScroll:true});
    sound.hidden = !AudioEngine || audio?.state === 'running';
    timer = setTimeout(tear, sound.hidden ? 1450 : 2300);
  }
  try {
    if (!sessionStorage.getItem('easyticket-intro-seen') && !reduced.matches) {
      sessionStorage.setItem('easyticket-intro-seen', '1');
      play();
    }
  } catch { /* Browsing without storage still works. */ }
  skip.addEventListener('click', close);
  intro.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') {
      event.preventDefault();
      (sound.hidden || document.activeElement === sound ? skip : sound).focus();
    }
  });
  sound.addEventListener('click', async () => {
    await enableSound();
    tear();
  });
  replay.addEventListener('click', () => {
    enableSound();
    play();
  });
  const slides = [...hero.querySelectorAll('.gondola-panorama')];
  scene.hidden = slides.length < 2;
  scene.addEventListener('click', () => {
    slides[currentScene].hidden = true;
    currentScene = (currentScene + 1) % slides.length;
    slides[currentScene].hidden = false;
  });
  function labels() {
    const en = document.documentElement.lang === 'en';
    const paused = motion.getAttribute('aria-pressed') === 'true';
    replay.textContent = en ? 'Replay intro' : 'Putar pembuka';
    skip.textContent = en ? 'Skip intro →' : 'Lewati pembuka →';
    scene.textContent = en ? 'Next view' : 'Pemandangan berikutnya';
    motion.textContent = paused ? (en ? 'Resume motion' : 'Lanjutkan gerak') : (en ? 'Pause motion' : 'Jeda gerak');
    document.getElementById('gondolaSearchButton').textContent = en ? 'Find tickets →' : 'Cari tiket →';
    sound.textContent = en ? 'Enable sound' : 'Aktifkan suara';
    document.getElementById('gondolaDateLabel').textContent = en ? 'Visit date' : 'Tanggal kunjungan';
    const search = document.getElementById('searchInput');
    search.placeholder = en ? 'Search places or activities' : 'Cari destinasi atau lokasi';
    search.setAttribute('aria-label', search.placeholder);
    hero.querySelector('input[type=date]').setAttribute('aria-label', en ? 'Visit date' : 'Tanggal kunjungan');
  }
  motion.addEventListener('click', () => {
    const paused = hero.classList.toggle('gondola-paused');
    motion.setAttribute('aria-pressed', String(paused));
    labels();
  });
  document.addEventListener('home-language', labels);
  labels();
  if (reduced.matches) { replay.hidden = true; motion.hidden = true; }
})();

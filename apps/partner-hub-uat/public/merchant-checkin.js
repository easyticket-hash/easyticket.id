(() => {
  const result = document.getElementById('result'), video = document.getElementById('scannerVideo');
  const form = document.getElementById('checkinForm'); let scanner = null, busy = false;
  const report = (text, type = '') => { result.textContent = text; result.className = 'result ' + type; };
  async function api(path, method = 'GET', body) {
    const response = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    if (response.status === 401) { location.replace('/merchant/dashboard/?role=checkin'); throw Error('Silakan masuk kembali.'); }
    const data = await response.json(); if (!response.ok) throw Error(data.error || 'Permintaan belum berhasil.'); return data;
  }
  function stopCamera() { scanner?.stop(); video.hidden = true; document.getElementById('stopCamera').hidden = true; document.getElementById('startCamera').hidden = false; }
  async function load() {
    try {
      const data = await api('/api/merchant/checkin');
      document.getElementById('welcome').textContent = 'Halo, ' + data.actorName;
      document.getElementById('identity').textContent = data.merchantName + ' · ' + (data.role === 'admin' ? 'Admin Merchant' : 'Petugas Check-in');
      document.getElementById('operations').hidden = data.mustChangePassword;
      document.getElementById('requiredPassword').hidden = !data.mustChangePassword;
      if (data.mustChangePassword) document.getElementById('securityDetails').open = true;
      const places = document.getElementById('assignedPlaces'); places.replaceChildren();
      data.destinations.forEach(place => { const span = document.createElement('span'); span.className = 'place'; span.textContent = place.name; places.append(span); });
      if (!data.destinations.length) places.textContent = 'Belum ada destinasi penugasan. Hubungi Admin Merchant.';
      const history = document.getElementById('history'); history.replaceChildren();
      data.history.forEach(item => {
        const row = document.createElement('div'), title = document.createElement('b'), detail = document.createElement('small'); row.className = 'row';
        title.textContent = item.buyerName + ' · ' + item.destinationName;
        detail.textContent = item.orderCode + ' · ' + new Date(item.checkedInAt).toLocaleString('id-ID') + ' · ' + item.checkedInBy + (item.simulated ? ' · SIMULASI' : '');
        row.append(title, detail); history.append(row);
      });
      if (!data.history.length) history.textContent = 'Belum ada check-in yang ditampilkan hari ini.';
    } catch (error) { report(error.message, 'error'); }
  }
  document.getElementById('startCamera').onclick = async () => {
    if (!window.QrScanner) return report('Scanner belum tersedia. Gunakan input kode manual.', 'error');
    try {
      window.QrScanner.WORKER_PATH = '/qr-scanner-worker.min.js'; scanner?.stop();
      scanner ??= new window.QrScanner(video, value => { if (busy) return; form.elements.code.value = typeof value === 'string' ? value : value.data; stopCamera(); form.requestSubmit(); }, { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true });
      video.hidden = false; video.style.minHeight = '180px'; await scanner.start(); document.getElementById('startCamera').hidden = true; document.getElementById('stopCamera').hidden = false; report('Arahkan kamera ke QR tiket pengunjung.');
    } catch { stopCamera(); report('Kamera belum dapat dibuka. Periksa izin kamera atau masukkan kode tiket manual.', 'error'); }
  };
  document.getElementById('checkinQrPhoto').onchange = async event => {
    const input=event.currentTarget, file=input.files[0];
    if(!file||busy)return;
    try{
      stopCamera();
      const result=await window.QrScanner.scanImage(file,{returnDetailedScanResult:true});
      form.elements.code.value=result.data;
      form.requestSubmit();
    }catch{report('QR tidak terbaca. Coba foto ulang atau masukkan kode tiket.','error');}
    finally{input.value='';}
  };
  document.getElementById('stopCamera').onclick = stopCamera;
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
  form.onsubmit = async event => {
    event.preventDefault(); if (busy) return; busy = true; const button = form.querySelector('button'); button.disabled = true; report('Memvalidasi tiket…');
    try { const data = await api('/api/merchant/checkin', 'POST', { code: form.elements.code.value.trim() }); form.reset(); report((data.simulated ? 'SIMULASI · ' : '') + 'Check-in valid · ' + data.buyerName + ' · ' + data.destinationName + ' · ' + data.orderCode, 'ok'); await load(); }
    catch (error) { report(error.message, 'error'); form.elements.code.focus(); form.elements.code.select(); } finally { busy = false; button.disabled = false; }
  };
  document.getElementById('refresh').onclick = load;
  document.getElementById('logout').onclick = async () => { stopCamera(); try { await api('/api/merchant/auth', 'DELETE'); location.replace('/merchant/dashboard/?role=checkin'); } catch (error) { report(error.message, 'error'); } };
  document.getElementById('passwordForm').onsubmit = async event => {
    event.preventDefault(); const target = event.currentTarget, button = target.querySelector('button'), message = document.getElementById('passwordMessage'); button.disabled = true;
    try { const data = await api('/api/merchant/auth', 'PUT', { currentPassword: target.elements.currentPassword.value, newPassword: target.elements.newPassword.value }); target.reset(); message.textContent = data.message; await load(); }
    catch (error) { message.textContent = error.message; } finally { button.disabled = false; }
  };
  load();
})();

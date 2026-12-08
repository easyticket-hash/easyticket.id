(() => {
  const form = document.getElementById('staffCreateForm'); if (!form) return;
  const list = document.getElementById('staffList'), notice = document.getElementById('staffNotice');
  const editor = document.getElementById('staffEditor'), editForm = document.getElementById('staffEditForm');
  let state = { staff: [], destinations: [], history: [] }, working = false;
  const message = text => { notice.textContent = text; };
  const node = (tag, text, className) => { const el = document.createElement(tag); if (text) el.textContent = text; if (className) el.className = className; return el; };
  function choices(target, selected = []) {
    target.replaceChildren();
    if (!state.destinations.length) { target.textContent = 'Belum ada destinasi. Hubungi EasyTicket untuk menetapkan destinasi bisnis Anda.'; return; }
    state.destinations.forEach(place => {
      const label = node('label'), checkbox = document.createElement('input');
      checkbox.type = 'checkbox'; checkbox.name = 'destinationIds'; checkbox.value = place.id; checkbox.checked = selected.includes(place.id);
      label.append(checkbox, node('span', place.name)); target.append(label);
    });
  }
  async function request(method, body) {
    const response = await fetch('/api/merchant/staff', { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const result = await response.json(); if (!response.ok) throw Error(result.error || 'Permintaan belum berhasil.'); return result;
  }
  function actionButton(text, run) { const button = node('button', text, 'btn light'); button.type = 'button'; button.onclick = run; return button; }
  function render() {
    const scope = document.getElementById('staffDestinationChoices');
    scope.textContent = state.destinations.length
      ? 'Otomatis mengikuti destinasi bisnis Anda: ' + state.destinations.map(d=>d.name).join(', ')
      : 'Otomatis mengikuti merchant ini. Belum ada destinasi yang terhubung; akun petugas dapat dibuat, tetapi check-in baru tersedia setelah destinasi ditautkan oleh Super Admin.';
    list.replaceChildren();
    if (!state.staff.length) list.textContent = 'Belum ada petugas. Buat akun pertama melalui form di samping.';
    state.staff.forEach(staff => {
      const row = node('div', '', 'row'); row.append(node('b', staff.fullName), node('small', staff.email));
      row.append(node('small', (staff.status === 'active' ? 'Aktif' : 'Nonaktif') + (staff.mustChangePassword ? ' · Wajib ganti kata sandi awal' : '')));
      row.append(node('small', (staff.destinationScope === 'merchant' ? 'Otomatis mengikuti merchant: ' : 'Destinasi: ') + state.destinations.filter(d => staff.destinationIds.includes(d.id)).map(d => d.name).join(', ')));
      const actions = node('div', '', 'staff-actions');
      actions.append(actionButton(staff.status === 'active' ? 'Nonaktifkan' : 'Aktifkan', async () => {
        if (working) return; working = true;
        try { const result = await request('PATCH', { id: staff.id, action: 'status', status: staff.status === 'active' ? 'inactive' : 'active' }); message(result.message); await load(); }
        catch (error) { message(error.message); } finally { working = false; }
      }));
      for (const [action, title] of [['destinations', 'Ubah destinasi'], ['resetPassword', 'Reset kata sandi']]) {
        if (action === 'destinations' && staff.destinationScope === 'merchant') continue;
        actions.append(actionButton(title, () => {
          editForm.reset(); editForm.elements.id.value = staff.id; editForm.elements.action.value = action;
          document.getElementById('staffEditorTitle').textContent = title + ' · ' + staff.fullName;
          const reset = action === 'resetPassword';
          document.getElementById('staffPasswordLabel').hidden = !reset; editForm.elements.password.required = reset; editForm.elements.password.disabled = !reset;
          document.getElementById('staffEditDestinations').hidden = reset;
          choices(document.getElementById('staffEditChoices'), staff.destinationIds); editor.classList.remove('hidden'); editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }));
      }
      row.append(actions); list.append(row);
    });
    const audit = document.getElementById('staffAudit'); audit.replaceChildren();
    state.history.forEach(item => { const staff = state.staff.find(s => s.id === item.staffId); audit.append(node('p', `${staff?.fullName || 'Petugas'} · ${item.action} · ${new Date(item.createdAt).toLocaleString('id-ID')}`)); });
    if (!state.history.length) audit.textContent = 'Belum ada perubahan akun petugas.';
  }
  async function load() { try { state = await request('GET'); render(); } catch (error) { list.textContent = error.message; } }
  document.addEventListener('merchant-ready', load);
  document.querySelector('[data-tab="staff"]').addEventListener('click', load);
  form.onsubmit = async event => {
    event.preventDefault(); if (working) return;
    working = true; const button = form.querySelector('button'); button.disabled = true;
    try { const result = await request('POST', { fullName: form.elements.fullName.value, email: form.elements.email.value, password: form.elements.password.value }); form.reset(); message(result.message); await load(); }
    catch (error) { message(error.message); } finally { working = false; button.disabled = false; }
  };
  editForm.onsubmit = async event => {
    event.preventDefault(); if (working) return;
    const action = editForm.elements.action.value;
    const destinationIds = [...editForm.querySelectorAll('[name="destinationIds"]:checked')].map(el => Number(el.value));
    if (action === 'destinations' && !destinationIds.length) return message('Pilih minimal satu destinasi.');
    working = true; const button = editForm.querySelector('button'); button.disabled = true;
    try { const result = await request('PATCH', { id: Number(editForm.elements.id.value), action, destinationIds, password: editForm.elements.password.value }); editForm.reset(); editor.classList.add('hidden'); message(result.message); await load(); }
    catch (error) { message(error.message); } finally { working = false; button.disabled = false; }
  };
  document.getElementById('staffCancel').onclick = () => { editForm.reset(); editor.classList.add('hidden'); };
  const role = document.querySelector('#loginForm [name="role"]'); if (new URLSearchParams(location.search).get('role') === 'checkin') role.value = 'checkin';
})();

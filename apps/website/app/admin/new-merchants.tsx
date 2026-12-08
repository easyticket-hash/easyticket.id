'use client';

import { useState, type FormEvent } from 'react';
import './destination-manager.css';

type Merchant = {
  id: number;
  businessName: string;
  contactName: string | null;
  email: string;
  status: string;
  accountReady: number;
};
type Props = {
  data: { merchants: Merchant[]; destinations: { merchantId: number }[] };
  onAction: (payload: Record<string, unknown>) => Promise<boolean>;
};

const blank = { businessName: '', contactName: '', email: '', whatsapp: '', password: '' };

export function NewMerchants({ data, onAction }: Props) {
  const [form, setForm] = useState(blank);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Merchant | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');

  const search = query.trim().toLowerCase();
  const rows = data.merchants.filter(merchant =>
    [merchant.businessName, merchant.email, merchant.contactName].join(' ').toLowerCase().includes(search),
  );
  const pages = Math.max(1, Math.ceil(rows.length / 6));
  const current = Math.min(page, pages);

  function selectMerchant(merchant: Merchant | null) {
    setSelected(merchant);
    setPassword('');
    setShowPassword(false);
    setMessage('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const account = selected;
    setMessage('');
    setBusy(true);
    try {
      if (account) {
        if (await onAction({ action: 'setMerchantPassword', id: account.id, password })) {
          selectMerchant(null);
          setMessage(`Kata sandi ${account.businessName} berhasil disimpan.`);
        } else {
          setMessage('Kata sandi belum tersimpan. Periksa pesan di atas.');
        }
      } else if (await onAction({ action: 'createMerchant', ...form })) {
        setForm({ ...blank });
        setQuery(form.email);
        setPage(1);
      }
    } catch {
      setMessage('Hasil penyimpanan belum terkonfirmasi. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="platform-grid">
      <section className="platform-card">
        <h3>Tambah akun merchant baru</h3>
        <p className="platform-empty">Untuk akun yang sudah terdaftar, pilih Atur kata sandi di daftar akun.</p>
        <form className="platform-form" onSubmit={event => {
          event.preventDefault();
          if (selected) return;
          void submit(event);
        }}>
          <label>Nama bisnis<input required maxLength={140} value={form.businessName} onChange={e => setForm({ ...form, businessName: e.target.value })} /></label>
          <label>Nama PIC<input maxLength={120} value={form.contactName} onChange={e => setForm({ ...form, contactName: e.target.value })} /></label>
          <label>Email login<input type="email" autoComplete="off" required maxLength={180} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label>WhatsApp<input maxLength={30} value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} /></label>
          <label>Kata sandi awal<input autoComplete="new-password" type="password" minLength={8} maxLength={200} required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>
          <small>Minimal 8 karakter. Bagikan akses secara privat kepada pemilik akun.</small>
          <button className="platform-button" disabled={busy || !!selected}>Buat akun merchant</button>
        </form>
      </section>
      <section className="platform-card">
        <h3>Daftar akun merchant · {rows.length}</h3>
        <label className="platform-search">Cari merchant<input value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Nama merchant, PIC, atau email" /></label>
        {message && <p role="status">{message}</p>}
        {selected && (
          <form className="platform-form" onSubmit={submit}>
            <h4>Atur kata sandi · {selected.businessName}</h4>
            <p>{selected.email}</p>
            <label>Kata sandi baru<input autoFocus autoComplete="new-password" type={showPassword ? 'text' : 'password'} required minLength={8} maxLength={200} value={password} onChange={e => setPassword(e.target.value)} /></label>
            <label><span><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} /> Tampilkan kata sandi</span></label>
            <small>Minimal 8 karakter. Pemilik akun perlu login ulang setelah disimpan.</small>
            <div className="platform-actions">
              <button className="platform-button" disabled={busy}>Simpan kata sandi</button>
              <button type="button" className="edit-button" disabled={busy} onClick={() => selectMerchant(null)}>Batal</button>
            </div>
          </form>
        )}
        <div className="new-merchant-list">
          {rows.slice((current - 1) * 6, current * 6).map(merchant => {
            const hasDestination = data.destinations.some(destination => destination.merchantId === merchant.id);
            return (
              <article key={merchant.id}>
                <b>{merchant.businessName}</b>
                <p>{merchant.contactName || 'PIC belum diisi'} · {merchant.email}</p>
                <p>{hasDestination ? 'Sudah punya destinasi' : 'Belum punya destinasi'} · {merchant.status === 'active' ? 'Akun aktif' : 'Akun belum aktif'}{!merchant.accountReady && ' · Kata sandi perlu diatur'}</p>
                <button type="button" className="edit-button" disabled={busy} onClick={() => selectMerchant(merchant)}>Atur kata sandi</button>
              </article>
            );
          })}
        </div>
        {!rows.length && <p>Tidak ada akun yang cocok.</p>}
        <div className="dm-pagination">
          <span>Halaman {current} dari {pages} · maksimal 6 akun</span>
          <button className="edit-button" disabled={current === 1} onClick={() => setPage(current - 1)}>Sebelumnya</button>
          <button className="edit-button" disabled={current === pages} onClick={() => setPage(current + 1)}>Berikutnya</button>
        </div>
      </section>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

const endpoint = "/api/admin/checkout-promos";
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export function CheckoutPromos() {
  const [codes, setCodes] = useState<Array<{ code: string; amount: number }>>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("Kode promo belum bisa dimuat.");
    setCodes(await response.json());
  }

  useEffect(() => { void load().catch(error => setNotice(error.message)); }, []);

  async function save(body: { code: string; amount?: number; remove?: boolean }) {
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error((await response.json()).error);
      await load();
      setNotice(body.remove ? "Kode promo dinonaktifkan." : "Kode promo berhasil disimpan.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Perubahan gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="platform-card">
    <h2>Kode Promo Checkout</h2>
    <p>Potongan nominal per pesanan. Berlaku di semua merchant.</p>
    <form className="platform-form" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void save({ code: String(data.get("code")), amount: Number(data.get("amount")) });
    }}>
      <label>Kode promo *<input name="code" required minLength={3} maxLength={30} placeholder="HEMAT2500" /></label>
      <label>Potongan per pesanan (Rp) *<input name="amount" type="number" required min={1} max={100000000} step={1} placeholder="2500" /></label>
      <button className="platform-button" disabled={busy}>Simpan kode promo</button>
    </form>
    <p role="status">{notice}</p>
    {codes.length > 0 && <ul>{codes.map(({ code, amount }) => <li key={code}>
      <b>{code}</b> · {rupiah.format(amount)}{" "}
      <button className="platform-button secondary" disabled={busy} onClick={() => void save({ code, remove: true })}>Nonaktifkan {code}</button>
    </li>)}</ul>}
  </section>;
}

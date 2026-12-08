"use client";
import { useCallback, useEffect, useState } from "react";

type FunnelData = {
  days: number;
  totalEvents: number;
  truncated: boolean;
  stages: { key: string; label: string; sessions: number; conversionFromPrevious: number | null }[];
  topDestinations: { slug: string; sessions: number }[];
};
const fmt = (value: number) => new Intl.NumberFormat("id-ID").format(value);

export function FunnelAnalytics() {
  const [data, setData] = useState<FunnelData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/analytics?days=30", { cache: "no-store" });
      const json = await response.json() as FunnelData & { error?: string };
      if (!response.ok) throw new Error(json.error || "Data funnel belum dapat dimuat.");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Data funnel belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <div className="funnel-wrap">
    <div className="funnel-title-row"><div><h3>Perjalanan pengunjung · 30 hari</h3><p>Jumlah sesi anonim yang mencapai setiap tahap. Pencarian menyimpan panjang teks saja, bukan kata yang diketik.</p></div><button className="platform-button secondary" onClick={() => void load()}>↻ Muat ulang</button></div>
    {loading && <p className="platform-empty">Memuat funnel…</p>}
    {error && <div className="platform-notice" role="alert">{error}<button onClick={() => void load()}>Coba lagi</button></div>}
    {!loading && data && <>
      <div className="funnel-summary"><span><b>{fmt(data.totalEvents)}</b> event tercatat</span><span>Data sejak pemasangan analytics · sesi browser</span></div>
      <div className="funnel-stages">{data.stages.map((stage, index) => {
        const max = Math.max(1, data.stages[0]?.sessions || 0);
        const width = Math.min(100, Math.round(stage.sessions / max * 100));
        return <article className="funnel-stage" key={stage.key}>
          <div className="funnel-stage-top"><span className="funnel-number">{String(index + 1).padStart(2, "0")}</span>{index > 0 && <small>{stage.conversionFromPrevious ?? 0}% dari tahap sebelumnya</small>}</div>
          <b className="funnel-count">{fmt(stage.sessions)}</b><span className="funnel-label">{stage.label}</span>
          <div className="funnel-track"><span style={{ width: `${width}%` }} /></div>
        </article>;
      })}</div>
      <div className="platform-grid funnel-bottom">
        <section className="platform-card"><h3>Destinasi yang paling banyak dibuka</h3>{data.topDestinations.length ? data.topDestinations.map((place) => <div className="platform-row" key={place.slug}><span><b>{place.slug.replace(/-/g, " ")}</b><small>/destination/{place.slug}/</small></span><strong>{fmt(place.sessions)} sesi</strong></div>) : <p className="platform-empty">Belum ada halaman destinasi yang tercatat.</p>}</section>
        <section className="platform-card"><h3>Catatan pengukuran</h3><p className="platform-empty">“Booking simulasi berhasil” berasal dari checkout demo dan tidak sama dengan pembayaran nyata. Event analytics tidak berisi nama, email, nomor WhatsApp, atau isi pencarian.</p>{data.truncated && <p className="platform-empty">Data event dibatasi 50.000 event terbaru untuk periode ini.</p>}<p className="platform-empty">Sesi dibuat di browser dan disimpan sementara selama tab/sesi browser aktif.</p></section>
      </div>
    </>}
  </div>;
}

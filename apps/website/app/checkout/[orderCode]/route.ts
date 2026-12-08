import { eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { bookingItems, bookings, destinations, eTickets } from "../../../db/schema";
import { getEticketEmailDelivery } from "../../../lib/eticket-email-delivery";

const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

function demoQr() {
  // Decorative QR-like artwork only. It intentionally contains no payment payload.
  const cells: string[] = [];
  for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) {
    const finder = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    const inFinder = finder(0, 0) || finder(18, 0) || finder(0, 18);
    if (inFinder) {
      const ox = x >= 18 ? 18 : 0, oy = y >= 18 ? 18 : 0, dx = x - ox, dy = y - oy;
      if (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    } else if (((x * 11 + y * 7 + x * y * 3) % 13) < 6) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
  }
  return `<svg class="demo-qr" viewBox="-1 -1 27 27" role="img" aria-label="Ilustrasi QR demo, bukan QR pembayaran"><rect x="-1" y="-1" width="27" height="27" rx="2" fill="#fff"/><g fill="#302744">${cells.join("")}</g><rect x="7" y="11" width="11" height="4" rx=".6" fill="#fff"/><text x="12.5" y="13.7" text-anchor="middle" font-family="Arial,sans-serif" font-size="2" font-weight="700" fill="#7040d1">DEMO</text></svg>`;
}

export async function GET(request: Request, context: { params: Promise<{ orderCode: string }> }) {
  const { orderCode } = await context.params;
  const db = getDb();
  const [order] = await db.select().from(bookings).where(eq(bookings.orderCode, orderCode.slice(0, 40))).limit(1);
  if (!order) return new Response("Checkout tidak ditemukan", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const emailDelivery = await getEticketEmailDelivery(order.orderCode).catch(() => null);
  const [[place], items, tickets] = await Promise.all([
    db.select().from(destinations).where(eq(destinations.id, order.destinationId)).limit(1),
    db.select().from(bookingItems).where(eq(bookingItems.bookingId, order.id)),
    db.select().from(eTickets).where(eq(eTickets.bookingId, order.id)),
  ]);
  const waiting = ["awaiting_payment_verification", "simulation_processing"].includes(order.status);
  const paid = order.status === "paid";
  const demoComplete = order.status === "simulation_completed";
  const emailStatusText = emailDelivery?.status === "accepted"
    ? "Email diterima Resend untuk diproses; status terkirim ke inbox belum dikonfirmasi."
    : emailDelivery?.status === "failed"
      ? "Pengiriman email gagal menurut respons Resend. Anda dapat mencoba lagi setelah jeda."
      : emailDelivery?.status === "not_configured"
        ? "Email belum dikirim karena konfigurasi Resend server belum lengkap."
        : emailDelivery?.status === "sending"
          ? "Permintaan email sedang diproses."
          : "Email e-ticket belum dikirim dari halaman ini.";
  const itemHtml = items.map((item) => `<div class="item"><span><b>${esc(item.ticketName)}</b><small>${item.quantity} tiket × ${money(item.unitPrice)}</small></span><strong>${money(item.lineTotal)}${item.lineTotal < item.unitPrice * item.quantity ? "<small>Setelah potongan promo</small>" : ""}</strong></div>`).join("");
  const logoTiles = (brands: Record<string, string>) => Object.entries(brands)
    .map(([slug, name]) => `<li><img src="/brand/payment/${slug}.png" alt="${name}"></li>`).join("");
  const wallets = logoTiles({gopay:"GoPay", dana:"DANA", ovo:"OVO", shopeepay:"ShopeePay", linkaja:"LinkAja!"});
  const banks = logoTiles({bca:"BCA", mandiri:"Mandiri", bri:"BRI", bni:"BNI"});
  const paymentPanel = !paid && !waiting && !demoComplete ? `
    <span class="step">SIMULASI</span>
    <h1>Pembayaran</h1>
    <h2 class="method-heading">Metode pembayaran</h2>
    <div class="qris-method">QRIS</div>
    <p class="intro">Untuk pembayaran aktif, scan dengan e-wallet atau mobile banking.</p>
    <h3 class="app-heading">E-wallet</h3>
    <ul class="payment-apps wallets" aria-label="E-wallet">${wallets}</ul>
    <h3 class="app-heading">Mobile banking</h3>
    <ul class="payment-apps" aria-label="Mobile banking">${banks}</ul>
    <details class="qris-details">
      <summary class="pay-button">Tampilkan kode QRIS</summary>
      <div class="qr-panel">
        <div><b>QRIS simulasi</b><p>Kode contoh untuk pengujian. Pembayaran nyata belum aktif.</p></div>
        ${demoQr()}
      </div>
      <form id="paymentForm" class="payment-form">
        <label class="ack"><input type="checkbox" required><span>Saya memahami ini hanya simulasi. Tidak ada pembayaran nyata.</span></label>
        <div id="paymentMessage" class="message" role="status"></div>
        <button class="pay-button" id="payButton">Konfirmasi pembayaran · simulasi</button>
      </form>
    </details>` : waiting ? `<span class="step">STATUS PEMESANAN</span><h1>Menunggu Verifikasi Pembayaran</h1><p class="intro">Konfirmasi simulasi Anda sudah diterima. Pembayaran belum diverifikasi, jadi pesanan belum lunas.</p><div class="status-card"><b>Status</b><p>Pembayaran: Menunggu verifikasi petugas</p><p>E-ticket: Belum diterbitkan</p></div><div class="test-email-card"><b>Perlu tes email e-ticket?</b><p>Untuk uji teknis saja, terbitkan e-ticket demo dan kirim QR validasi statis ke email pemesan. Ini tidak mengesahkan pembayaran dan tiket tidak berlaku untuk masuk.</p><form id="issueTicketForm"><div id="ticketMessage" class="message" role="status"></div><button class="pay-button" id="issueTicketButton">Kirim e-ticket demo ke email</button></form></div>` : `<span class="step">${paid ? "PEMBAYARAN TERVERIFIKASI" : "TESTING · SIMULASI"}</span><h1>${paid ? "Pembayaran Terverifikasi" : "E-ticket Demo Terbit"}</h1><p class="intro">${paid ? "Pembayaran telah dikonfirmasi petugas. Status e-ticket ditampilkan di bawah." : "Pesanan ini hanya untuk pengujian. Tidak ada pembayaran nyata dan e-ticket demo tidak berlaku untuk masuk ke destinasi."}</p><div class="status-card"><b>Status pesanan</b><p>Pembayaran: ${paid ? "Terverifikasi" : "Simulasi · tidak ada tagihan nyata"}</p><p>E-ticket: ${tickets.length ? `${tickets.length} tiket tersedia` : "Menunggu penerbitan"}</p><p id="emailDeliveryStatus">${esc(emailStatusText)}</p></div>${tickets.length ? `<div class="tickets">${tickets.map((t, i) => `<a class="ticket-link" href="/e-ticket/${encodeURIComponent(t.code)}/">Lihat QR validasi tiket ${i + 1} →</a>`).join("")}</div>` : ""}${demoComplete && tickets.length ? `<div class="test-email-card"><b>Kirim QR ke email</b><p>E-ticket demo beserta QR akan dikirim ke alamat email pada ringkasan pesanan. Tiket ini tetap simulasi dan tidak berlaku untuk masuk.</p><form id="issueTicketForm"><div id="ticketMessage" class="message" role="status"></div><button class="pay-button" id="issueTicketButton">Kirim ulang QR e-ticket via email</button></form></div>` : ""}`;
  const summaryTitle = "Ringkasan pesanan";
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Checkout ${esc(order.orderCode)} — EasyTicket</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;background:#f8f6fc;color:#302744;font-family:"DM Sans",Arial,sans-serif}.nav{height:72px;background:white;border-bottom:1px solid #eee9f5;display:flex;align-items:center;justify-content:space-between;padding:0 max(calc((100% - 1080px)/2),22px)}.nav img{width:148px}.nav a{color:#665c78;text-decoration:none;font-size:13px}.layout{max-width:1080px;margin:auto;padding:38px 22px 60px;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(320px,.8fr);gap:22px;align-items:start}.card{min-width:0;overflow-wrap:anywhere;background:white;border:1px solid #eee9f5;border-radius:20px;padding:clamp(22px,4vw,36px);box-shadow:0 10px 32px #38205e0a}.checkout-main h1{font-size:clamp(25px,4vw,34px);line-height:1.2;margin:10px 0}.step{color:#8c52ff;font-size:10px;font-weight:800;letter-spacing:.13em}.intro{font-size:13px;color:#777084;line-height:1.75;margin:8px 0 20px}.qr-panel{display:grid;justify-items:center;text-align:center;border:1px dashed #d9cbea;border-radius:16px;background:#fcfbff;padding:17px;margin:16px 0}.qr-panel>div b{font-size:13px}.qr-panel p,.qr-panel small{font-size:10px;color:#81798d;line-height:1.6;margin:4px 0}.demo-qr{width:158px;height:158px;margin:7px 0}.payment-form{display:grid;gap:10px}.ack{display:flex;gap:9px;align-items:flex-start;font-size:11px;color:#70687b;line-height:1.6}.ack input{accent-color:#8c52ff;width:18px;height:18px;flex:none;margin:1px 0}.pay-button{width:100%;border:0;background:#7540d2;color:white;border-radius:12px;padding:14px;font:700 13px "DM Sans",Arial,sans-serif;cursor:pointer;margin-top:6px}.pay-button:hover{background:#6030bb}.pay-button:disabled{opacity:.6;cursor:wait}.summary-title{font-size:18px;margin:0 0 16px}.place{display:flex;align-items:center;gap:12px;padding-bottom:17px;border-bottom:1px solid #f0edf4}.place img{width:55px;height:55px;object-fit:cover;border-radius:12px;background:#eee}.place b,.place small{display:block}.place b{font-size:13px}.place small{font-size:10px;color:#8b8494;margin-top:4px}.item{display:flex;justify-content:space-between;gap:10px;padding:13px 0;border-bottom:1px solid #f2eff5;font-size:11px}.item small{display:block;color:#898292;font-size:10px;margin-top:4px}.item strong{white-space:nowrap}.total{display:flex;justify-content:space-between;padding-top:16px;font-size:13px;font-weight:700}.total strong{font-size:18px;color:#6135bf}.summary-note{color:#81798d;font-size:11px;line-height:1.8;margin:12px 0 0;overflow-wrap:anywhere}.status-card,.test-email-card{font-size:12px;line-height:1.7;background:#f6f2fc;border-radius:12px;padding:14px;margin:16px 0}.status-card p,.test-email-card p{margin:7px 0;color:#6e657d}.test-email-card{background:#fff8dc;border:1px solid #f4e8b3;color:#705d20}.test-email-card p{color:#705d20}.message{color:#a33441;font-size:11px}.tickets{display:grid;gap:9px;margin:16px 0}.ticket-link{display:flex;justify-content:space-between;border:1px solid #e8e1f1;border-radius:12px;padding:13px;color:#6840c6;text-decoration:none;font-size:12px;font-weight:700}.foot{text-align:center;color:#a29ba9;font-size:10px;padding:0 20px 25px}@media(max-width:760px){.layout{grid-template-columns:1fr;padding:20px 14px 40px}.nav{padding:0 16px;height:64px}.nav img{width:132px}.summary{order:-1}.summary-title{font-size:16px}.checkout-main{padding:22px 18px}}</style><link rel="stylesheet" href="/checkout-payment.css"></head><body><header class="nav"><a href="/"><img src="/brand/easyticket-wordmark.png" alt="EasyTicket"></a><a href="/destination/${encodeURIComponent(place?.slug || "asia-heritage")}/">← Kembali ke destinasi</a></header><main class="layout"><section class="card checkout-main">${paymentPanel}${waiting || paid || demoComplete ? `<a class="order-status-link" href="/pesanan/">Lihat pesanan</a>` : ""}</section><aside class="card summary"><div class="place"><img src="${esc(place?.coverImage || "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=200&q=80")}" alt=""><span><b>${esc(place?.name || "Destinasi EasyTicket")}</b><small>${esc(place?.city || "")}</small></span></div><h2 class="summary-title">${summaryTitle}</h2><div class="order-code">${esc(order.orderCode)}</div><div>${itemHtml}</div><div class="visit"><span>Tanggal kunjungan</span><b>${esc(order.visitDate)}</b></div><div class="total"><span>Total pesanan</span><strong>${money(order.subtotal)}</strong></div><p class="summary-note">Nama: ${esc(order.buyerName)}<br>Email e-ticket: ${esc(order.buyerEmail)}<br>WhatsApp: ${esc(order.buyerPhone)}</p></aside></main><footer class="foot">© EasyTicket · #MakeItFunMakeItEasy · Pembayaran simulasi</footer><script>const form=document.getElementById('paymentForm');form?.addEventListener('submit',async(event)=>{event.preventDefault();const button=document.getElementById('payButton'),message=document.getElementById('paymentMessage');button.disabled=true;button.textContent='Menyimpan simulasi…';try{const response=await fetch('/api/checkout/${encodeURIComponent(order.orderCode)}/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acknowledged:true,paymentMethod:'QRIS'})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Konfirmasi belum berhasil.');location.reload()}catch(error){message.textContent=error instanceof Error?error.message:'Konfirmasi belum berhasil.';button.disabled=false;button.textContent='Coba konfirmasi lagi'}});const issueForm=document.getElementById('issueTicketForm');issueForm?.addEventListener('submit',async(event)=>{event.preventDefault();const button=document.getElementById('issueTicketButton'),message=document.getElementById('ticketMessage'),originalText=button.textContent;button.disabled=true;button.textContent='Mengirim QR ke email…';try{const response=await fetch('/api/checkout/${encodeURIComponent(order.orderCode)}/issue-demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acknowledged:true})});const result=await response.json();if(!response.ok)throw new Error(result.error||'E-ticket belum dapat dibuat.');const labels={accepted:'Resend menerima email untuk diproses. Status masuk inbox belum dikonfirmasi; cek Inbox atau Spam.',not_configured:'Email belum dikirim: konfigurasi Resend server belum lengkap.',failed:'Resend gagal menerima email. Coba lagi setelah jeda.',rate_limited:'Terlalu cepat. Coba kirim ulang dalam '+(result.retryAfterSeconds||60)+' detik.',limit_reached:'Batas lima percobaan dalam 24 jam tercapai.'};if(emailStatusEl)emailStatusEl.textContent='Status email: '+(labels[result.emailStatus]||'status tidak diketahui');if(result.emailStatus==='rate_limited'||result.emailStatus==='limit_reached'){button.disabled=false;button.textContent=originalText;return}location.reload()}catch(error){message.textContent=error instanceof Error?error.message:'Pengiriman belum berhasil.';button.disabled=false;button.textContent=originalText}});const emailStatusEl=document.getElementById('emailDeliveryStatus');</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

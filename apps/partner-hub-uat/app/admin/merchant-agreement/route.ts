import { isAdminRequest } from "../../../lib/admin-auth";
import { application, APPROVED } from "../../../lib/merchant-review";

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]!));

function field(label: string, value: unknown, max: number, full = false, multiline = false, type = "text") {
  const safe = escapeHtml(String(value ?? "").slice(0, max));
  const control = multiline ? `<textarea maxlength="${max}" rows="2">${safe}</textarea>`
    : `<input type="${type}" maxlength="${max}" value="${safe}">`;
  return `<label${full ? ' class="wide"' : ""}><span>${escapeHtml(label)}</span>${control}<span class="printed-value"></span></label>`;
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Content-Type": "text/plain; charset=utf-8" };
  if (!isAdminRequest(request)) return new Response("Akses Super Admin diperlukan.", { status: 401, headers });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return new Response("ID pendaftaran tidak valid.", { status: 400, headers });
  const merchant = await application(id);
  if (!merchant || merchant.status !== APPROVED) return new Response("Perjanjian tersedia untuk pendaftaran yang sudah disetujui.", { status: 404, headers });

  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Makassar" }).format(new Date());
  const referenceDate = String(merchant.created_at ?? "").match(/^\d{4}/)?.[0] ?? date.slice(0, 4);
  const letterNumber = `QT-BCT.${referenceDate.slice(-2)}.${String(id).padStart(3, "0")}`;
  const branding = (page: number) => `<header><img src="/brand/easyticket-wordmark.png" alt="EasyTicket"><span>KEMITRAAN MERCHANT</span></header><footer><b>easyticket.id</b><span>${page} / 2</span></footer>`;
  const signature = (party: string) => `<section><h3>${party}</h3><div class="signature"></div>${field("Nama penandatangan", "", 75)}${field("Jabatan penandatangan", "", 65)}</section>`;
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Perjanjian Merchant EasyTicket</title><link rel="stylesheet" href="/merchant-agreement.css"></head><body>
    <nav><a href="/admin/">← Super Admin</a><button type="button" id="print">Cetak / Simpan PDF</button></nav>
    <div class="bd-contact-editor">
      <label>Nama BD<input id="bd-name" maxlength="65" placeholder="Nama BD yang menangani"></label>
      <label>Nomor WhatsApp BD<input id="bd-phone" type="tel" maxlength="28" placeholder="Nomor yang bisa dihubungi"></label>
    </div>
    <main>
      <article class="sheet">${branding(1)}
        <div class="letter-meta">
          ${field("No.", letterNumber, 45)}
          <div><b>Perihal</b><span>Surat Penawaran Mitra Perdana EasyTicket</span></div>
          <div><b>Lampiran</b><span>Form konfirmasi dan proposal</span></div>
          ${field("Tanggal", date, 35, false, false, "date")}
        </div>
        <p>Yth.<br>Bapak/Ibu</p>
        ${field("Manajemen", merchant.business_name, 120, true)}
        <p>Di Tempat</p>
        <p>Dengan hormat,</p>
        <p>Kami dari PT Bahana Cipta Technology memperkenalkan <strong>EasyTicket.id</strong>, platform digital untuk pembelian tiket tempat wisata secara online. Kami mengundang Bapak/Ibu untuk bergabung sebagai mitra EasyTicket.id untuk memberikan pengalaman terbaik bagi pengunjung tempat wisata Anda.</p>
        <h2>Benefit untuk Mitra EasyTicket.id</h2>
        <ul>
          <li>Penjualan tiket online tanpa antre dengan pembayaran QRIS</li>
          <li>Laporan penjualan dan data pengunjung lengkap via dashboard online</li>
          <li><strong>GRATIS</strong> biaya registrasi</li>
          <li><strong>GRATIS</strong> program promosi berupa diskon atau potongan harga</li>
          <li>Platform fee sebesar <strong>10% per transaksi</strong></li>
          <li><strong>Pencairan dana cepat dan fleksibel</strong>
            <ol>
              <li>Pencairan dana dapat dilakukan setelah request dan melampirkan invoice.</li>
              <li>Dikenakan biaya pencairan sebesar <strong>Rp10.000</strong> per permintaan pencairan.</li>
              <li>Dana akan dicairkan maksimal <strong>H+3 hari kerja</strong> setelah request diterima.</li>
            </ol>
          </li>
        </ul>
        <p>Khusus untuk mitra EasyTicket.id, kami memberikan bonus spesial lainnya yaitu</p>
        <ul>
          <li><strong>GRATIS</strong> tools marketing EasyTicket (Website, Instagram, TikTok, dan lainnya)</li>
          <li><strong>GRATIS</strong> 1x training session dan investasi sistem EasyTicket</li>
          <li><strong>Unlimited</strong> EasyTicket validation app</li>
          <li><strong>Unlimited</strong> EasyTicket dashboard online access</li>
        </ul>
        <p>Jika berminat untuk menjadi mitra perdana kami, mohon memberikan konfirmasi melalui <strong id="bd-contact">tim EasyTicket</strong>. Besar harapan kami untuk dapat bekerja sama dengan Bapak/Ibu. Terima kasih atas perhatian dan kerja samanya.</p>
        <p>Hormat kami,<br><strong>EasyTicket.id</strong><br>PT Bahana Cipta Technology</p>
      </article>
      <article class="sheet merchant-confirmation">${branding(2)}
        <h1>Form Konfirmasi Mitra Perdana EasyTicket.id</h1>
        <h2>Data Instansi / Tempat Wisata</h2>
        <div class="fields">
          ${field("Nama tempat wisata", "", 120, true)}
          ${field("Alamat lengkap merchant / destinasi", "", 180, true, true)}
          ${field("Nama PIC", "", 75)}
          ${field("Jabatan PIC", "", 60)}
          ${field("Nomor HP / WhatsApp PIC", "", 30)}
        </div><h2>Data Akun</h2><div class="fields">
          ${field("Email login", "", 120)}
          ${field("Nomor HP / WhatsApp akun", "", 30)}
          ${field("Catatan tambahan (opsional)", "", 270, true, true)}
        </div>
        <h2>Konfirmasi Minat Kemitraan</h2>
        <p>Kami tertarik untuk menjadi Mitra Perdana EasyTicket.</p>
        ${field("Tanggal konfirmasi", "", 35, false, false, "date")}
        <h2>Tanda tangan para pihak</h2>
        <div class="fields confirmation-signatures">${signature("Untuk EasyTicket.id")}${signature("Untuk Merchant")}</div>
      </article>
    </main>
    <script>
      function preparePrint() {
        document.querySelectorAll(".sheet input, .sheet textarea").forEach(field => {
          const date = field.type === "date" && field.value
            ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" }).format(new Date(field.value + "T00:00:00Z"))
            : field.value;
          field.nextElementSibling.textContent = date;
        });
        const name = document.getElementById("bd-name").value.trim();
        const phone = document.getElementById("bd-phone").value.trim();
        document.getElementById("bd-contact").textContent = phone
          ? "nomor " + phone + (name ? " (" + name + ")" : "")
          : name || "tim EasyTicket";
      }
      document.querySelector(".bd-contact-editor").addEventListener("input", preparePrint);
      preparePrint();
      window.addEventListener("beforeprint", preparePrint);
      document.getElementById("print").addEventListener("click", () => { preparePrint(); window.print(); });
    </script></body></html>`;
  return new Response(html, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

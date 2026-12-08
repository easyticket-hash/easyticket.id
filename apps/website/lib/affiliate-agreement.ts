export const affiliateAgreementDefaults = {
  company: "PT Bahana Cipta Technology",
  companyRepresentative: "Admin easyticket.id",
  companyPosition: "Administrator",
  payoutTerms: "Komisi dapat dicairkan setelah transaksi lunas, tiket digunakan/check-in, dan komisi disetujui. Minimum pengajuan pencairan Rp50.000. Pencairan diproses maksimal 3 hari kerja setelah pengajuan dan data pembayaran dinyatakan lengkap. Saldo di bawah minimum tetap tersimpan. Transaksi batal atau dikembalikan dananya tidak memperoleh komisi. Biaya transfer, apabila ada, diinformasikan sebelum pencairan.",
  duration: "Perjanjian berlaku selama 12 bulan sejak ditandatangani dan diperpanjang otomatis, kecuali salah satu pihak menyampaikan penghentian secara tertulis minimal 14 hari sebelumnya. Komisi yang telah menjadi hak affiliate tetap diselesaikan setelah kerja sama berakhir. EasyTicket dapat menangguhkan akun apabila ditemukan penyalahgunaan.",
};

export type AffiliateAgreement = {
  number: string; date: string; affiliateId: string; name: string; email: string; code: string;
  company: string; companyRepresentative: string; companyPosition: string; companyAddress: string;
  affiliateAddress: string; affiliatePhone: string; type: "percent" | "fixed"; value: number;
  payoutTerms: string; duration: string; notes: string;
};

export function agreementSections(a: AffiliateAgreement) {
  const rate = a.type === "percent"
    ? new Intl.NumberFormat("id-ID").format(a.value / 100) + "%"
    : "Rp" + new Intl.NumberFormat("id-ID").format(a.value);
  return [
    ["Ruang lingkup kerja sama", "EasyTicket memberikan link dan QR referral unik kepada Affiliate untuk mempromosikan dan mengarahkan pembelian tiket destinasi yang tersedia pada platform EasyTicket. Affiliate menggunakan materi promosi yang akurat dan menjaga nama baik para pihak."],
    ["Atribusi penjualan", "Transaksi tercatat pada Affiliate melalui referral terakhir yang valid sebelum pesanan dibuat, selama 30 hari pada browser yang sama. Pembukaan website secara langsung tidak menghapus referral. Perpindahan perangkat atau browser dapat memengaruhi pencatatan. Referral pendaftaran merchant mengikuti kesepakatan tersendiri."],
    ["Komisi penjualan", a.type === "percent"
      ? `Affiliate memperoleh komisi ${rate} dari nilai pembayaran tiket setelah potongan promo dan pengembalian dana, pada transaksi referral yang memenuhi ketentuan. Tarif dikunci saat pesanan dibuat. Komisi tercatat setelah pembayaran nyata berhasil dikonfirmasi dan ditinjau untuk pencairan oleh EasyTicket.`
      : `Affiliate memperoleh komisi ${rate} per pesanan referral yang memenuhi ketentuan dan berhasil dibayar. Tarif dikunci saat pesanan dibuat. Pengembalian dana sebagian mengurangi komisi secara proporsional. Komisi ditinjau oleh EasyTicket sebelum pencairan.`],
    ["Pembatalan dan pengembalian dana", "Pesanan batal atau pengembalian dana penuh membatalkan komisi transaksi tersebut. Pengembalian sebagian mengurangi dasar perhitungan komisi. Koreksi atas komisi yang telah dibayar dicatat dan diperhitungkan pada saldo atau pencairan berikutnya dengan rincian pada dashboard."],
    ["Pencairan komisi", a.payoutTerms],
    ["Masa berlaku", a.duration],
    ["Penggunaan akun dan data", "Affiliate menjaga kerahasiaan akses akun dan menggunakan data transaksi hanya untuk pelaksanaan kerja sama. Affiliate dilarang membuat transaksi fiktif, menyalahgunakan promo, atau memberikan informasi harga dan layanan yang menyesatkan."],
    ["Perubahan dan penyelesaian kendala", "Perubahan ketentuan komisi berlaku untuk pesanan baru dan dicatat dalam kesepakatan para pihak. Kendala pencatatan dan perselisihan dibahas melalui musyawarah dengan mengacu pada data transaksi dan riwayat perubahan yang tersedia."],
  ] as Array<[string, string]>;
}

export const escapeAgreement = (value: unknown) => String(value ?? "").replace(/[&<>"']/g,
  char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

export function renderAffiliateAgreement(a: AffiliateAgreement, origin: string, qr: string) {
  const e = escapeAgreement;
  const link = new URL("/r/" + encodeURIComponent(a.code) + "/", origin).href;
  const sections = agreementSections(a);
  const header = `<header><img src="/brand/easyticket-wordmark.png" alt="EasyTicket"><span>PERJANJIAN AFFILIATE</span></header>`;
  const footer = (page: number) => `<footer>${e(a.number)} · ${e(a.name)}<span>${page} / 2</span></footer>`;
  const section = ([title, body]: [string,string]) => `<h2>${e(title)}</h2><p>${e(body)}</p>`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(a.number)} - ${e(a.name)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2eff8;color:#241e33;font:10pt Arial,sans-serif;line-height:1.45}
.actions{max-width:210mm;margin:14px auto;display:flex;gap:12px;align-items:center}.actions button{padding:10px 16px;background:#7338e8;color:white;border:0;border-radius:8px;cursor:pointer}
.page{width:210mm;min-height:297mm;margin:12px auto;padding:17mm 18mm;background:white;position:relative}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #d9caee;padding-bottom:12px;margin-bottom:18px}
header img{width:145px}header span{font-size:8pt;color:#655377}h1{font-size:17pt;margin:12px 0;color:#000}h2{font-size:10.5pt;margin:13px 0 4px;color:#000}p{margin:4px 0;white-space:pre-line}
.meta{margin-bottom:14px}.identity{margin:12px 0}.form-row{border:1px solid #ddd4eb;padding:7px 10px;margin:7px 0;min-height:31px}.form-row b{display:block;font-size:8pt;color:#665e73}
.referral{display:flex;gap:18px;align-items:center;margin:13px 0}.referral img{width:100px;height:100px}.referral a{color:#6331b2;overflow-wrap:anywhere}
.signatures{display:flex;gap:30px;margin-top:22px}.signature{flex:1}.space{height:75px}.signature p{font-size:9pt}.notes{min-height:54px}
footer{display:flex;justify-content:space-between;border-top:1px solid #e5ddef;padding-top:8px;font-size:8pt;color:#756b82;margin-top:20px}
@page{size:A4;margin:0}@media print{body{background:white}.actions{display:none}.page{margin:0;min-height:297mm;page-break-after:always}.page:last-child{page-break-after:auto}}
</style></head><body><div class="actions"><button id="print">Cetak / Simpan PDF</button><span>Draf untuk ditinjau dan ditandatangani para pihak</span></div>
<section class="page">${header}<h1>Perjanjian Kerja Sama Affiliate</h1>
<div class="meta"><p>Nomor ${e(a.number)}</p><p>Tanggal ${e(a.date)}</p></div>
<p>Perjanjian ini mengatur promosi dan penjualan tiket melalui program affiliate EasyTicket.</p>
<div class="identity"><p><b>Pihak Pertama</b> ${e(a.company)}, beralamat di ${e(a.companyAddress)}, diwakili oleh ${e(a.companyRepresentative)} selaku ${e(a.companyPosition)}, selanjutnya disebut EasyTicket.</p>
<p><b>Pihak Kedua</b> ${e(a.name)}, beralamat di ${e("________________________________")}, dengan email akun ${e(a.email)}, selanjutnya disebut Affiliate.</p></div>
<p>Para pihak menyepakati ketentuan berikut.</p>${sections.slice(0,5).map(section).join("")}${footer(1)}</section>
<section class="page">${header}${sections.slice(5).map(section).join("")}<h2>Data Affiliate dan pencairan</h2>
<div class="form-row"><b>Nama lengkap</b>${e(a.name)}</div><div class="form-row"><b>Email akun</b>${e(a.email)}</div><div class="form-row"><b>Alamat affiliate</b>&nbsp;</div><div class="form-row"><b>Nomor WhatsApp</b>&nbsp;</div>
<div class="form-row"><b>Bank dan nomor rekening pencairan</b>&nbsp;</div><div class="form-row"><b>Nama pemilik rekening</b>&nbsp;</div>
<h2>Link dan QR referral Affiliate</h2><div class="referral"><img src="${e(qr)}" alt="QR referral ${e(a.name)}"><div><p>Kode ${e(a.code)}</p><a href="${e(link)}">${e(link)}</a></div></div>
<h2>Catatan tambahan</h2><div class="form-row notes">${e(a.notes || " ")}</div>
<p>Para pihak menyatakan telah membaca dan menyetujui ketentuan kerja sama ini setelah ditandatangani.</p>
<div class="signatures"><div class="signature"><b>Untuk EasyTicket</b><div class="space"></div><p>${e(a.companyRepresentative)}</p><p>${e(a.companyPosition)}</p><p>Tanggal __________________</p></div><div class="signature"><b>Untuk Affiliate</b><div class="space"></div><p>${e(a.name)}</p><p>Tanggal __________________</p></div></div>${footer(2)}</section>
<script>document.getElementById("print").onclick=()=>window.print();</script></body></html>`;
}

# EasyTicket — Panduan serah terima developer

Tanggal: 8 Desember 2026.

## 1. Pilih aplikasi yang benar

- `apps/website`: source bisnis terbaru v226, commit `fc6a31fd952ea31b71f98d53a5c8e6dde048ba7e`. Situs utama yang diverifikasi masih live v224; jangan menganggap seluruh fitur v226 sudah produksi.
- `apps/partner-hub-uat`: snapshot UAT commit `7318401682a8e059b17647db0c2c5600a9aaa205`, berisi revisi Kanban, diagram, assignment, kartu tim dan KPI. Ini aplikasi testing terpisah, bukan pengganti langsung source production.
- `docs/source-provenance.json`: commit asal masing-masing aplikasi. Isi export disanitasi sesuai keterangan di bawah sehingga SHA export berbeda dari SHA asal.
- Repo lama `app-source/` bukan full-stack source terbaru.

Keduanya aplikasi standalone; install dan jalankan dari folder masing-masing. Jangan menggabungkan database production dan UAT.

## 2. Teknologi dan struktur

Node >=22.13, React 19, TypeScript, Vite/Vinext (API kompatibel Next), Cloudflare Workers, D1 (SQLite), R2 dan Drizzle. Ini bukan sekadar situs HTML dan bukan deployment Next/Vercel standar tanpa adaptasi backend.

| Folder | Fungsi |
| --- | --- |
| `app/` | Halaman, dashboard, API server |
| `site-pages/` | Halaman HTML yang dilayani route |
| `public/` | CSS/JS/gambar yang dikomit |
| `lib/` | Auth, merchant, affiliate, e-ticket, Partner Hub dan aturan bisnis |
| `db/`, `drizzle/` | Skema dan migrasi SQL |
| `build/` | Worker entrypoint dan integrasi bundler |
| `vps/` | Handler email/e-ticket dan template untuk service VPS eksternal |
| `scripts/` | Setup, build, regression tests |

## 3. Menjalankan lokal

```sh
git clone https://github.com/easyticket-hash/easyticket.id.git
cd easyticket.id/apps/partner-hub-uat
npm ci
cp .dev.vars.example .dev.vars
```

Isi `.dev.vars` dengan nilai lokal milik developer. Buat session key acak dan kata sandi UAT baru. Set `UAT_EXPECTED_ORIGIN` sama persis dengan URL preview (`http://127.0.0.1:8787` untuk contoh di bawah). Jangan menggunakan kredensial produksi atau mengomit `.dev.vars` ke Git.

```sh
npm run build
```

Build menghasilkan `dist/server/wrangler.json`. Sebelum menjalankan aplikasi, terapkan file SQL `drizzle/*.sql` satu per satu, sesuai urutan nama, ke database **lokal kosong**. Contoh untuk satu file (ganti dengan nama file yang ada):

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
npm start -- --port 8787
```

Jangan menjalankan ulang migrasi lama pada database berisi data tanpa migration tracking. Lihat juga `README-STARTER.md` untuk portable dev/HMR dan detail runtime. Untuk website utama, ulangi langkah dari `apps/website` dengan konfigurasi lokal yang sesuai.

`.openai/hosting.json` export hanya menyatakan binding `DB`/`BUCKET`; project ID hosting sengaja dihapus agar clone tidak mengarah ke deployment EasyTicket yang sedang berjalan. Untuk ChatGPT Sites, daftarkan project baru. Untuk Cloudflare milik developer, atur database ID, bucket dan Worker/service bindings milik sendiri. Jangan menjalankan deploy ke akun produksi sebelum staging/UAT.

## 4. Login dan auth

UAT membuka `/uat/`. Role/email fixture:

- Marketing Manager: `manager@easyticket.test`
- BD: `bd@easyticket.test`
- Super Admin: `admin@easyticket.test`

Kata sandi berasal dari `UAT_MANAGER_PASSWORD`, `UAT_BD_PASSWORD`, `UAT_ADMIN_PASSWORD` yang developer isi sendiri. Tidak ada password live dalam export. `UAT_SESSION_KEY` adalah secret server untuk cookie admin bertanda tangan. `UAT_MODE=true` dan origin guard wajib konsisten.

Pada source website, Super Admin bergantung pada identity header tervalidasi dari platform Sites serta allowlist `ADMIN_EMAIL`, `ADMIN_USER_ID`, `ADDITIONAL_ADMIN_EMAIL`. Hosting di luar Sites membutuhkan implementasi auth server/trusted identity proxy yang benar. **Jangan mempercayai identity header yang dapat dikirim langsung oleh pengunjung.** Auth merchant, staff, affiliate dan BD memiliki sesi/password di database; akun production tidak ikut export.

## 5. Database, data dan aset

Source schema/migrasi ikut; dump pelanggan, transaksi, hash password dan sesi production tidak ikut. R2 uploads yang dibuat dari dashboard dan tidak berada di `public/` tidak tersedia di GitHub. Untuk migrasi production, pemilik harus menyiapkan backup D1/R2 melalui jalur privat yang terpisah, memvalidasi jumlah/ID, dan melindungi data pribadi.

Partner Hub memakai Unique Merchant ID/Destination ID dan tabel tambahan untuk assignment, lifecycle, review dan audit. Jangan membuat ulang merchant hanya karena nama berbeda; cocokkan ID dan cabang terlebih dahulu.

Seed JSON historis mempertahankan nama, kategori, wilayah dan ID, tetapi PIC lama, tanggal deal, promo, checklist dan remarks privat dikosongkan. Data historis lengkap harus diimpor dari dokumen internal melalui jalur privat. Snapshot pencocokan katalog UAT adalah **snapshot 27 November**, bukan API sinkronisasi live. Hasil pencocokan tidak otomatis menghubungkan UAT dengan production.

Enam destinasi fiktif UAT untuk menguji submit/revision/approval/publish tetap tersedia. Publikasi UAT hanya untuk testing, tidak membuktikan publikasi di website utama. Flow otomatis initial seeding memerlukan database lokal yang sudah dimigrasikan.

## 6. Email/OTP/e-ticket dan pembayaran

Kode caller dan VPS handler disertakan; deployment VPS, credential dan service configuration aktual tidak disertakan. Baca `docs/VPS-ETICKET-SETUP.md` dan `vps/EMAIL-TEMPLATE-INTEGRATION.md` di aplikasi.

Konfigurasi email/e-ticket dapat melibatkan `ETICKET_VPS_URL`, `ETICKET_VPS_SHARED_SECRET`, `RESEND_API_KEY`, `ETICKET_FROM_EMAIL`, `ETICKET_SITE_ORIGIN`; baca juga penggunaan key di source sesuai komponen. Nilai secret harus dipasang di runtime/secret manager, tidak di browser. Jangan menghubungkan email production saat menguji fixture.

Source pembayaran/checkout tersedia, tetapi koneksi akun payment gateway produksi dan settlement riil bukan bagian yang dapat dipindahkan melalui Git. UAT menonaktifkan pengiriman OTP/email eksternal dan pembayaran nyata. Label paid/check-in simulasi tidak boleh dianggap pendapatan produksi.

## 7. Pemeriksaan

Setelah build dari folder aplikasi:

```sh
# dari apps/partner-hub-uat
node scripts/test-catalog-reconciliation.mjs
node scripts/test-uat226.mjs
```

Test UAT memakai database Miniflare sementara dan password contoh lokal khusus test, bukan credential live. Tes mencakup RBAC, cookie, origin guard, impor 111 nama, Kanban, submit/approve/publish/unpublish dan isolasi pembayaran. Pada export, pemeriksaan project ID disesuaikan untuk manifest template tanpa ID produksi.

Salinan export sudah berhasil dibuild untuk kedua aplikasi; 60 assertion UAT dan validasi pencocokan katalog juga lolos. Test kapasitas checkout pada suite website diperbarui agar tanggal kunjungannya selalu di masa depan, bukan tanggal statik yang sudah lewat. Developer tetap harus menjalankan build/tes ulang di mesin target. Pemeriksaan TypeScript seluruh repository mempunyai diagnostic lama di luar modul Partner Hub; jangan mengklaim seluruh `tsc` bersih hanya berdasarkan build. Review UI manual setelah login tetap diperlukan.

## 8. Checklist melanjutkan

1. Jalankan dua aplikasi memakai database/bucket staging berbeda.
2. Konfigurasikan auth admin yang sesuai target hosting; uji akses tanpa login dan akses lintas merchant/BD.
3. Jalankan regression tests dan customer UAT: OTP, checkout, QR duplikat, e-ticket, refund, role dan review listing.
4. Cocokkan merchant/destinasi existing tanpa overwrite atau duplikasi.
5. Siapkan backup dan rencana migrasi D1/R2 privat.
6. Hubungkan email/payment staging terlebih dahulu dan validasi webhook/idempotency.
7. Deploy production hanya setelah persetujuan pemilik dan UAT. Upload GitHub ini tidak melakukan deployment website utama.

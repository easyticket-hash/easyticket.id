# Endpoint VPS untuk email e-ticket simulasi

Endpoint ini berdiri sendiri di `POST /api/eticket/send`. Jangan mengubah atau mengganti route OTP `POST /api/otp/*` yang sudah berjalan.

## 1. Pasang handler

Salin `vps/eticket-handler.mjs` ke project API VPS. Handler menggunakan Node.js bawaan (`node:crypto`) dan Web `Request`/`Response`; tidak ada dependency baru untuk handler. Route harus menggunakan HTTPS.

Untuk server Express, pasang adapter ini di file entry server. Pasang route sebelum middleware JSON global agar body mentah masih tersedia untuk pemeriksaan tanda tangan:

```js
import express from "express";
import { handleEticketRequest } from "./eticket-handler.mjs";

const app = express();

app.post("/api/eticket/send", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }
  const request = new Request("https://api.easyticket.id/api/eticket/send", {
    method: req.method,
    headers,
    body: req.body,
  });
  const response = await handleEticketRequest(request, process.env);
  res.status(response.status);
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.send(Buffer.from(await response.arrayBuffer()));
});

// Pertahankan route OTP dan middleware server yang sudah ada di bawah ini.
app.use(express.json());
// app.use("/api/otp", existingOtpRouter);
```

Jika server bukan Express, panggil `handleEticketRequest(request, process.env)` dari adapter/framework yang ada; pertahankan body mentah dan jangan buat handler menerima request dari browser.

## 2. Pasang konfigurasi di VPS

Tambahkan ke environment/container secrets VPS, bukan ke source code atau log:

```dotenv
ETICKET_VPS_SHARED_SECRET=<random minimal 32 bytes>
RESEND_API_KEY=<API key Resend yang sudah digunakan VPS>
ETICKET_FROM_EMAIL=EasyTicket <tickets@easyticket.id>
ETICKET_SITE_ORIGIN=https://easyticket-explore-book.khairani0894.chatgpt.site
```

Buat shared secret langsung di VPS, misalnya `openssl rand -hex 32`. Masukkan nilai yang sama pada secret runtime Site dengan nama `ETICKET_VPS_SHARED_SECRET`. Jangan kirim nilainya ke chat, commit file `.env`, atau cetak nilai secret ke log. Di Compose, masukkan melalui environment/secrets deployment yang sudah digunakan server; restart container API setelah mengubah konfigurasi.

## 3. Alur validasi dan pengiriman

- Site membaca pesanan dari D1, memeriksa status checkout simulasi dan bukti OTP terverifikasi/terpakai, lalu menerbitkan QR e-ticket.
- Site menandatangani raw JSON dengan HMAC-SHA256 dan timestamp. VPS membandingkan signature secara constant-time dan menolak timestamp di luar lima menit.
- VPS hanya menerima payload bertanda `simulation_completed`, email/tanggal/total valid, kode tiket unik, asal situs yang diizinkan, dan QR PNG untuk URL e-ticket yang sama. Sender dan Resend key hanya berasal dari environment VPS.
- VPS mengirim melalui Resend memakai idempotency key berdasarkan kode pesanan dan nomor percobaan. D1 membatasi kirim ulang satu kali per menit dan maksimal lima kali per 24 jam.
- Respons `accepted` berarti Resend menerima request, bukan bukti email sudah masuk inbox. Status transaksi tetap simulasi; email dan QR secara eksplisit menyatakan tidak berlaku sebagai bukti pembayaran atau tiket masuk.

## 4. Uji setelah pemasangan

1. Deploy VPS route baru dan pastikan route OTP yang lama tetap berfungsi.
2. Tambahkan `ETICKET_VPS_SHARED_SECRET` sebagai secret di runtime Site. Jangan mulai deployment Site sebelum secret Site dan VPS memakai nilai yang sama.
3. Setelah Site diterbitkan dengan pemanggil VPS, buat satu checkout simulasi dengan email yang sudah diverifikasi OTP.
4. Periksa status email pada halaman e-ticket dan log Resend. Jika status `accepted`, periksa Inbox/Spam; status aplikasi tidak menyatakan delivered.
5. Uji kirim ulang dalam batas yang tertera. Request duplikat untuk percobaan yang sama membawa idempotency key yang sama.

Endpoint tidak menyediakan CORS dan tidak boleh dibuka ke frontend. Pasang rate limit ingress bila tersedia, redaksi header signature dari access log, dan jangan log body karena memuat email serta data pesanan.

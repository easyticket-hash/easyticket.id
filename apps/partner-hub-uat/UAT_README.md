# EasyTicket Partner Hub UAT / source version226

This checkout is an isolated test deployment copied from production source commit fc6a31fd952ea31b71f98d53a5c8e6dde048ba7e. Production source and database are not changed.

Only UAT adapters were added: private test login, signed admin session, deterministic dummy fixtures, host guard, disabled external OTP/email, UAT watermark, and a dummy-only public catalog. No new business features.

Each Site has separately provisioned DB/BUCKET bindings. No production environment values, tokens, database exports, merchant passwords or VPS credentials were copied.

Runtime secrets: UAT_MODE, UAT_EXPECTED_ORIGIN, UAT_SESSION_KEY, UAT_MANAGER_PASSWORD, UAT_BD_PASSWORD, UAT_ADMIN_PASSWORD. Passwords only exist as secrets and hashes; never embed them in the frontend/source.

Start at /uat/. Roles: manager@easyticket.test, bd@easyticket.test, admin@easyticket.test. All sign-in handlers clear the previous role cookies before switching. Outer private Site access remains ChatGPT owner-only.

Six fixtures: UAT Taman Ceria (unassigned), UAT Adventure Park (onboarding), UAT Wisata Siap Listing, UAT Wisata Menunggu Review, UAT Destinasi Live, UAT Destinasi Revisi. A backup BD is available for reassignment testing. Checked-in simulation bookings supply readiness test evidence but real GMV is0.

Workflow: Manager assigns Taman Ceria; BD updates follow-up/tasks and onboarding; BD submits Siap Listing; Super Admin reviews, revises/approves/publishes; Explore UAT shows only published dummy destinations; Unpublish removes them. Original111-row merchant import is disabled on UAT.

All changes persist in the isolated UAT database shared by the test roles. Changing roles is not a data reset. No real email/OTP/delivery or real payment is configured. Do not enter real customer/merchant/payment data.

## PDF merchant dan Kanban
111 entri langsung dari REKAP EASYTICKET.ID - ALL MERCHANT(4).pdf diimpor idempoten ke database UAT. Status, promo, tanggal deal, checklist pemasaran dan remarks 2025 adalah arsip. Semua reaktivasi dimulai Unassigned; nama PIC lama tidak dipakai untuk assignment. Tidak dibuat merchant atau destinasi produksi baru. Enam contoh UAT terpisah lewat filter sumber. Kanban menyimpan assignment dan perpindahan dengan pemeriksaan akses, versi, audit, dan readiness di server. Review/publikasi hanya melalui alur Super Admin.

## Diagram dan pencocokan produksi
Overview menampilkan diagram lingkaran lifecycle, assignment dan pencocokan 111 destinasi PDF. Snapshot database produksi dibaca pada waktu yang tercantum di layar; bukan sinkronisasi realtime. Snapshot hanya memuat nama, ID, slug, wilayah dan status; tidak ada kredensial atau data kontak. Data pencocokan lengkap dibatasi Manager/Super Admin di server. Nama berbeda ditampilkan sebagai kandidat dan tidak menetapkan canonical ID atau mengubah produksi. Daftar dapat difilter dan diekspor CSV.

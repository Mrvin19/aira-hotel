# Materi Presentasi Ujian Praktik — AIRA HOTEL

## Slide 1 — Latar belakang

- Reservasi hotel, pembayaran, dan operasional kamar perlu memakai catatan
  yang konsisten.
- Proses manual dapat menyulitkan pengecekan ketersediaan dan tindak lanjut
  reservasi.
- AIRA HOTEL menghubungkan kanal pemesanan tamu dengan pekerjaan staf hotel.

## Slide 2 — Tujuan sistem

- Menyediakan pengalaman pencarian kamar dan booking untuk tamu.
- Memakai satu inventory dan reservation engine untuk website dan Front Desk.
- Mendukung aktivitas kamar dari assignment sampai housekeeping.
- Menampilkan laporan manajemen tanpa membocorkan PII yang tidak diperlukan.

## Slide 3 — Teknologi

- Next.js 16 App Router, React 19, TypeScript, dan Tailwind CSS 4.
- Prisma ORM 7 dan MySQL/MariaDB lokal melalui Laragon.
- Better Auth untuk autentikasi staf; role dan permission diperiksa di server.
- Vitest untuk unit dan integration test.

## Slide 4 — Fitur utama

- Website hotel, katalog kamar, pencarian availability, dan reservasi.
- Hold reservasi 30 menit dan inventory room-night bersama.
- Pembayaran Midtrans yang diverifikasi server serta pencatatan pembayaran
  offline oleh staf berwenang.
- Room directory, assignment, check-in/check-out, housekeeping, dan maintenance.
- Dashboard Manager, laporan periodik, serta export CSV dengan pembatasan akses.

## Slide 5 — Workflow demo

1. Tamu memilih tanggal dan melihat availability database.
2. Tamu mengirim booking; sistem membuat hold `PENDING_PAYMENT`.
3. Front Desk memverifikasi pembayaran melalui jalur yang tersedia.
4. Staf menetapkan kamar fisik dan melakukan check-in.
5. Check-out membuat housekeeping task; tim menyelesaikan cleaning dan
   inspection.
6. Manager melihat laporan; Admin mengelola akun dan room directory.

## Slide 6 — Keamanan dan database

- MySQL adalah sumber data untuk reservasi, pembayaran, dan status operasional.
- Perubahan transaksi memakai validasi server dan transaksi database sesuai
  alur domain.
- Permission role diperiksa di server untuk halaman dan endpoint.
- Public booking tidak mengembalikan nama atau kontak tamu; akses booking
  memerlukan OTP.
- Audit event disimpan untuk aktivitas provisioning dan finansial yang relevan.

## Slide 7 — Laporan dan kebijakan

- Cash Collection dihitung berdasarkan pembayaran `PAID` pada tanggal bayar.
- Recognized Revenue memakai nightly-rate snapshot berdasarkan tanggal inap.
- Refund hanya dihitung saat status `COMPLETED` dan ditampilkan terpisah.
- Data pengeluaran operasional belum tersedia, jadi operating profit tidak
  dihitung.

## Slide 8 — Batasan dan kesiapan

- Midtrans Sandbox belum dapat diuji tanpa kredensial lokal dan webhook.
- Pengiriman email OTP perlu provider dan sender yang dikonfigurasi.
- Room type mapping harus disetujui Admin/operator; bulk generation tidak
  dijalankan dalam QA ini.
- Automated MySQL tests lulus, tetapi role browser E2E belum dijalankan karena
  sesi akun role dan kredensial demo tidak tersedia.

## Slide 9 — Kesimpulan

AIRA HOTEL mengintegrasikan booking, pembayaran, siklus kamar, akses role, dan
pelaporan dalam satu aplikasi. Demonstrasi operasional penuh memerlukan akun
untuk setiap role, persetujuan setup kamar, dan konfigurasi integrasi eksternal
yang dibutuhkan.

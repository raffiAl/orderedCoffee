# orderedCoffee

POS sederhana untuk satu coffee shop: pelanggan scan QR meja, pilih menu (dengan modifier), bayar di kasir, lalu dapat notifikasi **pesanan siap diambil** lewat Web Push (gratis) plus layar TV counter sebagai fallback.

## Fitur

- **Pelanggan** (`/t/<kode-meja>`): menu per kategori, modifier (gula, es, extra), catatan, keranjang, checkout nama, status pesanan live.
- **Notifikasi**: Web Push (VAPID, tanpa layanan berbayar) saat pesanan diterima, siap diambil, ditolak (dengan alasan), atau kedaluwarsa + chime & getar. Fallback layar TV.
- **Kasir** (`/kasir`): board Baru / Diproses / Siap, terima & proses, tolak dengan alasan, tandai siap (kirim push), sudah diambil, bunyi order baru, omzet & riwayat hari ini. Dashboard juga mengecek pesanan kedaluwarsa tiap ~15 detik dan mengirim push "kedaluwarsa".
- **Rekap & Histori** (`/kasir/rekap`): pilih tanggal (Hari ini/Kemarin/date picker), lihat omzet dari pesanan diambil, rata-rata transaksi, jumlah item terjual, menu terlaris, breakdown status, dan histori semua pesanan hari itu.
- **Kelola Menu** (`/kasir/menu`): tambah/edit/hapus menu, atur harga & kategori, tandai menu habis/tersedia, dan kelola modifier (grup + opsi) langsung dari dashboard.
- **Meja & QR** (`/kasir/meja`): tambah/edit/nonaktifkan/hapus meja, preview QR, unduh QR PNG per meja; `/kasir/qr` untuk cetak massal semua meja aktif.
- **Layar TV** (`/display`): daftar kode pesanan siap diambil + highlight pesanan baru siap + bunyi.
- **Tema**: mode terang/gelap mengikuti setelan sistem (`prefers-color-scheme`); layar TV selalu gelap dan halaman cetak QR selalu terang.
- Kode pesanan harian `#<huruf hari A–G>-<nomor>`, auto-expire 30 menit setelah siap, RLS Supabase (anon tidak bisa baca tabel langsung, aksi staff dibatasi email `STAFF_EMAIL`).
- **Hardening**: `create_order` membatasi laju pesanan per meja (cooldown nama sama 8 detik, maks 5 pesanan aktif per meja, maks 15 pesanan/10 menit per meja) dan menolak harga akhir negatif.

## Stack

Next.js 16 (App Router, Turbopack, `cacheComponents`), React 19, Tailwind CSS v4, Supabase (Postgres + Auth, tanpa Realtime — polling), `web-push`, `qrcode`.

## Menjalankan

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Login kasir di `/kasir/login` dengan user Supabase Auth yang emailnya sama dengan `STAFF_EMAIL` (buat user-nya di Supabase Dashboard → Authentication → Users, jangan aktifkan signup publik).

Web Push hanya berfungsi di secure context: `http://localhost` atau HTTPS (deploy/tunnel). Di iPhone (iOS 16.4+), situs harus ditambahkan ke Layar Utama dari halaman menu (`/t/<kode>`) atau status pesanan (`/order/<id>`), lalu dibuka dari ikon Layar Utama supaya manifest dengan `start_url` halaman tersebut terpakai dan notifikasi bisa diaktifkan. Jangan tambah dari halaman utama `/`.

## Environment Variables

Salin `.env.example` menjadi `.env.local` lalu isi:

| Variabel | Keterangan |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable/anon key Supabase |
| `SUPABASE_SECRET_KEY` | Secret/service key Supabase (server only) |
| `STAFF_EMAIL` | Email akun kasir yang diizinkan |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public key VAPID untuk Web Push |
| `VAPID_PRIVATE_KEY` | Private key VAPID (server only) |
| `VAPID_SUBJECT` | `https://domain-kamu` atau `mailto:email@domain-valid` — jangan pakai `localhost` / domain `.local` (Apple menolak dengan `BadJwtToken`) |
| `SMOKE_STAFF_PASSWORD` | Opsional, hanya untuk script smoke test lokal |

Generate pasangan VAPID:

```bash
npx web-push generate-vapid-keys
```

## Database

Jalankan file SQL berikut berurutan di Supabase SQL Editor:

1. `supabase/migrations/0001_init.sql` — tabel, RLS, RPC, seed 6 meja & 15 menu.
2. `supabase/migrations/0002_grants.sql` — grant role API untuk tabel yang dibuat lewat SQL Editor.
3. `supabase/migrations/0003_fix_order_counter.sql` — alokasi kode pesanan aman walau counter harian hilang/tertinggal.
4. `supabase/migrations/0004_harden_create_order.sql` — rate limit `create_order` per meja + tolak harga akhir negatif.

Kode meja hasil seed: `m1-4h7k`, `m2-9p2x`, `m3-6t3w`, `m4-8z5r`, `m5-3n7q`, `m6-2c9v` (Meja 01–06).

## Tes

Dengan dev server berjalan:

```bash
node --env-file=.env.local scripts/smoke.mjs
```

Base URL bisa diganti lewat `SMOKE_BASE` (default `http://localhost:3100`). Data tes otomatis dibersihkan.

## Deploy

Push ke GitHub lalu import repo di Vercel. Set semua env di Project Settings (kecuali `SMOKE_STAFF_PASSWORD`), dengan `VAPID_SUBJECT` memakai domain HTTPS Vercel (mis. `https://ordered-coffee.vercel.app`), lalu redeploy supaya nilai `NEXT_PUBLIC_*` ter-inline.

Catatan operasional: pesanan `ready` yang lewat 30 menit ditandai kedaluwarsa + dikirimi push saat dashboard kasir terbuka (endpoint staff `/api/kasir/expire` dipanggil berkala oleh dashboard) atau saat pelanggan/layar TV melakukan polling.

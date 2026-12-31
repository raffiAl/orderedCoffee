import Link from "next/link";
import { Brand } from "@/components/Brand";
import { HomeResume } from "@/components/HomeResume";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-5 pt-6 pb-14">
      <header className="flex items-center justify-between">
        <Brand className="text-lg" />
        <Link
          href="/kasir"
          className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-semibold text-espresso"
        >
          Masuk Kasir
        </Link>
      </header>

      <section className="flex flex-1 flex-col justify-center py-14">
        <p className="mb-3 w-fit rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-accent">
          Pesan dari meja · Bayar di kasir · Diambil saat siap
        </p>
        <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          Kopimu siap, HP-mu langsung{" "}
          <span className="text-accent">berbunyi.</span>
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-mocha">
          Scan QR di meja, pilih menu, lalu tunjukkan kode pesanan ke kasir. Begitu pesanan selesai
          dibuat, notifikasi masuk ke HP dan kode pesananmu muncul di layar counter — tidak perlu
          bolak-balik mengecek.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-espresso/5 bg-paper p-4 shadow-sm">
            <span className="text-xs font-bold text-accent">01</span>
            <h2 className="mt-1 font-semibold">Scan & pesan</h2>
            <p className="mt-1 text-sm leading-relaxed text-mocha">
              Scan QR di meja, pilih menu dan varian (less ice, extra shot, catatan), lalu kirim
              pesanan dengan namamu.
            </p>
          </div>
          <div className="rounded-2xl border border-espresso/5 bg-paper p-4 shadow-sm">
            <span className="text-xs font-bold text-accent">02</span>
            <h2 className="mt-1 font-semibold">Bayar di kasir</h2>
            <p className="mt-1 text-sm leading-relaxed text-mocha">
              Sebutkan kode pesanan ke kasir. Setelah dibayar, kasir menandai pesananmu mulai
              disiapkan.
            </p>
          </div>
          <div className="rounded-2xl border border-espresso/5 bg-paper p-4 shadow-sm">
            <span className="text-xs font-bold text-accent">03</span>
            <h2 className="mt-1 font-semibold">Tunggu notif</h2>
            <p className="mt-1 text-sm leading-relaxed text-mocha">
              HP berbunyi dan layar counter menampilkan kodemu begitu pesanan siap diambil.
            </p>
          </div>
        </div>

        <HomeResume />

        <p className="mt-6 rounded-2xl border border-latte/60 bg-paper/70 px-4 py-3 text-xs leading-relaxed text-mocha">
          <span className="font-semibold text-espresso">Untuk staff:</span> kelola pesanan di{" "}
          <Link href="/kasir" className="font-semibold text-accent underline underline-offset-2">
            Dashboard Kasir
          </Link>
          , tampilkan daftar siap diambil di{" "}
          <Link href="/display" className="font-semibold text-accent underline underline-offset-2">
            Layar TV
          </Link>
          , dan cetak QR meja di{" "}
          <Link href="/kasir/qr" className="font-semibold text-accent underline underline-offset-2">
            QR Meja
          </Link>
          .
        </p>
      </section>

      <footer className="border-t border-latte/50 pt-4 text-xs text-mocha/70">
        orderedCoffee · dibayar di kasir · notifikasi Web Push gratis
      </footer>
    </main>
  );
}

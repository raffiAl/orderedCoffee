"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";

type TableRow = { code: string; label: string };

export function QrPrintClient() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [origin, setOrigin] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!active) return;
      if (!sessionData.session) {
        router.replace("/kasir/login");
        return;
      }
      setAuthChecked(true);

      const { data, error: tableError } = await supabase
        .from("tables")
        .select("code, label")
        .eq("is_active", true)
        .order("label");
      if (!active) return;
      if (tableError) {
        setError(`Gagal memuat meja: ${tableError.message}`);
        return;
      }

      const rows = (data ?? []) as TableRow[];
      const base = window.location.origin;
      setOrigin(base);
      setTables(rows);

      const entries = await Promise.all(
        rows.map(async (row) => {
          const url = `${base}/t/${row.code}`;
          try {
            const dataUrl = await QRCode.toDataURL(url, {
              width: 480,
              margin: 1,
              color: { dark: "#2a1c14", light: "#fffdf9" },
            });
            return [row.code, dataUrl] as const;
          } catch {
            return [row.code, ""] as const;
          }
        }),
      );
      if (active) setQrMap(Object.fromEntries(entries));
    })();
    return () => {
      active = false;
    };
  }, [router]);

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
      </main>
    );
  }

  return (
    <main className="theme-light min-h-screen w-full bg-cream">
      <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-12">
      <header className="print-hidden mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Brand href="/kasir" className="text-lg" />
          <h1 className="text-2xl font-bold tracking-tight">QR Meja</h1>
          <p className="text-xs text-mocha">
            Cetak dan tempel di tiap meja. QR mengarah ke {origin || "alamat aplikasi ini"}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/kasir"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            ← Dashboard
          </Link>
          <Link
            href="/kasir/meja"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Kelola meja
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream"
          >
            Cetak
          </button>
        </div>
      </header>

      {error && (
        <p className="mb-4 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">{error}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((table) => (
          <div
            key={table.code}
            className="break-inside-avoid rounded-2xl border border-espresso/10 bg-paper p-4 text-center"
          >
            <p className="text-lg font-bold">{table.label}</p>
            <p className="mb-2 text-xs text-mocha">Scan untuk lihat menu & pesan</p>
            {qrMap[table.code] ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrMap[table.code]}
                alt={`QR ${table.label}`}
                className="mx-auto h-48 w-48"
              />
            ) : (
              <div className="mx-auto flex h-48 w-48 items-center justify-center text-xs text-mocha">
                Memuat QR…
              </div>
            )}
            <p className="mt-2 text-[11px] font-medium">orderedCoffee</p>
            <p className="mt-1 break-all font-mono text-[10px] text-mocha/70">
              {origin}/t/{table.code}
            </p>
          </div>
        ))}
      </div>

      {tables.length === 0 && !error && (
        <p className="mt-8 text-center text-sm text-mocha">Belum ada meja aktif.</p>
      )}
      </div>
    </main>
  );
}

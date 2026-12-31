"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type RecentOrder = { id?: string; code?: string };

type ResumeState = { kind: "idle" | "recent" | "standalone-setup" | "standalone-redirect"; order?: RecentOrder };

export function HomeResume() {
  const router = useRouter();
  const [state, setState] = useState<ResumeState>({ kind: "idle" });

  useEffect(() => {
    let active = true;
    (async () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      let first: RecentOrder | undefined;
      try {
        const raw = window.localStorage.getItem("orderedCoffee:orders");
        const stored = raw ? (JSON.parse(raw) as RecentOrder[]) : [];
        first = Array.isArray(stored)
          ? stored.find((o) => typeof o?.id === "string")
          : undefined;
      } catch {
        first = undefined;
      }

      if (standalone && first?.id) {
        router.replace(`/order/${first.id}`);
        return;
      }
      if (!active) return;
      if (standalone) setState({ kind: "standalone-setup" });
      else if (first?.id) setState({ kind: "recent", order: first });
    })();
    return () => {
      active = false;
    };
  }, [router]);

  if (state.kind === "recent" && state.order?.id) {
    return (
      <p className="mt-6 text-sm">
        <Link
          href={`/order/${state.order.id}`}
          className="font-semibold text-accent underline underline-offset-2"
        >
          Lanjutkan pesanan terakhir{state.order.code ? ` #${state.order.code}` : ""} →
        </Link>
      </p>
    );
  }

  if (state.kind === "standalone-setup") {
    return (
      <p className="mt-6 rounded-2xl border border-latte/60 bg-paper px-4 py-3 text-xs leading-relaxed text-mocha">
        <span className="font-semibold text-espresso">Belum ada meja tersimpan di ikon ini.</span>{" "}
        Buka QR meja lewat kamera di Safari, lalu tap Share → Add to Home Screen dari halaman
        menu supaya ikon membuka meja kamu langsung. Notifikasi iPhone hanya bisa aktif saat
        aplikasi dibuka dari ikon Layar Utama.
      </p>
    );
  }

  return null;
}

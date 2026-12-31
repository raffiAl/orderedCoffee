"use client";

import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";
import { audioUnlocked, playChime, unlockAudio } from "@/lib/chime";
import type { ReadyOrder } from "@/lib/types";

export function DisplayClient() {
  const [orders, setOrders] = useState<ReadyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const [clock, setClock] = useState("");
  const [audioReady, setAudioReady] = useState(false);
  const [freshCodes, setFreshCodes] = useState<string[]>([]);
  const knownRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Intl.DateTimeFormat("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZone: "Asia/Jakarta",
        }).format(new Date()),
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      setAudioReady(audioUnlocked());
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const { data, error } = await supabase.rpc("get_ready_orders");
        if (!active) return;
        if (error || !data) {
          setConnectionLost(true);
        } else {
          setConnectionLost(false);
          const rows = data as ReadyOrder[];
          const codes = rows.map((r) => r.code);

          if (knownRef.current === null) {
            knownRef.current = new Set(codes);
          } else {
            const fresh = codes.filter((c) => !knownRef.current?.has(c));
            if (fresh.length > 0) {
              playChime("ding");
              setFreshCodes((prev) => Array.from(new Set([...prev, ...fresh])));
            }
            knownRef.current = new Set(codes);
          }

          setOrders(rows);
          setLoading(false);
        }
      } catch {
        if (active) {
          setConnectionLost(true);
          setLoading(false);
        }
      }
      if (active) timer = setTimeout(poll, 3000);
    }

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (freshCodes.length === 0) return;
    const timer = setTimeout(() => {
      setFreshCodes((prev) => prev.filter((code) => !freshCodes.includes(code)));
    }, 12000);
    return () => clearTimeout(timer);
  }, [freshCodes]);

  return (
    <main className="theme-dark flex min-h-screen flex-col bg-espresso px-6 py-6 text-cream">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-cream/10 pb-4">
        <div className="flex items-center gap-4">
          <Brand href={null} light className="text-2xl" />
          <span className="rounded-full bg-accent/20 px-4 py-1 text-sm font-semibold uppercase tracking-widest text-[#f0b58e]">
            Pesanan siap diambil
          </span>
        </div>
        <div className="flex items-center gap-4">
          {connectionLost && (
            <span className="animate-soft-pulse rounded-full bg-accent/25 px-3 py-1 text-xs font-medium text-[#f5c5a5]">
              Menyambung ulang…
            </span>
          )}
          <span className="font-mono text-2xl font-semibold tracking-tight">{clock}</span>
        </div>
      </header>

      <section className="flex flex-1 flex-col justify-center py-6">
        {loading ? (
          <div className="flex justify-center">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-cream/20 border-t-cream" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center">
            <p className="text-5xl font-bold tracking-tight text-cream/85 sm:text-6xl">
              Belum ada pesanan siap
            </p>
            <p className="mt-4 text-xl text-cream/45">
              Pesanan yang sudah selesai dibuat akan muncul otomatis di layar ini.
            </p>
          </div>
        ) : (
          <div
            className={`grid gap-5 ${
              orders.length > 4 ? "sm:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2"
            }`}
          >
            {orders.map((order) => {
              const isFresh = freshCodes.includes(order.code);
              return (
                <article
                  key={order.code}
                  className={`animate-pop flex items-center justify-between gap-4 rounded-3xl border px-7 py-6 ${
                    isFresh
                      ? "animate-ring-ready border-[#9bd3ad] bg-[#3b2a1e]"
                      : "border-cream/10 bg-[#33251c]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-6xl font-bold leading-none tracking-tight text-[#f0b58e] sm:text-7xl">
                      #{order.code}
                    </p>
                    <p className="mt-3 truncate text-3xl font-semibold">{order.customer_name}</p>
                    {order.table_label && (
                      <p className="mt-1 text-lg text-cream/50">{order.table_label}</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-4 py-2 text-base font-bold ${
                      isFresh ? "bg-leaf text-white" : "bg-cream/10 text-cream/70"
                    }`}
                  >
                    {isFresh ? "BARU SIAP" : "SIAP"}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="flex items-center justify-between gap-4 border-t border-cream/10 pt-3 text-xs text-cream/40">
        <span>Ambil pesananmu di kasir dan sebutkan kode atau nama.</span>
        <span>
          {!audioReady ? "Klik di mana saja untuk mengaktifkan suara · " : ""}
          Tekan F11 untuk layar penuh
        </span>
      </footer>
    </main>
  );
}

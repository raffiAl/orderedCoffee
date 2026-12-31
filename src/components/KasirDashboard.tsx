"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";
import { audioUnlocked, playChime, unlockAudio } from "@/lib/chime";
import { formatClock, formatRupiah, isSameJakartaDay, minutesSince } from "@/lib/format";
import { pushPermission } from "@/lib/push-client";
import type { KasirOrder, OrderStatus } from "@/lib/types";

type TargetStatus = "accepted" | "rejected" | "ready" | "picked";

const STATUS_PILL: Record<OrderStatus, string> = {
  pending: "bg-accent/15 text-accent",
  accepted: "bg-latte/40 text-mocha",
  ready: "bg-leaf/15 text-leaf",
  picked: "bg-espresso/10 text-mocha",
  rejected: "bg-accent/15 text-accent",
  expired: "bg-latte/40 text-mocha",
};

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: "Baru",
  accepted: "Diproses",
  ready: "Siap",
  picked: "Diambil",
  rejected: "Ditolak",
  expired: "Kedaluwarsa",
};

const QUICK_REASONS = ["Bahan habis", "Menu tidak tersedia", "Pesanan tidak valid"];

function tableLabel(row: KasirOrder): string {
  const t = row.tables;
  if (!t) return "-";
  if (Array.isArray(t)) return t[0]?.label ?? "-";
  return t.label;
}

function showBrowserNotification(title: string, body: string, tag: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = { body, tag, icon: "/icons/icon-192.png" };
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistration("/")
        .then((reg) => {
          if (reg) return reg.showNotification(title, options);
          try {
            new Notification(title, options);
          } catch {
            // abaikan
          }
        })
        .catch(() => {});
      return;
    }
    new Notification(title, options);
  } catch {
    // abaikan
  }
}

export function KasirDashboard() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [orders, setOrders] = useState<KasirOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [audioReady, setAudioReady] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    () => pushPermission(),
  );

  const knownPendingRef = useRef<Set<string> | null>(null);
  const sessionRef = useRef<Session | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const onPointer = () => {
      unlockAudio();
      setAudioReady(audioUnlocked());
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace("/kasir/login");
        return;
      }
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!nextSession) {
        router.replace("/kasir/login");
      } else {
        setSession(nextSession);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  const fetchOrders = async () => {
    if (!sessionRef.current) return;
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, code, customer_name, status, total, reject_reason, created_at, accepted_at, ready_at, picked_at, rejected_at, expired_at, tables(label), order_items(name, quantity, unit_price, options, note)",
      )
      .order("created_at", { ascending: false })
      .limit(150);

    if (error) {
      setFetchError(`Gagal memuat pesanan: ${error.message}`);
      setLoadingOrders(false);
      return;
    }

    const rows = (data ?? []) as unknown as KasirOrder[];
    const pendingIds = rows.filter((r) => r.status === "pending").map((r) => r.id);

    if (knownPendingRef.current === null) {
      knownPendingRef.current = new Set(pendingIds);
    } else {
      const fresh = pendingIds.filter((id) => !knownPendingRef.current?.has(id));
      if (fresh.length > 0) {
        playChime("newOrder");
        for (const order of rows.filter((r) => fresh.includes(r.id)).slice(0, 3)) {
          showBrowserNotification(
            `Pesanan baru #${order.code}`,
            `${order.customer_name} · ${tableLabel(order)} · ${formatRupiah(order.total)}`,
            `kasir-${order.id}`,
          );
        }
      }
      knownPendingRef.current = new Set(pendingIds);
    }

    setOrders(rows);
    setFetchError(null);
    setLoadingOrders(false);
  };

  useEffect(() => {
    if (!session) return;
    let active = true;
    let lastExpire = 0;
    const tick = () => {
      if (!active) return;
      void fetchOrders();

      const token = sessionRef.current?.access_token;
      if (token && Date.now() - lastExpire >= 15000) {
        lastExpire = Date.now();
        void fetch("/api/kasir/expire", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((res) => (res.ok ? (res.json() as Promise<{ expired?: number }>) : null))
          .then((json) => {
            if (active && json && (json.expired ?? 0) > 0) void fetchOrders();
          })
          .catch(() => {});
      }
    };
    tick();
    const interval = setInterval(tick, 2500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session]);

  async function updateStatus(id: string, status: TargetStatus, reason?: string) {
    const token = sessionRef.current?.access_token;
    if (!token) {
      router.replace("/kasir/login");
      return;
    }
    setBusyId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/kasir/orders/${id}/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, reason }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error ?? "Gagal memperbarui pesanan.");
        return;
      }
      setRejectingId(null);
      setRejectReason("");
      await fetchOrders();
    } catch {
      setActionError("Gagal menghubungi server. Periksa koneksi internet.");
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/kasir/login");
  }

  async function enableBrowserNotification() {
    if (typeof Notification === "undefined") return;
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission === "granted") {
        unlockAudio();
        playChime("ding");
      }
    } catch {
      // abaikan
    }
  }

  function testSound() {
    unlockAudio();
    window.setTimeout(() => {
      playChime("newOrder");
      setAudioReady(audioUnlocked());
    }, 30);
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
      </main>
    );
  }

  const pending = orders.filter((o) => o.status === "pending");
  const accepted = orders.filter((o) => o.status === "accepted");
  const ready = orders.filter((o) => o.status === "ready");
  const history = orders.filter(
    (o) =>
      (o.status === "picked" || o.status === "rejected" || o.status === "expired") &&
      isSameJakartaDay(o.created_at),
  );
  const revenueToday = history
    .filter((o) => o.status === "picked")
    .reduce((sum, o) => sum + o.total, 0);

  function renderAction(order: KasirOrder) {
    const busy = busyId === order.id;
    if (order.status === "pending") {
      if (rejectingId === order.id) {
        return (
          <div className="mt-3 rounded-xl border border-accent/25 bg-accent/5 p-3">
            <p className="text-xs font-semibold text-espresso">Alasan menolak pesanan</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setRejectReason(reason)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] ${
                    rejectReason === reason
                      ? "border-espresso bg-espresso text-cream"
                      : "border-latte bg-paper text-mocha"
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={120}
              placeholder="Tulis alasan…"
              className="mt-2 w-full rounded-lg border border-latte bg-paper px-3 py-2 text-xs outline-none focus:border-espresso"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={busy || rejectReason.trim().length === 0}
                onClick={() => void updateStatus(order.id, "rejected", rejectReason.trim())}
                className="flex-1 rounded-full bg-accent py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Memproses…" : "Konfirmasi tolak"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRejectingId(null);
                  setRejectReason("");
                }}
                className="rounded-full border border-latte px-4 py-2 text-xs font-medium text-mocha"
              >
                Batal
              </button>
            </div>
          </div>
        );
      }
      return (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void updateStatus(order.id, "accepted")}
            className="flex-1 rounded-full bg-espresso py-2.5 text-xs font-semibold text-cream transition active:scale-[0.99] disabled:opacity-60"
          >
            {busy ? "Memproses…" : "Terima & proses"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setRejectingId(order.id);
              setRejectReason("");
            }}
            className="rounded-full border border-accent/40 px-4 py-2.5 text-xs font-semibold text-accent"
          >
            Tolak
          </button>
        </div>
      );
    }
    if (order.status === "accepted") {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => void updateStatus(order.id, "ready")}
          className="mt-3 w-full rounded-full bg-leaf py-2.5 text-xs font-semibold text-white transition active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "Memproses…" : "Tandai siap (kirim notif)"}
        </button>
      );
    }
    if (order.status === "ready") {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => void updateStatus(order.id, "picked")}
          className="mt-3 w-full rounded-full border border-espresso py-2.5 text-xs font-semibold text-espresso transition active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "Memproses…" : "Sudah diambil"}
        </button>
      );
    }
    return null;
  }

  function renderCard(order: KasirOrder) {
    const minutes = minutesSince(
      order.status === "ready" ? order.ready_at : order.status === "accepted" ? order.accepted_at : order.created_at,
    );
    return (
      <article
        key={order.id}
        className={`animate-pop rounded-2xl border bg-paper p-4 shadow-sm ${
          order.status === "ready" ? "border-leaf/40" : "border-espresso/5"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-lg font-bold leading-none">#{order.code}</p>
            <p className="mt-1 text-sm font-semibold">{order.customer_name}</p>
            <p className="text-xs text-mocha">
              {tableLabel(order)} · {formatClock(order.created_at)}
              {minutes > 0 && ` · ${minutes} mnt`}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_PILL[order.status]}`}
          >
            {STATUS_TEXT[order.status]}
          </span>
        </div>

        <ul className="mt-3 flex flex-col gap-2 border-t border-latte/40 pt-3">
          {order.order_items.map((item, idx) => (
            <li key={`${item.name}-${idx}`} className="text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold">
                  {item.quantity}× {item.name}
                </span>
                <span className="shrink-0 text-mocha">
                  {formatRupiah(item.unit_price * item.quantity)}
                </span>
              </div>
              {item.options.length > 0 && (
                <p className="mt-0.5 leading-relaxed text-mocha">
                  {item.options.map((o) => o.name).join(" · ")}
                </p>
              )}
              {item.note && <p className="mt-0.5 italic text-accent">Catatan: {item.note}</p>}
            </li>
          ))}
        </ul>

        <div className="mt-3 flex items-center justify-between border-t border-latte/40 pt-2.5">
          <span className="text-xs text-mocha">Total</span>
          <span className="text-sm font-bold">{formatRupiah(order.total)}</span>
        </div>

        {order.status === "pending" && (
          <p className="mt-2 rounded-lg bg-accent/10 px-2.5 py-1.5 text-[11px] text-accent">
            Pastikan pelanggan sudah membayar sebelum diterima.
          </p>
        )}
        {order.status === "accepted" && (
          <p className="mt-2 text-[11px] text-mocha/80">
            Notif &quot;diterima&quot; sudah dikirim ke pelanggan.
          </p>
        )}
        {order.status === "ready" && (
          <p className="mt-2 text-[11px] text-leaf">
            Notif &quot;siap diambil&quot; sudah dikirim. Muncul juga di layar TV.
          </p>
        )}

        {renderAction(order)}
      </article>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 pt-5 pb-16">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Brand href={null} className="text-lg" />
          <h1 className="text-2xl font-bold tracking-tight">Dashboard Kasir</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/display"
            target="_blank"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Layar TV
          </Link>
          <Link
            href="/kasir/rekap"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Rekap
          </Link>
          <Link
            href="/kasir/menu"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Kelola Menu
          </Link>
          <Link
            href="/kasir/meja"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Meja & QR
          </Link>
          <Link
            href="/kasir/qr"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Cetak QR
          </Link>
          <button
            type="button"
            onClick={testSound}
            className={`rounded-full border px-4 py-2 text-xs font-medium ${
              audioReady
                ? "border-leaf/40 bg-leaf/10 text-leaf"
                : "border-accent/40 bg-accent/10 text-accent"
            }`}
          >
            {audioReady ? "Tes bunyi" : "Aktifkan bunyi"}
          </button>
          {notifPermission === "default" && (
            <button
              type="button"
              onClick={() => void enableBrowserNotification()}
              className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
            >
              Aktifkan notif browser
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream"
          >
            Keluar
          </button>
        </div>
      </header>

      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-accent/20 bg-paper p-3">
          <p className="text-xs text-mocha">Pesanan baru</p>
          <p className="text-2xl font-bold text-accent">{pending.length}</p>
        </div>
        <div className="rounded-2xl border border-espresso/5 bg-paper p-3">
          <p className="text-xs text-mocha">Sedang disiapkan</p>
          <p className="text-2xl font-bold">{accepted.length}</p>
        </div>
        <div className="rounded-2xl border border-leaf/20 bg-paper p-3">
          <p className="text-xs text-mocha">Siap diambil</p>
          <p className="text-2xl font-bold text-leaf">{ready.length}</p>
        </div>
        <div className="rounded-2xl border border-espresso/5 bg-paper p-3">
          <p className="text-xs text-mocha">Omzet hari ini</p>
          <p className="text-lg font-bold leading-8">{formatRupiah(revenueToday)}</p>
        </div>
      </section>

      {actionError && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="font-semibold">
            Tutup
          </button>
        </div>
      )}
      {fetchError && (
        <div className="mb-4 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">
          {fetchError}
        </div>
      )}

      {loadingOrders ? (
        <div className="flex flex-1 items-center justify-center py-16">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-latte border-t-espresso" />
        </div>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <section>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                Baru <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-accent">{pending.length}</span>
              </h2>
              <p className="mb-2 text-[11px] text-mocha">Menunggu pembayaran di kasir.</p>
              <div className="flex flex-col gap-3">
                {pending.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
                    Belum ada pesanan baru.
                  </p>
                ) : (
                  pending.map(renderCard)
                )}
              </div>
            </section>

            <section>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                Diproses{" "}
                <span className="rounded-full bg-latte/40 px-2 py-0.5 text-xs text-mocha">
                  {accepted.length}
                </span>
              </h2>
              <p className="mb-2 text-[11px] text-mocha">Sedang dibuat barista.</p>
              <div className="flex flex-col gap-3">
                {accepted.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
                    Tidak ada yang sedang disiapkan.
                  </p>
                ) : (
                  accepted.map(renderCard)
                )}
              </div>
            </section>

            <section>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                Siap diambil{" "}
                <span className="rounded-full bg-leaf/15 px-2 py-0.5 text-xs text-leaf">
                  {ready.length}
                </span>
              </h2>
              <p className="mb-2 text-[11px] text-mocha">
                Otomatis kedaluwarsa 30 menit setelah siap.
              </p>
              <div className="flex flex-col gap-3">
                {ready.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
                    Belum ada pesanan siap.
                  </p>
                ) : (
                  ready.map(renderCard)
                )}
              </div>
            </section>
          </div>

          <section className="mt-8">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-sm font-bold">Riwayat hari ini</h2>
              <span className="text-xs text-mocha">{history.length} pesanan selesai</span>
            </div>
            {history.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
                Belum ada riwayat hari ini.
              </p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-espresso/5 bg-paper">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cream/70 text-mocha">
                    <tr>
                      <th className="px-3 py-2 font-medium">Kode</th>
                      <th className="px-3 py-2 font-medium">Nama</th>
                      <th className="px-3 py-2 font-medium">Meja</th>
                      <th className="px-3 py-2 font-medium">Waktu</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((order) => (
                      <tr key={order.id} className="border-t border-latte/40">
                        <td className="px-3 py-2 font-mono font-semibold">#{order.code}</td>
                        <td className="px-3 py-2">{order.customer_name}</td>
                        <td className="px-3 py-2 text-mocha">{tableLabel(order)}</td>
                        <td className="px-3 py-2 text-mocha">
                          {formatClock(order.picked_at ?? order.rejected_at ?? order.expired_at ?? order.created_at)}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_PILL[order.status]}`}>
                            {STATUS_TEXT[order.status]}
                          </span>
                          {order.status === "rejected" && order.reject_reason && (
                            <span className="ml-1 text-[11px] text-mocha">({order.reject_reason})</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">{formatRupiah(order.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";
import {
  enablePush,
  getExistingPushSubscription,
  INSECURE_CONTEXT_REASON,
  iosNeedsInstallHint,
  isInsecureContext,
  isIOS,
  isStandalonePwa,
  pushPermission,
} from "@/lib/push-client";
import { playChime, unlockAudio } from "@/lib/chime";
import { formatClock, formatRupiah } from "@/lib/format";
import { STATUS_LABEL, type OrderStatus, type OrderStatusResponse } from "@/lib/types";

type PushUiState = "idle" | "enabling" | "enabled" | "error" | "unsupported" | "denied";

const FINAL_STATUSES: OrderStatus[] = ["picked", "rejected", "expired"];

const STATUS_COPY: Record<OrderStatus, { title: string; detail: string }> = {
  pending: {
    title: "Menunggu pembayaran",
    detail: "Tunjukkan kode pesanan ini ke kasir untuk membayar. Setelah dibayar, pesanan mulai disiapkan.",
  },
  accepted: {
    title: "Sedang disiapkan",
    detail: "Pembayaran diterima. Barista sedang membuat pesananmu. Santai dulu, nanti kami kabari lagi.",
  },
  ready: {
    title: "Pesanan siap diambil!",
    detail: "Ambil pesananmu di kasir dan sebutkan kode atau nama kamu.",
  },
  picked: {
    title: "Sudah diambil",
    detail: "Selamat menikmati! Sampai jumpa di pesanan berikutnya.",
  },
  rejected: {
    title: "Pesanan ditolak",
    detail: "Silakan tanyakan ke kasir untuk info lebih lanjut.",
  },
  expired: {
    title: "Pesanan kedaluwarsa",
    detail: "Pesanan tidak diambil dalam 30 menit setelah siap. Hubungi kasir bila masih membutuhkannya.",
  },
};

const STEP_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  accepted: 1,
  ready: 2,
  picked: 3,
  rejected: -1,
  expired: -1,
};

const STEPS = ["Dipesan", "Diproses", "Siap", "Diambil"];

function statusTone(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return "bg-accent/15 text-accent";
    case "accepted":
      return "bg-latte/40 text-mocha";
    case "ready":
      return "bg-leaf/15 text-leaf";
    case "picked":
      return "bg-espresso/10 text-mocha";
    case "rejected":
      return "bg-accent/15 text-accent";
    case "expired":
      return "bg-latte/40 text-mocha";
  }
}

export function OrderStatusClient({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pushUi, setPushUi] = useState<PushUiState>(() => {
    const permission = pushPermission();
    if (permission === "unsupported") return "unsupported";
    if (permission === "denied") return "denied";
    return "idle";
  });
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [tableToken] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem("orderedCoffee:orders");
      if (!raw) return null;
      const stored = JSON.parse(raw) as { id?: string; tableToken?: string }[];
      const found = Array.isArray(stored) ? stored.find((o) => o.id === orderId) : undefined;
      return found?.tableToken ?? null;
    } catch {
      return null;
    }
  });
  const [iosHint] = useState(() => iosNeedsInstallHint());
  const [iosStandalone] = useState(
    () => typeof window !== "undefined" && isIOS() && isStandalonePwa(),
  );
  const prevStatusRef = useRef<OrderStatus | null>(null);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    let active = true;
    let received = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const { data, error } = await supabase.rpc("get_order_status", { p_order_id: orderId });
        if (!active) return;
        if (error || !data) {
          if (!received) setLoadError("Pesanan tidak ditemukan.");
          setLoading(false);
        } else {
          received = true;
          const next = data as OrderStatusResponse;
          setOrder(next);
          setLoadError(null);
          setLoading(false);

          const prev = prevStatusRef.current;
          if (prev !== null && prev !== next.status) {
            if (next.status === "ready") {
              playChime("ready");
              try {
                navigator.vibrate?.([300, 150, 300, 150, 300]);
              } catch {
                // abaikan
              }
            } else if (next.status === "accepted") {
              playChime("newOrder");
            }
          }
          prevStatusRef.current = next.status;

          if (FINAL_STATUSES.includes(next.status)) {
            return;
          }
        }
      } catch {
        if (active && !received) {
          setLoadError("Gagal memuat pesanan. Periksa koneksi internet kamu.");
          setLoading(false);
        }
      }
      if (active) timer = setTimeout(poll, 2500);
    }

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [orderId]);

  const finalRef = order ? FINAL_STATUSES.includes(order.status) : false;

  useEffect(() => {
    if (finalRef) return;
    if (pushPermission() !== "granted") return;
    let active = true;
    (async () => {
      const existing = await getExistingPushSubscription();
      if (!active || !existing) return;
      const { error } = await supabase.rpc("save_push_subscription", {
        p_order_id: orderId,
        p_endpoint: existing.endpoint,
        p_p256dh: existing.p256dh,
        p_auth: existing.auth,
      });
      if (active && !error) setPushUi("enabled");
    })();
    return () => {
      active = false;
    };
  }, [orderId, finalRef]);

  async function handleEnablePush() {
    setPushMessage(null);
    setPushUi("enabling");
    const result = await enablePush();
    if (!result.ok || !result.subscription) {
      const permission = pushPermission();
      if (permission === "denied") setPushUi("denied");
      else if (permission === "unsupported") setPushUi("unsupported");
      else setPushUi("error");
      setPushMessage(result.reason ?? "Gagal mengaktifkan notifikasi.");
      return;
    }
    const { error } = await supabase.rpc("save_push_subscription", {
      p_order_id: orderId,
      p_endpoint: result.subscription.endpoint,
      p_p256dh: result.subscription.p256dh,
      p_auth: result.subscription.auth,
    });
    if (error) {
      setPushUi("error");
      setPushMessage("Izin sudah diberikan, tapi gagal menyimpan data notifikasi. Coba lagi.");
      return;
    }
    setPushUi("enabled");
    setOrder((prev) => (prev ? { ...prev, has_push: true } : prev));
  }

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-6">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
        <p className="text-sm text-mocha">Memuat pesanan…</p>
      </main>
    );
  }

  if (loadError || !order) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <Brand href={null} className="text-xl" />
        <p className="max-w-sm text-mocha">{loadError ?? "Pesanan tidak ditemukan."}</p>
        <Link href="/" className="rounded-full bg-espresso px-6 py-2.5 text-sm font-medium text-cream">
          Ke halaman utama
        </Link>
      </main>
    );
  }

  const copy = STATUS_COPY[order.status];
  const stepIndex = STEP_INDEX[order.status];
  const showPushCard =
    !finalRef &&
    order.status !== "ready" &&
    pushUi !== "enabled" &&
    (pushUi !== "unsupported" || isInsecureContext());

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 pt-5 pb-12">
      <header className="mb-4 flex items-center justify-between">
        <Brand className="text-lg" />
        {order.table_label && (
          <span className="rounded-full border border-latte/60 bg-paper px-3 py-1 text-xs font-medium text-mocha">
            {order.table_label}
          </span>
        )}
      </header>

      <section
        className={`animate-pop rounded-3xl border p-5 shadow-sm ${
          order.status === "ready"
            ? "animate-ring-ready border-leaf/30 bg-leaf/10"
            : "border-espresso/5 bg-paper"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-mocha">Kode pesanan</p>
            <p className="font-mono text-4xl font-bold tracking-tight">#{order.code}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusTone(order.status)}`}>
            {STATUS_LABEL[order.status]}
          </span>
        </div>

        <h1
          className={`mt-4 text-2xl font-bold tracking-tight ${
            order.status === "ready" ? "text-leaf" : ""
          }`}
        >
          {copy.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-mocha">{copy.detail}</p>
        {order.status === "rejected" && order.reject_reason && (
          <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent">
            Alasan: {order.reject_reason}
          </p>
        )}

        {stepIndex >= 0 && (
          <ol className="mt-5 grid grid-cols-4 gap-1.5">
            {STEPS.map((label, idx) => {
              const done = idx < stepIndex;
              const current = idx === stepIndex;
              return (
                <li key={label} className="flex flex-col gap-1.5">
                  <span
                    className={`h-1.5 rounded-full ${
                      done ? "bg-espresso" : current ? "bg-accent" : "bg-latte/50"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-medium ${
                      current ? "text-espresso" : "text-mocha/70"
                    }`}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-2 text-xs text-mocha">
          <div>
            <dt className="text-mocha/70">Dipesan</dt>
            <dd className="font-medium text-espresso">{formatClock(order.created_at)}</dd>
          </div>
          {order.ready_at && (
            <div>
              <dt className="text-mocha/70">Siap</dt>
              <dd className="font-medium text-espresso">{formatClock(order.ready_at)}</dd>
            </div>
          )}
        </dl>
      </section>

      {showPushCard && (
        <section className="mt-4 rounded-2xl border border-espresso/5 bg-paper p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Biar tidak ketinggalan kabar</h2>
              <p className="mt-1 text-xs leading-relaxed text-mocha">
                {pushUi === "denied"
                  ? "Izin notifikasi ditolak. Kamu tetap bisa memantau status di halaman ini dan layar counter."
                  : "Aktifkan notifikasi supaya HP berbunyi saat pesanan siap diambil."}
              </p>
            </div>
          </div>

          {pushUi === "unsupported" && isInsecureContext() && (
            <p className="mt-3 rounded-xl bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
              {INSECURE_CONTEXT_REASON} Kamu tetap bisa memantau status di halaman ini dan layar
              counter.
            </p>
          )}

          {iosHint && pushUi !== "denied" && pushUi !== "unsupported" && (
            <p className="mt-3 rounded-xl bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
              <span className="font-semibold">Pakai iPhone?</span> Tap Share di Safari →
              <span className="font-semibold"> Add to Home Screen</span>, buka dari ikon tersebut,
              lalu aktifkan notifikasi di sini.
            </p>
          )}

          {pushUi === "idle" && (
            <button
              type="button"
              onClick={handleEnablePush}
              className="mt-3 w-full rounded-full border border-espresso py-2.5 text-sm font-semibold text-espresso transition active:scale-[0.99]"
            >
              Aktifkan notifikasi
            </button>
          )}
          {pushUi === "enabling" && (
            <button
              type="button"
              disabled
              className="mt-3 w-full rounded-full border border-espresso py-2.5 text-sm font-semibold text-espresso opacity-60"
            >
              Mengaktifkan…
            </button>
          )}
          {pushUi === "error" && (
            <>
              <button
                type="button"
                onClick={handleEnablePush}
                className="mt-3 w-full rounded-full border border-espresso py-2.5 text-sm font-semibold text-espresso"
              >
                Coba lagi
              </button>
              {pushMessage && <p className="mt-2 text-xs text-accent">{pushMessage}</p>}
            </>
          )}
        </section>
      )}

      {pushUi === "enabled" && !finalRef && (
        <div className="mt-4 rounded-xl bg-leaf/10 px-3 py-2 text-xs leading-relaxed text-leaf">
          <p>Notifikasi aktif. Kami akan mengirim kabar saat pesanan siap.</p>
          {iosStandalone && (
            <p className="mt-1 text-mocha">
              Di iPhone, notif tampil sebagai banner singkat dan tidak bergetar (batasan iOS), dan
              bisa senyap saat aplikasi sedang dibuka — cek Notification Center. Supaya muncul di
              layar kunci: Pengaturan → Notifikasi → orderedCoffee → aktifkan Lock Screen,
              Notification Center, dan Sounds; matikan Focus/Notification Summary. Jangan
              swipe-close aplikasi dari app switcher.
            </p>
          )}
        </div>
      )}

      <section className="mt-4 rounded-2xl border border-espresso/5 bg-paper p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Detail pesanan</h2>
          <span className="text-xs text-mocha">Atas nama {order.customer_name}</span>
        </div>
        <ul className="flex flex-col gap-3">
          {order.items.map((item, idx) => (
            <li key={`${item.name}-${idx}`} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {item.quantity}× {item.name}
                </p>
                {item.options.length > 0 && (
                  <p className="mt-0.5 text-xs leading-relaxed text-mocha">
                    {item.options.map((o) => o.name).join(" · ")}
                  </p>
                )}
                {item.note && (
                  <p className="mt-0.5 text-xs italic text-mocha/80">Catatan: {item.note}</p>
                )}
              </div>
              <span className="shrink-0 text-sm font-medium">
                {formatRupiah(item.unit_price * item.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center justify-between border-t border-latte/40 pt-3">
          <span className="text-sm text-mocha">Total</span>
          <span className="text-base font-bold">{formatRupiah(order.total)}</span>
        </div>
        {order.status === "pending" && (
          <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-xs leading-relaxed text-accent">
            Bayar di kasir dengan menyebut kode <span className="font-semibold">#{order.code}</span>{" "}
            atau nama {order.customer_name}.
          </p>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        {tableToken && (
          <Link
            href={`/t/${tableToken}`}
            className="rounded-full bg-espresso px-5 py-2.5 text-sm font-semibold text-cream"
          >
            Pesan lagi
          </Link>
        )}
        <Link
          href="/"
          className="rounded-full border border-latte px-5 py-2.5 text-sm font-medium text-mocha"
        >
          Halaman utama
        </Link>
      </div>

      <p className="mt-6 text-center text-[11px] leading-relaxed text-mocha/70">
        Simpan halaman ini atau tambahkan ke Home Screen untuk memantau status pesanan.
      </p>
    </main>
  );
}

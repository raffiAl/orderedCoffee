"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";
import { formatClock, formatRupiah, jakartaDateString } from "@/lib/format";
import type { OrderStatus, ReportOrder } from "@/lib/types";

const STATUS_ORDER: OrderStatus[] = [
  "pending",
  "accepted",
  "ready",
  "picked",
  "rejected",
  "expired",
];

const STATUS_SHORT: Record<OrderStatus, string> = {
  pending: "Baru",
  accepted: "Diproses",
  ready: "Siap",
  picked: "Diambil",
  rejected: "Ditolak",
  expired: "Kedaluwarsa",
};

const STATUS_PILL: Record<OrderStatus, string> = {
  pending: "bg-accent/15 text-accent",
  accepted: "bg-latte/40 text-mocha",
  ready: "bg-leaf/15 text-leaf",
  picked: "bg-espresso/10 text-mocha",
  rejected: "bg-accent/15 text-accent",
  expired: "bg-latte/40 text-mocha",
};

const REPORT_SELECT =
  "id, code, customer_name, status, total, reject_reason, created_at, picked_at, rejected_at, expired_at, tables(label), order_items(name, quantity, unit_price)";

function tableLabel(order: ReportOrder): string {
  const t = order.tables;
  if (!t) return "-";
  if (Array.isArray(t)) return t[0]?.label ?? "-";
  return t.label;
}

function itemsSummary(order: ReportOrder): string {
  const items = order.order_items ?? [];
  if (items.length === 0) return "-";
  return items.map((item) => `${item.quantity}× ${item.name}`).join(", ");
}

function formatDateLabel(dateStr: string): string {
  const date = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function shiftDate(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T12:00:00+07:00`);
  if (Number.isNaN(base.getTime())) return dateStr;
  return jakartaDateString(new Date(base.getTime() + days * 86400000));
}

export function KasirReportClient() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [today, setToday] = useState("");
  const [date, setDate] = useState("");
  const [orders, setOrders] = useState<ReportOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace("/kasir/login");
        return;
      }
      const now = jakartaDateString();
      setToday(now);
      setDate(now);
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

  useEffect(() => {
    if (!session || !date) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      const { data, error: queryError } = await supabase
        .from("orders")
        .select(REPORT_SELECT)
        .eq("order_date", date)
        .order("created_at", { ascending: false })
        .limit(500);

      if (cancelled) return;
      if (queryError) {
        setError(`Gagal memuat rekap: ${queryError.message}`);
        setOrders([]);
      } else {
        setOrders((data ?? []) as unknown as ReportOrder[]);
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [session, date, reloadKey]);

  const summary = useMemo(() => {
    const byStatus: Record<OrderStatus, number> = {
      pending: 0,
      accepted: 0,
      ready: 0,
      picked: 0,
      rejected: 0,
      expired: 0,
    };
    const menuMap = new Map<string, { name: string; qty: number; revenue: number }>();
    let revenue = 0;
    let itemsSold = 0;

    for (const order of orders) {
      byStatus[order.status] += 1;
      if (order.status !== "picked") continue;

      revenue += order.total;
      for (const item of order.order_items ?? []) {
        itemsSold += item.quantity;
        const entry = menuMap.get(item.name) ?? { name: item.name, qty: 0, revenue: 0 };
        entry.qty += item.quantity;
        entry.revenue += item.unit_price * item.quantity;
        menuMap.set(item.name, entry);
      }
    }

    const menus = [...menuMap.values()].sort(
      (a, b) => b.qty - a.qty || b.revenue - a.revenue || a.name.localeCompare(b.name),
    );
    const pickedCount = byStatus.picked;
    const average = pickedCount > 0 ? Math.round(revenue / pickedCount) : 0;
    const active = byStatus.pending + byStatus.accepted + byStatus.ready;
    const maxQty = menus[0]?.qty ?? 1;

    return { byStatus, menus, maxQty, revenue, itemsSold, pickedCount, average, active };
  }, [orders]);

  function selectDate(nextDate: string) {
    setDate(nextDate);
    setOrders([]);
    setError(null);
    if (!nextDate) setLoading(false);
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
      </main>
    );
  }

  const showInitialLoading = loading && orders.length === 0;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 pt-5 pb-16">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Brand href={null} className="text-lg" />
          <h1 className="text-2xl font-bold tracking-tight">Rekap &amp; Histori</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/kasir"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            ← Dashboard
          </Link>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={loading || !date}
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha disabled:opacity-60"
          >
            {loading ? "Memuat…" : "Muat ulang"}
          </button>
        </div>
      </header>

      <section className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-espresso/5 bg-paper p-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-mocha">
          Tanggal
          <input
            type="date"
            value={date}
            max={today || undefined}
            onChange={(event) => selectDate(event.target.value)}
            className="rounded-xl border border-latte bg-cream/60 px-3 py-2 text-sm text-espresso outline-none transition focus:border-espresso"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!today}
            onClick={() => selectDate(today)}
            className={`rounded-full border px-4 py-2 text-xs font-medium disabled:opacity-50 ${
              date === today && today
                ? "border-espresso bg-espresso text-cream"
                : "border-latte bg-paper text-mocha"
            }`}
          >
            Hari ini
          </button>
          <button
            type="button"
            disabled={!today}
            onClick={() => selectDate(shiftDate(today, -1))}
            className={`rounded-full border px-4 py-2 text-xs font-medium disabled:opacity-50 ${
              today && date === shiftDate(today, -1)
                ? "border-espresso bg-espresso text-cream"
                : "border-latte bg-paper text-mocha"
            }`}
          >
            Kemarin
          </button>
        </div>
        <p className="ml-auto text-xs text-mocha sm:text-right">
          {date ? formatDateLabel(date) : "Pilih tanggal untuk melihat rekap."}
        </p>
      </section>

      {error && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="shrink-0 font-semibold"
          >
            Coba lagi
          </button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-leaf/20 bg-paper p-4">
          <p className="text-xs text-mocha">Omzet selesai</p>
          <p className="mt-1 text-xl font-bold text-leaf">{formatRupiah(summary.revenue)}</p>
          <p className="mt-1 text-[11px] text-mocha">{summary.pickedCount} pesanan diambil</p>
        </div>
        <div className="rounded-2xl border border-espresso/5 bg-paper p-4">
          <p className="text-xs text-mocha">Rata-rata / transaksi</p>
          <p className="mt-1 text-xl font-bold">{formatRupiah(summary.average)}</p>
          <p className="mt-1 text-[11px] text-mocha">Dari pesanan diambil</p>
        </div>
        <div className="rounded-2xl border border-espresso/5 bg-paper p-4">
          <p className="text-xs text-mocha">Total pesanan</p>
          <p className="mt-1 text-xl font-bold">{orders.length}</p>
          <p className="mt-1 text-[11px] text-mocha">{summary.active} masih aktif</p>
        </div>
        <div className="rounded-2xl border border-espresso/5 bg-paper p-4">
          <p className="text-xs text-mocha">Item terjual</p>
          <p className="mt-1 text-xl font-bold">{summary.itemsSold}</p>
          <p className="mt-1 text-[11px] text-mocha">Dari pesanan diambil</p>
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-espresso/5 bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Status pesanan</h2>
          <span className="text-[11px] text-mocha">
            Omzet &amp; menu terlaris dihitung dari pesanan berstatus Diambil.
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_ORDER.map((status) => (
            <span
              key={status}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_PILL[status]}`}
            >
              {STATUS_SHORT[status]} {summary.byStatus[status]}
            </span>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-bold">Menu terlaris</h2>
          <span className="text-xs text-mocha">
            {summary.menus.length > 0 ? `${summary.menus.length} menu terjual` : "Belum ada penjualan"}
          </span>
        </div>
        {showInitialLoading ? (
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-latte p-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-latte border-t-espresso" />
          </div>
        ) : summary.menus.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
            {date ? "Belum ada pesanan diambil pada tanggal ini." : "Pilih tanggal terlebih dahulu."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-espresso/5 bg-paper">
            <ul className="divide-y divide-latte/40">
              {summary.menus.slice(0, 10).map((menu, index) => (
                <li key={menu.name} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="mr-1 font-mono text-xs text-mocha">{index + 1}.</span>
                      <span className="font-semibold">{menu.name}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="font-semibold">{menu.qty}x</span>
                      <span className="ml-2 text-xs text-mocha">{formatRupiah(menu.revenue)}</span>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-latte/30">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{
                        width: `${Math.max(6, Math.round((menu.qty / summary.maxQty) * 100))}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-bold">Histori pesanan</h2>
          <span className="text-xs text-mocha">{orders.length} pesanan</span>
        </div>
        {showInitialLoading ? (
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-latte p-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-latte border-t-espresso" />
          </div>
        ) : orders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-latte p-4 text-center text-xs text-mocha">
            {date ? "Tidak ada pesanan pada tanggal ini." : "Pilih tanggal terlebih dahulu."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-espresso/5 bg-paper">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-cream/70 text-mocha">
                <tr>
                  <th className="px-3 py-2 font-medium">Kode</th>
                  <th className="px-3 py-2 font-medium">Nama</th>
                  <th className="px-3 py-2 font-medium">Meja</th>
                  <th className="px-3 py-2 font-medium">Waktu</th>
                  <th className="px-3 py-2 font-medium">Pesanan</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-t border-latte/40 align-top">
                    <td className="px-3 py-2 font-mono font-semibold">#{order.code}</td>
                    <td className="px-3 py-2">{order.customer_name}</td>
                    <td className="px-3 py-2 text-mocha">{tableLabel(order)}</td>
                    <td className="px-3 py-2 text-mocha">{formatClock(order.created_at)}</td>
                    <td className="max-w-[260px] px-3 py-2 text-mocha">
                      {itemsSummary(order)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_PILL[order.status]}`}
                      >
                        {STATUS_SHORT[order.status]}
                      </span>
                      {order.status === "rejected" && order.reject_reason && (
                        <span className="mt-1 block text-[11px] text-mocha">
                          {order.reject_reason}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {formatRupiah(order.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

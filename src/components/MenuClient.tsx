"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/Brand";
import { CategoryGlyph, MenuArt } from "@/components/menu/MenuArt";
import { getCategoryStyle, getProductTheme } from "@/lib/menu-theme";
import { supabase } from "@/lib/supabase/client";
import {
  enablePush,
  getExistingPushSubscription,
  INSECURE_CONTEXT_REASON,
  iosNeedsInstallHint,
  isInsecureContext,
  pushPermission,
  type BrowserPushSubscription,
} from "@/lib/push-client";
import { formatRupiah } from "@/lib/format";
import type {
  CartLine,
  MenuItem,
  MenuOptionGroup,
  MenuResponse,
  PushPayload,
} from "@/lib/types";

type Step = "menu" | "cart" | "checkout";

const NAME_STORAGE_KEY = "orderedCoffee:customerName";

function readStoredName(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(NAME_STORAGE_KEY) ?? "").slice(0, 40);
  } catch {
    return "";
  }
}

type PushUiState = "idle" | "enabling" | "enabled" | "error" | "unsupported" | "denied";

type CreateOrderResult = { id: string; code: string; total: number; status: string };

function defaultSelection(item: MenuItem): Record<string, string[]> {
  const selection: Record<string, string[]> = {};
  for (const group of item.groups) {
    if (group.max_select === 1) {
      const preset = group.options.find((o) => o.is_default) ?? group.options[0];
      selection[group.id] = preset ? [preset.id] : [];
    } else {
      selection[group.id] = group.options
        .filter((o) => o.is_default)
        .slice(0, group.max_select)
        .map((o) => o.id);
    }
  }
  return selection;
}

function selectionLabels(item: MenuItem, selection: Record<string, string[]>): string[] {
  const labels: string[] = [];
  for (const group of item.groups) {
    const chosen = selection[group.id] ?? [];
    for (const opt of group.options) {
      if (chosen.includes(opt.id)) {
        labels.push(
          opt.price_delta > 0 ? `${opt.name} (+${formatRupiah(opt.price_delta)})` : opt.name,
        );
      }
    }
  }
  return labels;
}

export function MenuClient({ tableToken }: { tableToken: string }) {
  const router = useRouter();
  const cartKey = `orderedCoffee:cart:${tableToken}`;

  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState("Semua");
  const [step, setStep] = useState<Step>("menu");
  const [cart, setCart] = useState<CartLine[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(cartKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as CartLine[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const [sheetSelection, setSheetSelection] = useState<Record<string, string[]>>({});
  const [sheetQty, setSheetQty] = useState(1);
  const [sheetNote, setSheetNote] = useState("");

  const [customerName, setCustomerName] = useState<string>(() => readStoredName());
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [pushUi, setPushUi] = useState<PushUiState>(() => {
    const permission = pushPermission();
    if (permission === "unsupported") return "unsupported";
    if (permission === "denied") return "denied";
    return "idle";
  });
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [pushSub, setPushSub] = useState<BrowserPushSubscription | null>(null);
  const [iosHint] = useState(() => iosNeedsInstallHint());

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error } = await supabase.rpc("get_menu", { p_table_code: tableToken });
        if (!active) return;
        if (error || !data) {
          setLoadError(
            error?.message?.includes("tidak valid")
              ? "QR meja tidak dikenali atau sudah tidak aktif. Minta bantuan kasir."
              : "Gagal memuat menu. Coba muat ulang halaman.",
          );
        } else {
          setMenu(data as MenuResponse);
        }
      } catch {
        if (active) setLoadError("Gagal memuat menu. Periksa koneksi internet kamu.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [tableToken]);

  useEffect(() => {
    try {
      if (cart.length > 0) {
        localStorage.setItem(cartKey, JSON.stringify(cart));
      } else {
        localStorage.removeItem(cartKey);
      }
    } catch {
      // storage penuh / diblokir
    }
  }, [cart, cartKey]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (pushPermission() === "granted") {
        const existing = await getExistingPushSubscription();
        if (!active) return;
        if (existing) {
          setPushSub(existing);
          setPushUi("enabled");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    if (!menu) return ["Semua"];
    const seen: string[] = ["Semua"];
    for (const item of menu.items) {
      if (!seen.includes(item.category)) seen.push(item.category);
    }
    return seen;
  }, [menu]);

  const visibleItems = useMemo(() => {
    if (!menu) return [];
    if (category === "Semua") return menu.items;
    return menu.items.filter((item) => item.category === category);
  }, [menu, category]);

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  const sheetUnitPrice = useMemo(() => {
    if (!sheetItem) return 0;
    let total = sheetItem.price;
    for (const group of sheetItem.groups) {
      const chosen = sheetSelection[group.id] ?? [];
      for (const opt of group.options) {
        if (chosen.includes(opt.id)) total += opt.price_delta;
      }
    }
    return total;
  }, [sheetItem, sheetSelection]);

  const sheetTheme = sheetItem ? getProductTheme(sheetItem) : null;

  function openSheet(item: MenuItem) {
    if (!item.is_available) return;
    setSheetItem(item);
    setSheetSelection(defaultSelection(item));
    setSheetQty(1);
    setSheetNote("");
    setFormError(null);
  }

  function closeSheet() {
    setSheetItem(null);
  }

  function toggleOption(group: MenuOptionGroup, optionId: string) {
    setSheetSelection((prev) => {
      const current = prev[group.id] ?? [];
      if (group.max_select === 1) {
        return { ...prev, [group.id]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= group.max_select) {
        return prev;
      }
      return { ...prev, [group.id]: [...current, optionId] };
    });
  }

  function addFromSheet() {
    if (!sheetItem) return;
    const optionIds: string[] = [];
    for (const group of sheetItem.groups) {
      optionIds.push(...(sheetSelection[group.id] ?? []));
    }
    const labels = selectionLabels(sheetItem, sheetSelection);
    const note = sheetNote.trim().slice(0, 120);
    const key = `${sheetItem.id}|${[...optionIds].sort().join(",")}|${note}`;
    const unitPrice = sheetUnitPrice;

    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key ? { ...line, quantity: Math.min(20, line.quantity + sheetQty) } : line,
        );
      }
      const newLine: CartLine = {
        key,
        menuItemId: sheetItem.id,
        name: sheetItem.name,
        basePrice: sheetItem.price,
        unitPrice,
        quantity: sheetQty,
        optionIds,
        optionLabels: labels,
        note,
      };
      return [...prev, newLine];
    });
    setSheetItem(null);
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) =>
          line.key === key
            ? { ...line, quantity: Math.max(0, Math.min(20, line.quantity + delta)) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  function removeLine(key: string) {
    setCart((prev) => prev.filter((line) => line.key !== key));
  }

  async function handleEnablePush() {
    setPushMessage(null);
    setPushUi("enabling");
    const result = await enablePush();
    if (result.ok && result.subscription) {
      setPushSub(result.subscription);
      setPushUi("enabled");
    } else {
      const permission = pushPermission();
      if (permission === "denied") setPushUi("denied");
      else if (permission === "unsupported") setPushUi("unsupported");
      else setPushUi("error");
      setPushMessage(result.reason ?? "Gagal mengaktifkan notifikasi.");
    }
  }

  function updateCustomerName(value: string) {
    const next = value.slice(0, 40);
    setCustomerName(next);
    try {
      if (next.trim()) localStorage.setItem(NAME_STORAGE_KEY, next);
      else localStorage.removeItem(NAME_STORAGE_KEY);
    } catch {
      // storage diblokir
    }
  }

  async function submitOrder() {
    if (submittingRef.current) return;
    setFormError(null);
    const cleanName = customerName.trim();
    if (cleanName.length < 1) {
      setFormError("Nama wajib diisi supaya kasir bisa memanggil pesananmu.");
      return;
    }
    if (cleanName.length > 40) {
      setFormError("Nama maksimal 40 karakter.");
      return;
    }
    if (cart.length === 0) {
      setFormError("Keranjang masih kosong.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      let subscription = pushSub;
      if (!subscription) {
        subscription = await getExistingPushSubscription();
      }
      const push: PushPayload | null = subscription
        ? { endpoint: subscription.endpoint, p256dh: subscription.p256dh, auth: subscription.auth }
        : null;

      const { data, error } = await supabase.rpc("create_order", {
        p_table_code: tableToken,
        p_customer_name: cleanName,
        p_items: cart.map((line) => ({
          menu_item_id: line.menuItemId,
          quantity: line.quantity,
          option_ids: line.optionIds,
          note: line.note || null,
        })),
        p_push: push,
      });

      if (error) {
        const technical = /abort|timeout|fetch failed|load failed|network/i.test(error.message ?? "");
        setFormError(
          technical
            ? "Koneksi ke server terlalu lama atau terputus. Pesanan belum terkirim — cek koneksi lalu coba lagi."
            : error.message || "Gagal membuat pesanan. Coba lagi.",
        );
        return;
      }

      const result = data as CreateOrderResult;
      try {
        const raw = localStorage.getItem("orderedCoffee:orders");
        const stored = raw ? (JSON.parse(raw) as unknown[]) : [];
        const next = [
          { id: result.id, code: result.code, tableToken, createdAt: new Date().toISOString() },
          ...(Array.isArray(stored) ? stored : []),
        ].slice(0, 10);
        localStorage.setItem("orderedCoffee:orders", JSON.stringify(next));
        localStorage.removeItem(cartKey);
        localStorage.setItem(NAME_STORAGE_KEY, cleanName);
      } catch {
        // abaikan
      }

      setCart([]);
      setStep("menu");
      setSheetItem(null);
      setFormError(null);
      setCustomerName(cleanName);
      router.replace(`/order/${result.id}`);
    } catch (err) {
      const technical =
        err instanceof DOMException || /abort|timeout|fetch failed|load failed|network/i.test(String(err));
      setFormError(
        technical
          ? "Koneksi ke server terlalu lama atau terputus. Pesanan belum terkirim — cek koneksi lalu coba lagi."
          : "Gagal membuat pesanan. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-6">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
        <p className="text-sm text-mocha">Menyiapkan menu…</p>
      </main>
    );
  }

  if (loadError || !menu) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <Brand href={null} className="text-xl" />
        <p className="max-w-sm text-mocha">{loadError ?? "Menu tidak tersedia."}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-espresso px-6 py-2.5 text-sm font-medium text-cream"
        >
          Muat ulang
        </button>
      </main>
    );
  }

  return (
    <main
      className={`mx-auto flex min-h-screen w-full flex-col px-4 pt-5 ${
        step === "menu"
          ? "max-w-3xl pb-[max(2rem,env(safe-area-inset-bottom))]"
          : "max-w-2xl pb-32"
      }`}
    >
      <header className="mb-5 flex items-center justify-between gap-3">
        <Brand className="text-lg" />
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center gap-1.5 truncate rounded-full border border-latte/60 bg-paper px-3 py-1 text-[11px] font-medium tracking-wide text-mocha">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-leaf" aria-hidden="true" />
            {menu.table.label}
          </span>
          {cartCount > 0 && (
            <button
              type="button"
              onClick={() => setStep("cart")}
              aria-label={`Buka keranjang, ${cartCount} item, total ${formatRupiah(cartTotal)}`}
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-espresso/10 bg-paper/75 text-espresso shadow-[0_14px_30px_-18px_rgba(0,0,0,0.55)] backdrop-blur-md transition active:scale-95"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M3.5 4.5h2l1.7 9.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.4l1.3-5.1H6.3" />
                <circle cx="9.5" cy="19" r="1.2" />
                <circle cx="17" cy="19" r="1.2" />
              </svg>
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e8485a] px-1 text-[10px] font-bold leading-none text-white shadow-[0_2px_6px_rgba(232,72,90,0.45)]">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            </button>
          )}
        </div>
      </header>

      {iosHint && (
        <div className="mb-4 rounded-2xl border border-latte/60 bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
          <span className="font-semibold text-espresso">Pakai iPhone?</span> Tap tombol Share di
          Safari → <span className="font-semibold">Add to Home Screen</span>, lalu buka menu ini
          dari ikon yang muncul. Pesan dari ikon tersebut (bukan tab Safari) supaya notifikasi
          siap diambil bisa aktif.
        </div>
      )}

      {step === "menu" && (
        <>
          <div className="mb-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">
              Menu · {menu.table.label}
            </p>
            <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-tight">
              Mau ngopi apa hari ini?
            </h1>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-mocha">
              Pilih menu, bayar di kasir, lalu tunggu notifikasi siap diambil.
            </p>
          </div>

          <div className="sticky top-0 z-20 -mx-4 mb-5 border-b border-latte/25 bg-cream/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 backdrop-blur">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {categories.map((cat) => {
                const categoryStyle = getCategoryStyle(cat);
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    aria-pressed={active}
                    className={`flex w-full min-w-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-left text-[13px] font-semibold transition ${
                      active
                        ? "bg-[#26362d] text-[#f7f1e7] shadow-[0_10px_22px_-14px_rgba(18,32,24,0.9)] ring-1 ring-leaf/70"
                        : "bg-[#1b2822] text-[#f7f1e7]/65 hover:text-[#f7f1e7]"
                    }`}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: categoryStyle.iconBg, color: "#16241c" }}
                    >
                      <CategoryGlyph icon={categoryStyle.icon} className="h-[18px] w-[18px]" />
                    </span>
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
            {visibleItems.map((item) => {
              const theme = getProductTheme(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openSheet(item)}
                  disabled={!item.is_available}
                  style={{ backgroundColor: theme.card, color: theme.ink }}
                  className="group relative flex min-h-[206px] w-full flex-col overflow-hidden rounded-[26px] p-3.5 text-left shadow-[0_18px_34px_-24px_rgba(18,32,24,0.55)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_22px_38px_-22px_rgba(18,32,24,0.6)] active:scale-[0.98] disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-70 disabled:shadow-none"
                >
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-55">
                        {item.category}
                      </p>
                      <h2 className="mt-0.5 text-[15px] font-extrabold leading-[1.15] tracking-tight">
                        {item.name}
                      </h2>
                    </div>
                    {!item.is_available && (
                      <span className="shrink-0 rounded-full bg-[#16241c] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#f7f1e7]">
                        Habis
                      </span>
                    )}
                  </div>
                  <div className="pointer-events-none mx-auto flex min-h-[104px] w-full max-w-[168px] flex-1 items-center justify-center py-1">
                    <MenuArt theme={theme} />
                  </div>
                  <div className="relative z-10 mt-1 flex items-end justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-white/65 px-3 py-1.5 text-[12px] font-extrabold tracking-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] backdrop-blur-sm">
                      {formatRupiah(item.price)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1a2921] text-[#f7f1e7] shadow-[0_8px_16px_-8px_rgba(0,0,0,0.6)] transition group-hover:scale-105"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-[18px] w-[18px]"
                      >
                        <path d="M6.5 8.5h11l1 11a1.5 1.5 0 0 1-1.5 1.6H7a1.5 1.5 0 0 1-1.5-1.6l1-11Z" />
                        <path d="M9 9V7.5a3 3 0 0 1 6 0V9" />
                      </svg>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {visibleItems.length === 0 && (
            <p className="mt-8 rounded-3xl border border-dashed border-latte p-6 text-center text-sm text-mocha">
              Belum ada menu di kategori ini.
            </p>
          )}
        </>
      )}

      {step === "cart" && (
        <>
          <button
            type="button"
            onClick={() => setStep("menu")}
            className="mb-4 w-fit text-sm font-medium text-mocha"
          >
            ← Tambah pesanan lain
          </button>
          <h1 className="mb-1 text-2xl font-bold tracking-tight">Keranjang</h1>
          <p className="mb-5 text-sm text-mocha">
            {menu.table.label} · {cartCount} item
          </p>

          <div className="flex flex-col gap-3">
            {cart.map((line) => (
              <div
                key={line.key}
                className="rounded-3xl border border-espresso/5 bg-paper p-4 shadow-[0_1px_0_rgba(42,28,20,0.03),0_14px_34px_-24px_rgba(42,28,20,0.35)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold leading-snug">{line.name}</h2>
                    {line.optionLabels.length > 0 && (
                      <p className="mt-1 text-xs leading-relaxed text-mocha">
                        {line.optionLabels.join(" · ")}
                      </p>
                    )}
                    {line.note && (
                      <p className="mt-1 text-xs italic text-mocha/80">Catatan: {line.note}</p>
                    )}
                  </div>
                  <p className="shrink-0 font-semibold">
                    {formatRupiah(line.unitPrice * line.quantity)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => changeQty(line.key, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-latte text-lg leading-none text-mocha"
                      aria-label="Kurangi jumlah"
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-sm font-semibold">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(line.key, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-latte text-lg leading-none text-mocha"
                      aria-label="Tambah jumlah"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(line.key)}
                    className="text-xs font-medium text-accent"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-3xl border border-inverse-ink/10 bg-inverse p-4 text-inverse-ink shadow-[0_18px_40px_-22px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between">
              <span className="text-sm text-inverse-ink/75">Total</span>
              <span className="text-xl font-bold tracking-tight">{formatRupiah(cartTotal)}</span>
            </div>
            <p className="mt-1 text-xs text-inverse-ink/60">Dibayar di kasir setelah pesanan dikirim.</p>
            <button
              type="button"
              onClick={() => {
                setStep("checkout");
                setFormError(null);
              }}
              className="mt-4 w-full rounded-full bg-cta py-3 text-sm font-semibold text-cta-ink transition active:scale-[0.99]"
            >
              Lanjut ke checkout
            </button>
          </div>
        </>
      )}

      {step === "checkout" && (
        <>
          <button
            type="button"
            onClick={() => setStep("cart")}
            className="mb-4 w-fit text-sm font-medium text-mocha"
          >
            ← Ubah keranjang
          </button>
          <h1 className="mb-1 text-2xl font-bold tracking-tight">Konfirmasi pesanan</h1>
          <p className="mb-5 text-sm text-mocha">
            {menu.table.label} · {cartCount} item · {formatRupiah(cartTotal)}
          </p>

          <div className="rounded-3xl border border-espresso/5 bg-paper p-4 shadow-[0_1px_0_rgba(42,28,20,0.03),0_14px_34px_-24px_rgba(42,28,20,0.35)]">
            <label htmlFor="customer-name" className="text-sm font-semibold">
              Nama untuk dipanggil
            </label>
            <input
              id="customer-name"
              type="text"
              value={customerName}
              onChange={(e) => updateCustomerName(e.target.value)}
              maxLength={40}
              autoComplete="name"
              enterKeyHint="done"
              placeholder="Contoh: Budi"
              className="mt-2 w-full rounded-xl border border-latte bg-cream/60 px-4 py-3 text-base outline-none transition focus:border-espresso"
            />
            <p className="mt-2 text-xs leading-relaxed text-mocha">
              Kasir akan memanggil nama ini dan kode pesananmu. Nama diingat di perangkat ini.
              Maksimal 40 karakter.
            </p>
          </div>

          <div className="mt-4 rounded-3xl border border-espresso/5 bg-paper p-4 shadow-[0_1px_0_rgba(42,28,20,0.03),0_14px_34px_-24px_rgba(42,28,20,0.35)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Notifikasi pesanan siap</h2>
                <p className="mt-1 text-xs leading-relaxed text-mocha">
                  Kami kirim notif ke HP kamu begitu pesanan siap diambil.
                </p>
              </div>
              {pushUi === "enabled" && (
                <span className="shrink-0 rounded-full bg-leaf/15 px-3 py-1 text-xs font-semibold text-leaf">
                  Aktif
                </span>
              )}
            </div>

            {iosHint && pushUi !== "enabled" && (
              <p className="mt-3 rounded-xl bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
                <span className="font-semibold">Pakai iPhone?</span> Tap tombol Share di Safari →
                <span className="font-semibold"> Add to Home Screen</span>, lalu buka dari ikon
                tersebut dan aktifkan notifikasi. Tanpa itu, notif hanya muncul saat halaman
                terbuka.
              </p>
            )}

            {pushUi !== "enabled" && pushUi !== "unsupported" && pushUi !== "denied" && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushUi === "enabling"}
                className="mt-3 w-full rounded-full border border-espresso py-2.5 text-sm font-semibold text-espresso transition active:scale-[0.99] disabled:opacity-60"
              >
                {pushUi === "enabling" ? "Mengaktifkan…" : "Aktifkan notifikasi"}
              </button>
            )}

            {pushUi === "unsupported" && (
              <p className="mt-3 rounded-xl bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
                {isInsecureContext()
                  ? `${INSECURE_CONTEXT_REASON} Kamu tetap bisa memantau status di halaman pesanan.`
                  : "Browser ini belum mendukung notifikasi web. Kamu tetap bisa memantau status di halaman pesanan dan melihat layar counter."}
              </p>
            )}

            {pushUi === "denied" && (
              <p className="mt-3 rounded-xl bg-latte/25 p-3 text-xs leading-relaxed text-mocha">
                Izin notifikasi ditolak. Kamu tetap bisa memantau status di halaman pesanan.
              </p>
            )}

            {pushMessage && pushUi === "error" && (
              <p className="mt-2 text-xs text-accent">{pushMessage}</p>
            )}
          </div>

          <div className="mt-6 rounded-3xl border border-inverse-ink/10 bg-inverse p-4 text-inverse-ink shadow-[0_18px_40px_-22px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between">
              <span className="text-sm text-inverse-ink/75">Total bayar di kasir</span>
              <span className="text-xl font-bold tracking-tight">{formatRupiah(cartTotal)}</span>
            </div>
            {formError && (
              <p className="mt-3 rounded-xl bg-accent/20 px-3 py-2 text-xs leading-relaxed text-inverse-ink">
                {formError}
              </p>
            )}
            <button
              type="button"
              onClick={submitOrder}
              disabled={submitting}
              className="mt-4 w-full rounded-full bg-cta py-3 text-sm font-semibold text-cta-ink transition active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? "Mengirim pesanan…" : "Buat pesanan"}
            </button>
            <p className="mt-2 text-center text-xs text-inverse-ink/55">
              Setelah ini kamu dapat kode pesanan untuk ditunjukkan ke kasir.
            </p>
          </div>
        </>
      )}

      {sheetItem && sheetTheme && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
          <div className="animate-slide-up flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] bg-[#18241e] text-[#f4efe5] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.75)] sm:rounded-[32px]">
            <div
              className="relative shrink-0 overflow-hidden px-5 pt-5 pb-4"
              style={{ backgroundColor: sheetTheme.card }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-9 select-none text-center text-[78px] font-black leading-none tracking-[-0.06em] uppercase opacity-[0.09]"
                style={{ color: sheetTheme.ink }}
              >
                {sheetItem.category}
              </span>
              <div className="relative z-10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={closeSheet}
                  aria-label="Tutup detail menu"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#18241e] text-[#f7f1e7] shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)] transition active:scale-95"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-[18px] w-[18px]"
                    aria-hidden="true"
                  >
                    <path d="M19 12H5M11 6l-6 6 6 6" />
                  </svg>
                </button>
                <span
                  className="rounded-full bg-white/55 px-3 py-1 text-[10px] font-bold tracking-[0.14em] uppercase backdrop-blur-sm"
                  style={{ color: sheetTheme.ink }}
                >
                  {menu.table.label}
                </span>
              </div>
              <div className="pointer-events-none relative z-10 mx-auto mt-1 flex h-[178px] w-full max-w-[220px] items-center justify-center sm:h-[200px]">
                <MenuArt theme={sheetTheme} />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-[10px] font-bold tracking-[0.16em] text-[#bfe18f] uppercase">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full"
                      style={{ backgroundColor: sheetTheme.card, color: sheetTheme.ink }}
                    >
                      <CategoryGlyph
                        icon={getCategoryStyle(sheetItem.category).icon}
                        className="h-3 w-3"
                      />
                    </span>
                    {sheetItem.category}
                  </p>
                  <h2 className="mt-2 text-[27px] leading-[1.04] font-extrabold tracking-tight text-[#f8f3e9]">
                    {sheetItem.name}
                  </h2>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[19px] font-extrabold tracking-tight text-[#f8f3e9]">
                    {formatRupiah(sheetUnitPrice)}
                  </p>
                  {sheetUnitPrice !== sheetItem.price && (
                    <p className="mt-0.5 text-[11px] text-[#cfc6b8]/70">
                      Dasar {formatRupiah(sheetItem.price)}
                    </p>
                  )}
                </div>
              </div>

              {sheetItem.description && (
                <p className="mt-3 text-[13px] leading-relaxed text-[#d9d2c6]/80">
                  {sheetItem.description}
                </p>
              )}

              {sheetItem.groups.map((group) => {
                const chosen = sheetSelection[group.id] ?? [];
                return (
                  <div key={group.id} className="mt-5">
                    <div className="mb-2 flex items-baseline justify-between gap-3">
                      <h3 className="text-sm font-semibold text-[#f4efe5]">{group.name}</h3>
                      <span className="text-[11px] text-[#cfc6b8]/65">
                        {group.max_select === 1 ? "Pilih 1" : `Maks ${group.max_select}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.options.map((opt) => {
                        const selected = chosen.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleOption(group, opt.id)}
                            className={`rounded-full border px-4 py-2 text-[13px] font-semibold transition active:scale-[0.97] ${
                              selected
                                ? "border-transparent bg-[#bfe38f] text-[#14221a] shadow-[0_8px_18px_-10px_rgba(191,227,143,0.65)]"
                                : "border-white/10 bg-white/[0.06] text-[#e2dbd0] hover:bg-white/[0.1]"
                            }`}
                          >
                            {opt.name}
                            {opt.price_delta > 0 && (
                              <span className={selected ? "text-[#14221a]/65" : "text-[#bfe38f]"}>
                                {" "}
                                +{formatRupiah(opt.price_delta)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="mt-5">
                <label
                  htmlFor="item-note"
                  className="mb-2 block text-sm font-semibold text-[#f4efe5]"
                >
                  Catatan <span className="font-normal text-[#cfc6b8]/65">(opsional)</span>
                </label>
                <input
                  id="item-note"
                  type="text"
                  value={sheetNote}
                  onChange={(e) => setSheetNote(e.target.value)}
                  maxLength={120}
                  placeholder="Mis. extra panas, tanpa gula"
                  className="w-full rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-base text-[#f7f1e7] outline-none transition placeholder:text-[#cfc6b8]/45 focus:border-[#bfe38f] focus:bg-white/[0.09]"
                />
              </div>

              <div className="mt-5 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3">
                <span className="text-sm font-semibold text-[#f4efe5]">Jumlah</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSheetQty((q) => Math.max(1, q - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-lg leading-none text-[#f4efe5] transition active:scale-95"
                    aria-label="Kurangi jumlah"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-bold">{sheetQty}</span>
                  <button
                    type="button"
                    onClick={() => setSheetQty((q) => Math.min(20, q + 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-lg leading-none text-[#f4efe5] transition active:scale-95"
                    aria-label="Tambah jumlah"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t border-white/10 bg-[#18241e] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={addFromSheet}
                className="w-full rounded-full bg-[#f7f1e7] py-3.5 text-[15px] font-bold text-[#16241c] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.7)] transition active:scale-[0.99]"
              >
                Tambah ke keranjang · {formatRupiah(sheetUnitPrice * sheetQty)}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

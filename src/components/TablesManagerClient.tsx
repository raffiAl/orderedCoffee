"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";

type TableRow = {
  id: string;
  code: string;
  label: string;
  is_active: boolean;
  created_at: string;
};

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function generateTableCode(label: string, existing: Set<string>): string {
  const digits = label.match(/\d+/)?.[0];
  const prefix = digits ? String(Number(digits)) : String(existing.size + 1);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    let suffix = "";
    for (const byte of bytes) suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    const code = `m${prefix}-${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `m${prefix}-${Date.now().toString(36).slice(-4)}`;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-latte bg-cream/60 px-3 py-2 text-sm outline-none transition focus:border-espresso";

export function TablesManagerClient() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newCode, setNewCode] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  async function loadTables() {
    const { data, error: fetchError } = await supabase
      .from("tables")
      .select("id, code, label, is_active, created_at")
      .order("label");
    if (fetchError) {
      setError(`Gagal memuat meja: ${fetchError.message}`);
      setLoading(false);
      return;
    }
    setTables((data ?? []) as TableRow[]);
    setError(null);
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (!data.session) {
        router.replace("/kasir/login");
        return;
      }
      setAuthChecked(true);
      setOrigin(window.location.origin);
      await loadTables();
    })();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/kasir/login");
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!origin || tables.length === 0) return;
    let active = true;
    (async () => {
      const entries = await Promise.all(
        tables.map(async (table) => {
          try {
            const dataUrl = await QRCode.toDataURL(`${origin}/t/${table.code}`, {
              width: 480,
              margin: 1,
              color: { dark: "#2a1c14", light: "#fffdf9" },
            });
            return [table.code, dataUrl] as const;
          } catch {
            return [table.code, ""] as const;
          }
        }),
      );
      if (active) setQrMap(Object.fromEntries(entries));
    })();
    return () => {
      active = false;
    };
  }, [tables, origin]);

  const existingCodes = useMemo(() => new Set(tables.map((t) => t.code)), [tables]);
  const activeCount = tables.filter((t) => t.is_active).length;

  async function addTable(e: FormEvent) {
    e.preventDefault();
    setAddError(null);
    const label = newLabel.trim();
    if (label.length < 1 || label.length > 40) {
      setAddError("Nama meja wajib diisi (1-40 karakter).");
      return;
    }

    let code = newCode.trim().toLowerCase();
    if (code) {
      if (!/^[a-z0-9][a-z0-9-]{3,39}$/.test(code)) {
        setAddError("Kode kustom 4-40 karakter: huruf kecil, angka, atau tanda hubung.");
        return;
      }
      if (existingCodes.has(code)) {
        setAddError("Kode tersebut sudah dipakai meja lain.");
        return;
      }
    } else {
      code = generateTableCode(label, existingCodes);
    }

    setAdding(true);
    const { data, error: insertError } = await supabase
      .from("tables")
      .insert({ code, label })
      .select("id, code, label, is_active, created_at")
      .single();
    if (insertError || !data) {
      setAddError(
        insertError?.code === "23505"
          ? "Kode tersebut sudah dipakai meja lain."
          : `Gagal menambah meja: ${insertError?.message ?? "tidak ada data"}`,
      );
      setAdding(false);
      return;
    }
    setTables((prev) => [...prev, data as TableRow].sort((a, b) => a.label.localeCompare(b.label)));
    setNewLabel("");
    setNewCode("");
    setShowAdd(false);
    setAdding(false);
  }

  async function toggleActive(table: TableRow) {
    setBusyKey(`active-${table.id}`);
    setActionError(null);
    const next = !table.is_active;
    const { error: updateError } = await supabase
      .from("tables")
      .update({ is_active: next })
      .eq("id", table.id);
    if (updateError) {
      setActionError(`Gagal mengubah status "${table.label}": ${updateError.message}`);
    } else {
      setTables((prev) =>
        prev.map((row) => (row.id === table.id ? { ...row, is_active: next } : row)),
      );
    }
    setBusyKey(null);
  }

  function startEdit(table: TableRow) {
    setEditingId(table.id);
    setEditLabel(table.label);
    setEditError(null);
  }

  async function saveEdit(e: FormEvent, table: TableRow) {
    e.preventDefault();
    setEditError(null);
    const label = editLabel.trim();
    if (label.length < 1 || label.length > 40) {
      setEditError("Nama meja wajib diisi (1-40 karakter).");
      return;
    }
    setSavingEdit(true);
    const { error: updateError } = await supabase
      .from("tables")
      .update({ label })
      .eq("id", table.id);
    if (updateError) {
      setEditError(`Gagal menyimpan: ${updateError.message}`);
    } else {
      setTables((prev) =>
        prev
          .map((row) => (row.id === table.id ? { ...row, label } : row))
          .sort((a, b) => a.label.localeCompare(b.label)),
      );
      setEditingId(null);
      setEditError(null);
    }
    setSavingEdit(false);
  }

  async function deleteTable(table: TableRow) {
    if (
      !window.confirm(
        `Hapus "${table.label}"? QR meja ini tidak bisa dipakai lagi. Riwayat pesanan lama tetap ada (tanpa nama meja). Pertimbangkan "Nonaktifkan" saja.`,
      )
    ) {
      return;
    }
    setBusyKey(`del-${table.id}`);
    setActionError(null);
    const { error: deleteError } = await supabase.from("tables").delete().eq("id", table.id);
    if (deleteError) {
      setActionError(`Gagal menghapus "${table.label}": ${deleteError.message}`);
    } else {
      setTables((prev) => prev.filter((row) => row.id !== table.id));
      if (editingId === table.id) setEditingId(null);
    }
    setBusyKey(null);
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-latte border-t-espresso" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pt-5 pb-16">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Brand href="/kasir" className="text-lg" />
          <h1 className="text-2xl font-bold tracking-tight">Meja & QR</h1>
          <p className="mt-0.5 text-xs text-mocha">
            {activeCount} meja aktif dari {tables.length}. QR mengarah ke{" "}
            {origin ? `${origin}/t/<kode>` : "alamat aplikasi ini"}.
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
            href="/kasir/menu"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Kelola Menu
          </Link>
          <Link
            href="/kasir/qr"
            className="rounded-full border border-latte bg-paper px-4 py-2 text-xs font-medium text-mocha"
          >
            Cetak semua QR
          </Link>
          <button
            type="button"
            onClick={() => {
              setShowAdd((prev) => !prev);
              setAddError(null);
            }}
            className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream"
          >
            {showAdd ? "Tutup form" : "+ Tambah meja"}
          </button>
        </div>
      </header>

      {showAdd && (
        <form
          onSubmit={addTable}
          className="mb-5 rounded-2xl border border-espresso/10 bg-paper p-4"
        >
          <p className="text-sm font-bold">Tambah meja baru</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="table-label" className="block text-xs font-semibold text-mocha">
                Nama meja
              </label>
              <input
                id="table-label"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                maxLength={40}
                placeholder="mis. Meja 07"
                className={`mt-1 ${INPUT_CLASS}`}
              />
            </div>
            <div>
              <label htmlFor="table-code" className="block text-xs font-semibold text-mocha">
                Kode QR (opsional)
              </label>
              <input
                id="table-code"
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                maxLength={40}
                placeholder="Kosongkan untuk dibuat otomatis"
                className={`mt-1 font-mono ${INPUT_CLASS}`}
              />
              <p className="mt-1 text-[11px] text-mocha/80">
                Kode acak otomatis membuat QR sulit ditebak; isi manual hanya bila perlu.
              </p>
            </div>
          </div>
          {addError && (
            <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-xs text-accent">
              {addError}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={adding}
              className="rounded-full bg-espresso px-5 py-2.5 text-xs font-semibold text-cream disabled:opacity-60"
            >
              {adding ? "Menambah…" : "Simpan meja"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-full border border-latte px-4 py-2.5 text-xs font-medium text-mocha"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {actionError && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="font-semibold">
            Tutup
          </button>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl bg-accent/10 px-4 py-2.5 text-xs text-accent">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-latte border-t-espresso" />
        </div>
      ) : tables.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-latte p-6 text-center text-sm text-mocha">
          Belum ada meja. Tambahkan meja lewat tombol di atas.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => {
            const activeBusy = busyKey === `active-${table.id}`;
            const delBusy = busyKey === `del-${table.id}`;
            const isEditing = editingId === table.id;
            const qr = qrMap[table.code];
            const url = origin ? `${origin}/t/${table.code}` : "";
            return (
              <article
                key={table.id}
                className={`flex flex-col rounded-2xl border bg-paper p-4 ${
                  table.is_active ? "border-espresso/10" : "border-accent/20 opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {isEditing ? (
                      <form onSubmit={(e) => void saveEdit(e, table)} className="flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          maxLength={40}
                          autoFocus
                          className="w-full rounded-lg border border-latte bg-cream/60 px-2.5 py-1.5 text-sm outline-none focus:border-espresso"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="rounded-full bg-espresso px-3 py-1 text-[11px] font-semibold text-cream disabled:opacity-50"
                          >
                            {savingEdit ? "Menyimpan…" : "Simpan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-full border border-latte px-3 py-1 text-[11px] font-medium text-mocha"
                          >
                            Batal
                          </button>
                        </div>
                        {editError && (
                          <p className="text-[11px] text-accent">{editError}</p>
                        )}
                      </form>
                    ) : (
                      <p className="truncate text-base font-bold">{table.label}</p>
                    )}
                    <p className="mt-0.5 font-mono text-[11px] text-mocha">{table.code}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      table.is_active ? "bg-leaf/10 text-leaf" : "bg-accent/15 text-accent"
                    }`}
                  >
                    {table.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>

                <div className="mt-3 flex flex-col items-center rounded-xl border border-latte/50 bg-cream/40 p-3">
                  {qr ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={qr}
                      alt={`QR ${table.label}`}
                      className="h-36 w-36"
                    />
                  ) : (
                    <div className="flex h-36 w-36 items-center justify-center text-xs text-mocha">
                      Memuat QR…
                    </div>
                  )}
                  <p className="mt-1.5 w-full break-all text-center font-mono text-[10px] text-mocha/70">
                    {url || `/t/${table.code}`}
                  </p>
                </div>

                {!table.is_active && (
                  <p className="mt-2 text-[11px] text-accent">
                    Meja nonaktif: QR tidak bisa dipakai memesan.
                  </p>
                )}

                <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  <button
                    type="button"
                    disabled={activeBusy}
                    onClick={() => void toggleActive(table)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${
                      table.is_active
                        ? "border border-accent/40 text-accent"
                        : "bg-leaf text-white"
                    }`}
                  >
                    {activeBusy ? "Memproses…" : table.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(table)}
                      className="rounded-full border border-latte px-3 py-1.5 text-[11px] font-medium text-mocha"
                    >
                      Edit nama
                    </button>
                  )}
                  {qr && (
                    <a
                      href={qr}
                      download={`QR-${table.label.replace(/[^a-zA-Z0-9-_]+/g, "-")}.png`}
                      className="rounded-full border border-latte px-3 py-1.5 text-[11px] font-medium text-mocha"
                    >
                      Unduh QR
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={delBusy}
                    onClick={() => void deleteTable(table)}
                    className="rounded-full border border-accent/40 px-3 py-1.5 text-[11px] font-medium text-accent disabled:opacity-50"
                  >
                    {delBusy ? "Menghapus…" : "Hapus"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

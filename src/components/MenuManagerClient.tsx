"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { supabase } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";

type OptionRow = {
  id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  sort_order: number;
};

type GroupRow = {
  id: string;
  name: string;
  max_select: number;
  sort_order: number;
  options: OptionRow[];
};

type MenuRow = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  is_available: boolean;
  sort_order: number;
  groups: GroupRow[];
};

const MENU_SELECT =
  "id, name, description, category, price, is_available, sort_order, groups:menu_option_groups(id, name, max_select, sort_order, options:menu_options(id, name, price_delta, is_default, sort_order))";

function normalizeMenu(rows: MenuRow[]): MenuRow[] {
  return rows
    .map((item) => ({
      ...item,
      groups: [...(item.groups ?? [])]
        .map((group) => ({
          ...group,
          options: [...(group.options ?? [])].sort(
            (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
          ),
        }))
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

function readInt(value: string): number | null {
  if (!/^-?\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-latte bg-cream/60 px-3 py-2 text-sm outline-none transition focus:border-espresso";
const LABEL_CLASS = "block text-xs font-semibold text-mocha";

function MenuItemEditor({
  item,
  categories,
  onClose,
  onChanged,
}: {
  item: MenuRow | null;
  categories: string[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [itemId, setItemId] = useState<string | null>(item?.id ?? null);
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [sortOrder, setSortOrder] = useState(item ? String(item.sort_order) : "0");
  const [savingItem, setSavingItem] = useState(false);
  const [itemMessage, setItemMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );

  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [groupForm, setGroupForm] = useState<{
    id: string | null;
    name: string;
    max_select: string;
    sort_order: string;
  } | null>(null);
  const [groupFormError, setGroupFormError] = useState<string | null>(null);

  const [optionForm, setOptionForm] = useState<{
    groupId: string;
    id: string | null;
    name: string;
    price_delta: string;
    is_default: boolean;
    sort_order: string;
  } | null>(null);
  const [optionFormError, setOptionFormError] = useState<string | null>(null);

  async function loadGroups(menuId: string) {
    setGroupsLoading(true);
    setGroupsError(null);
    const { data, error } = await supabase
      .from("menu_option_groups")
      .select(
        "id, name, max_select, sort_order, options:menu_options(id, name, price_delta, is_default, sort_order)",
      )
      .eq("menu_item_id", menuId);
    if (error) {
      setGroupsError(`Gagal memuat modifier: ${error.message}`);
      setGroupsLoading(false);
      return;
    }
    const rows = ((data ?? []) as unknown as GroupRow[]).map((group) => ({
      ...group,
      options: [...(group.options ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
      ),
    }));
    rows.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    setGroups(rows);
    setGroupsLoading(false);
  }

  useEffect(() => {
    if (!itemId) return;
    let active = true;
    (async () => {
      if (!active) return;
      await loadGroups(itemId);
    })();
    return () => {
      active = false;
    };
  }, [itemId]);

  async function saveItem(e: FormEvent) {
    e.preventDefault();
    setItemMessage(null);
    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const priceInt = readInt(price);
    const sortInt = readInt(sortOrder);

    if (trimmedName.length < 1 || trimmedName.length > 60) {
      setItemMessage({ kind: "error", text: "Nama menu wajib diisi (1-60 karakter)." });
      return;
    }
    if (trimmedCategory.length < 1 || trimmedCategory.length > 40) {
      setItemMessage({ kind: "error", text: "Kategori wajib diisi (1-40 karakter)." });
      return;
    }
    if (priceInt === null || priceInt < 0 || priceInt > 10_000_000) {
      setItemMessage({ kind: "error", text: "Harga harus angka bulat 0 sampai 10.000.000." });
      return;
    }
    if (sortInt === null || sortInt < 0 || sortInt > 9999) {
      setItemMessage({ kind: "error", text: "Urutan harus angka bulat 0-9999." });
      return;
    }
    if (description.trim().length > 200) {
      setItemMessage({ kind: "error", text: "Deskripsi maksimal 200 karakter." });
      return;
    }

    setSavingItem(true);
    const payload = {
      name: trimmedName,
      category: trimmedCategory,
      description: description.trim() || null,
      price: priceInt,
      sort_order: sortInt,
    };

    if (itemId) {
      const { error } = await supabase.from("menu_items").update(payload).eq("id", itemId);
      if (error) {
        setItemMessage({ kind: "error", text: `Gagal menyimpan menu: ${error.message}` });
      } else {
        setItemMessage({ kind: "ok", text: "Menu tersimpan." });
        onChanged();
      }
    } else {
      const { data, error } = await supabase
        .from("menu_items")
        .insert(payload)
        .select("id")
        .single();
      if (error || !data) {
        setItemMessage({
          kind: "error",
          text: `Gagal menambah menu: ${error?.message ?? "tidak ada data"}`,
        });
      } else {
        setItemId((data as { id: string }).id);
        setItemMessage({ kind: "ok", text: "Menu ditambahkan. Sekarang kamu bisa mengatur modifier." });
        onChanged();
      }
    }
    setSavingItem(false);
  }

  function startAddGroup() {
    setGroupFormError(null);
    setGroupForm({
      id: null,
      name: "",
      max_select: "1",
      sort_order: String(groups.length + 1),
    });
  }

  function startEditGroup(group: GroupRow) {
    setGroupFormError(null);
    setGroupForm({
      id: group.id,
      name: group.name,
      max_select: String(group.max_select),
      sort_order: String(group.sort_order),
    });
  }

  async function saveGroup(e: FormEvent) {
    e.preventDefault();
    if (!groupForm || !itemId) return;
    setGroupFormError(null);
    const trimmed = groupForm.name.trim();
    const maxSelect = readInt(groupForm.max_select);
    const sortInt = readInt(groupForm.sort_order);
    if (trimmed.length < 1 || trimmed.length > 40) {
      setGroupFormError("Nama grup wajib diisi (1-40 karakter).");
      return;
    }
    if (maxSelect === null || maxSelect < 1 || maxSelect > 20) {
      setGroupFormError("Maks pilih harus angka bulat 1-20.");
      return;
    }
    if (sortInt === null || sortInt < 0 || sortInt > 9999) {
      setGroupFormError("Urutan harus angka bulat 0-9999.");
      return;
    }
    setBusyKey("group-save");
    const payload = { name: trimmed, max_select: maxSelect, sort_order: sortInt };
    const { error } = groupForm.id
      ? await supabase.from("menu_option_groups").update(payload).eq("id", groupForm.id)
      : await supabase
          .from("menu_option_groups")
          .insert({ ...payload, menu_item_id: itemId });
    if (error) {
      setGroupFormError(`Gagal menyimpan grup: ${error.message}`);
    } else {
      setGroupForm(null);
      await loadGroups(itemId);
      onChanged();
    }
    setBusyKey(null);
  }

  async function deleteGroup(group: GroupRow) {
    if (
      !window.confirm(
        `Hapus grup "${group.name}" beserta ${group.options.length} opsinya? Pesanan lama tidak terpengaruh.`,
      )
    ) {
      return;
    }
    setBusyKey(`group-del-${group.id}`);
    const { error } = await supabase.from("menu_option_groups").delete().eq("id", group.id);
    if (error) {
      setGroupsError(`Gagal menghapus grup: ${error.message}`);
    } else {
      if (itemId) await loadGroups(itemId);
      onChanged();
    }
    setBusyKey(null);
  }

  function startAddOption(groupId: string, optionCount: number) {
    setOptionFormError(null);
    setOptionForm({
      groupId,
      id: null,
      name: "",
      price_delta: "0",
      is_default: false,
      sort_order: String(optionCount + 1),
    });
  }

  function startEditOption(groupId: string, option: OptionRow) {
    setOptionFormError(null);
    setOptionForm({
      groupId,
      id: option.id,
      name: option.name,
      price_delta: String(option.price_delta),
      is_default: option.is_default,
      sort_order: String(option.sort_order),
    });
  }

  async function saveOption(e: FormEvent) {
    e.preventDefault();
    if (!optionForm || !itemId) return;
    setOptionFormError(null);
    const trimmed = optionForm.name.trim();
    const delta = readInt(optionForm.price_delta);
    const sortInt = readInt(optionForm.sort_order);
    if (trimmed.length < 1 || trimmed.length > 50) {
      setOptionFormError("Nama opsi wajib diisi (1-50 karakter).");
      return;
    }
    if (delta === null || delta < -1_000_000 || delta > 1_000_000) {
      setOptionFormError("Selisih harga harus angka bulat -1.000.000 sampai 1.000.000.");
      return;
    }
    if (sortInt === null || sortInt < 0 || sortInt > 9999) {
      setOptionFormError("Urutan harus angka bulat 0-9999.");
      return;
    }
    setBusyKey("option-save");
    const payload = {
      name: trimmed,
      price_delta: delta,
      is_default: optionForm.is_default,
      sort_order: sortInt,
    };
    const { error } = optionForm.id
      ? await supabase.from("menu_options").update(payload).eq("id", optionForm.id)
      : await supabase.from("menu_options").insert({ ...payload, group_id: optionForm.groupId });
    if (error) {
      setOptionFormError(`Gagal menyimpan opsi: ${error.message}`);
    } else {
      setOptionForm(null);
      await loadGroups(itemId);
      onChanged();
    }
    setBusyKey(null);
  }

  async function deleteOption(group: GroupRow, option: OptionRow) {
    if (!window.confirm(`Hapus opsi "${option.name}" dari grup "${group.name}"?`)) return;
    setBusyKey(`opt-del-${option.id}`);
    const { error } = await supabase.from("menu_options").delete().eq("id", option.id);
    if (error) {
      setGroupsError(`Gagal menghapus opsi: ${error.message}`);
    } else {
      if (itemId) await loadGroups(itemId);
      onChanged();
    }
    setBusyKey(null);
  }

  const modalLabel = itemId ? "Edit Menu" : "Tambah Menu";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-espresso/40 px-4 py-6">
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-espresso/10 bg-paper p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{modalLabel}</h2>
            <p className="mt-0.5 text-xs text-mocha">
              Perubahan langsung tampil di menu pelanggan setelah mereka memuat ulang halaman.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-latte px-3 py-1.5 text-xs font-medium text-mocha"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={saveItem} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="menu-name" className={LABEL_CLASS}>
              Nama menu
            </label>
            <input
              id="menu-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="mis. Kopi Susu Gula Aren"
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </div>

          <div>
            <label htmlFor="menu-category" className={LABEL_CLASS}>
              Kategori
            </label>
            <input
              id="menu-category"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              list="menu-category-list"
              maxLength={40}
              placeholder="mis. Coffee"
              className={`mt-1 ${INPUT_CLASS}`}
            />
            <datalist id="menu-category-list">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="menu-price" className={LABEL_CLASS}>
              Harga (Rp)
            </label>
            <input
              id="menu-price"
              type="number"
              inputMode="numeric"
              min={0}
              max={10_000_000}
              step={500}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="22000"
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </div>

          <div>
            <label htmlFor="menu-sort" className={LABEL_CLASS}>
              Urutan tampil
            </label>
            <input
              id="menu-sort"
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className={`mt-1 ${INPUT_CLASS}`}
            />
            <p className="mt-1 text-[11px] text-mocha/80">Angka kecil tampil lebih dulu.</p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="menu-desc" className={LABEL_CLASS}>
              Deskripsi (opsional)
            </label>
            <textarea
              id="menu-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Bahan atau catatan singkat"
              className={`mt-1 ${INPUT_CLASS}`}
            />
          </div>

          {itemMessage && (
            <p
              className={`sm:col-span-2 rounded-xl px-3 py-2 text-xs ${
                itemMessage.kind === "ok"
                  ? "bg-leaf/10 text-leaf"
                  : "bg-accent/10 text-accent"
              }`}
            >
              {itemMessage.text}
            </p>
          )}

          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={savingItem}
              className="rounded-full bg-espresso px-5 py-2.5 text-xs font-semibold text-cream disabled:opacity-60"
            >
              {savingItem ? "Menyimpan…" : itemId ? "Simpan perubahan" : "Tambah menu"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-latte px-4 py-2.5 text-xs font-medium text-mocha"
            >
              Batal
            </button>
          </div>
        </form>

        <section className="mt-6 border-t border-latte/50 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">Modifier / pilihan</h3>
              <p className="mt-0.5 text-[11px] text-mocha">
                Grup berisi opsi (mis. Gula, Es, Extra). Satu grup bisa berisi banyak opsi.
              </p>
            </div>
            {itemId && (
              <button
                type="button"
                onClick={startAddGroup}
                disabled={busyKey !== null}
                className="rounded-full border border-espresso px-3.5 py-2 text-xs font-semibold text-espresso disabled:opacity-50"
              >
                + Grup
              </button>
            )}
          </div>

          {!itemId ? (
            <p className="mt-3 rounded-xl border border-dashed border-latte p-3 text-xs text-mocha">
              Simpan menu dulu untuk mulai menambahkan modifier.
            </p>
          ) : (
            <>
              {groupsError && (
                <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-xs text-accent">
                  {groupsError}
                </p>
              )}

              {groupForm && (
                <form
                  onSubmit={saveGroup}
                  className="mt-3 rounded-xl border border-espresso/10 bg-cream/60 p-3"
                >
                  <p className="text-xs font-semibold">
                    {groupForm.id ? "Edit grup" : "Grup baru"}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_100px_100px]">
                    <div>
                      <label className={LABEL_CLASS}>Nama grup</label>
                      <input
                        type="text"
                        value={groupForm.name}
                        onChange={(e) =>
                          setGroupForm({ ...groupForm, name: e.target.value })
                        }
                        maxLength={40}
                        placeholder="mis. Gula"
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Maks pilih</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={20}
                        step={1}
                        value={groupForm.max_select}
                        onChange={(e) =>
                          setGroupForm({ ...groupForm, max_select: e.target.value })
                        }
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Urutan</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={9999}
                        step={1}
                        value={groupForm.sort_order}
                        onChange={(e) =>
                          setGroupForm({ ...groupForm, sort_order: e.target.value })
                        }
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </div>
                  </div>
                  {groupFormError && (
                    <p className="mt-2 rounded-lg bg-accent/10 px-3 py-1.5 text-xs text-accent">
                      {groupFormError}
                    </p>
                  )}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="submit"
                      disabled={busyKey !== null}
                      className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream disabled:opacity-50"
                    >
                      {busyKey === "group-save" ? "Menyimpan…" : "Simpan grup"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupForm(null)}
                      className="rounded-full border border-latte px-3 py-2 text-xs font-medium text-mocha"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}

              {groupsLoading && groups.length === 0 ? (
                <p className="mt-3 text-xs text-mocha">Memuat modifier…</p>
              ) : groups.length === 0 && !groupForm ? (
                <p className="mt-3 rounded-xl border border-dashed border-latte p-3 text-xs text-mocha">
                  Belum ada modifier untuk menu ini.
                </p>
              ) : (
                <div className="mt-3 flex flex-col gap-3">
                  {groups.map((group) => {
                    const groupBusy =
                      busyKey === `group-del-${group.id}` || busyKey === "group-save";
                    return (
                      <div
                        key={group.id}
                        className="rounded-xl border border-espresso/10 bg-cream/40 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">
                              {group.name}{" "}
                              <span className="text-[11px] font-normal text-mocha">
                                · maks {group.max_select} · urutan {group.sort_order}
                              </span>
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditGroup(group)}
                              className="rounded-full border border-latte bg-paper px-2.5 py-1 text-[11px] font-medium text-mocha"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={groupBusy}
                              onClick={() => void deleteGroup(group)}
                              className="rounded-full border border-accent/40 px-2.5 py-1 text-[11px] font-medium text-accent disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>

                        <ul className="mt-2 flex flex-col gap-1.5">
                          {group.options.length === 0 && (
                            <li className="text-[11px] text-mocha">Belum ada opsi.</li>
                          )}
                          {group.options.map((option) => (
                            <li
                              key={option.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-2.5 py-2 text-xs"
                            >
                              <span>
                                <span className="font-medium">{option.name}</span>
                                {option.price_delta !== 0 && (
                                  <span className="text-mocha">
                                    {" "}
                                    ({option.price_delta > 0 ? "+" : ""}
                                    {formatRupiah(option.price_delta)})
                                  </span>
                                )}
                                {option.is_default && (
                                  <span className="ml-1.5 rounded-full bg-leaf/10 px-2 py-0.5 text-[10px] font-semibold text-leaf">
                                    default
                                  </span>
                                )}
                                <span className="ml-1.5 text-[10px] text-mocha/70">
                                  urutan {option.sort_order}
                                </span>
                              </span>
                              <span className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditOption(group.id, option)}
                                  className="rounded-full border border-latte px-2.5 py-0.5 text-[11px] font-medium text-mocha"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `opt-del-${option.id}`}
                                  onClick={() => void deleteOption(group, option)}
                                  className="rounded-full border border-accent/40 px-2.5 py-0.5 text-[11px] font-medium text-accent disabled:opacity-50"
                                >
                                  Hapus
                                </button>
                              </span>
                            </li>
                          ))}
                        </ul>

                        {optionForm && optionForm.groupId === group.id ? (
                          <form
                            onSubmit={saveOption}
                            className="mt-2 rounded-lg border border-latte bg-paper p-2.5"
                          >
                            <p className="text-xs font-semibold">
                              {optionForm.id ? "Edit opsi" : "Opsi baru"}
                            </p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_110px_90px]">
                              <div>
                                <label className={LABEL_CLASS}>Nama opsi</label>
                                <input
                                  type="text"
                                  value={optionForm.name}
                                  onChange={(e) =>
                                    setOptionForm({ ...optionForm, name: e.target.value })
                                  }
                                  maxLength={50}
                                  placeholder="mis. Less Sugar"
                                  className={`mt-1 ${INPUT_CLASS}`}
                                />
                              </div>
                              <div>
                                <label className={LABEL_CLASS}>Selisih harga</label>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  step={500}
                                  value={optionForm.price_delta}
                                  onChange={(e) =>
                                    setOptionForm({
                                      ...optionForm,
                                      price_delta: e.target.value,
                                    })
                                  }
                                  className={`mt-1 ${INPUT_CLASS}`}
                                />
                              </div>
                              <div>
                                <label className={LABEL_CLASS}>Urutan</label>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  max={9999}
                                  step={1}
                                  value={optionForm.sort_order}
                                  onChange={(e) =>
                                    setOptionForm({
                                      ...optionForm,
                                      sort_order: e.target.value,
                                    })
                                  }
                                  className={`mt-1 ${INPUT_CLASS}`}
                                />
                              </div>
                            </div>
                            <label className="mt-2 flex items-center gap-2 text-xs text-mocha">
                              <input
                                type="checkbox"
                                checked={optionForm.is_default}
                                onChange={(e) =>
                                  setOptionForm({
                                    ...optionForm,
                                    is_default: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 accent-espresso"
                              />
                              Pilih otomatis (default) di grup ini
                            </label>
                            {optionFormError && (
                              <p className="mt-2 rounded-lg bg-accent/10 px-3 py-1.5 text-xs text-accent">
                                {optionFormError}
                              </p>
                            )}
                            <div className="mt-2 flex gap-2">
                              <button
                                type="submit"
                                disabled={busyKey !== null}
                                className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream disabled:opacity-50"
                              >
                                {busyKey === "option-save" ? "Menyimpan…" : "Simpan opsi"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOptionForm(null)}
                                className="rounded-full border border-latte px-3 py-2 text-xs font-medium text-mocha"
                              >
                                Batal
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startAddOption(group.id, group.options.length)}
                            className="mt-2 rounded-full border border-dashed border-latte px-3 py-1.5 text-[11px] font-medium text-mocha"
                          >
                            + Opsi
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function MenuManagerClient() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [items, setItems] = useState<MenuRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Semua");
  const [editor, setEditor] = useState<{ key: number; item: MenuRow | null } | null>(null);

  async function loadMenu() {
    const { data, error: fetchError } = await supabase
      .from("menu_items")
      .select(MENU_SELECT)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (fetchError) {
      setError(`Gagal memuat menu: ${fetchError.message}`);
      setLoading(false);
      return;
    }
    setItems(normalizeMenu((data ?? []) as unknown as MenuRow[]));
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
      await loadMenu();
    })();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/kasir/login");
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const item of items) {
      if (!seen.includes(item.category)) seen.push(item.category);
    }
    return seen.sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "Semua" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const grouped = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, MenuRow[]>();
    for (const item of filtered) {
      if (!map.has(item.category)) {
        map.set(item.category, []);
        order.push(item.category);
      }
      map.get(item.category)?.push(item);
    }
    return order.map((category) => ({ category, rows: map.get(category) ?? [] }));
  }, [filtered]);

  async function toggleAvailable(item: MenuRow) {
    setBusyKey(`avail-${item.id}`);
    setActionError(null);
    const { error: updateError } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);
    if (updateError) {
      setActionError(`Gagal mengubah ketersediaan "${item.name}": ${updateError.message}`);
    } else {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, is_available: !row.is_available } : row,
        ),
      );
    }
    setBusyKey(null);
  }

  async function deleteItem(item: MenuRow) {
    if (
      !window.confirm(
        `Hapus menu "${item.name}" beserta modifiernya? Riwayat pesanan lama tetap tersimpan.`,
      )
    ) {
      return;
    }
    setBusyKey(`del-${item.id}`);
    setActionError(null);
    const { error: deleteError } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", item.id);
    if (deleteError) {
      setActionError(`Gagal menghapus "${item.name}": ${deleteError.message}`);
    } else {
      setItems((prev) => prev.filter((row) => row.id !== item.id));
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
          <h1 className="text-2xl font-bold tracking-tight">Kelola Menu</h1>
          <p className="mt-0.5 text-xs text-mocha">
            Tambah menu, atur harga & modifier, dan tandai yang sedang habis.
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
            Meja & QR
          </Link>
          <button
            type="button"
            onClick={() => setEditor({ key: Date.now(), item: null })}
            className="rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-cream"
          >
            + Tambah menu
          </button>
        </div>
      </header>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari menu…"
          className="w-full rounded-full border border-latte bg-paper px-4 py-2 text-sm outline-none focus:border-espresso sm:max-w-xs"
        />
        <div className="flex flex-wrap gap-1.5">
          {["Semua", ...categories].map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium ${
                categoryFilter === category
                  ? "border-espresso bg-espresso text-cream"
                  : "border-latte bg-paper text-mocha"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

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
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-latte p-6 text-center text-sm text-mocha">
          Belum ada menu. Tambahkan menu pertama lewat tombol di atas.
        </p>
      ) : grouped.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-latte p-6 text-center text-sm text-mocha">
          Tidak ada menu yang cocok dengan pencarian.
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map(({ category, rows }) => (
            <section key={category}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                {category}
                <span className="rounded-full bg-latte/40 px-2 py-0.5 text-[11px] font-medium text-mocha">
                  {rows.length}
                </span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {rows.map((item) => {
                  const optionCount = item.groups.reduce(
                    (sum, group) => sum + group.options.length,
                    0,
                  );
                  const availBusy = busyKey === `avail-${item.id}`;
                  const delBusy = busyKey === `del-${item.id}`;
                  return (
                    <article
                      key={item.id}
                      className={`rounded-2xl border bg-paper p-4 ${
                        item.is_available ? "border-espresso/10" : "border-accent/20 opacity-80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{item.name}</p>
                          <p className="text-[11px] text-mocha">
                            Urutan {item.sort_order}
                            {item.description ? ` · ${item.description}` : ""}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold">{formatRupiah(item.price)}</p>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            item.is_available
                              ? "bg-leaf/10 text-leaf"
                              : "bg-accent/15 text-accent"
                          }`}
                        >
                          {item.is_available ? "Tersedia" : "Habis"}
                        </span>
                        <span className="rounded-full bg-latte/30 px-2 py-0.5 text-mocha">
                          {item.groups.length} grup · {optionCount} opsi
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={availBusy}
                          onClick={() => void toggleAvailable(item)}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${
                            item.is_available
                              ? "border border-accent/40 text-accent"
                              : "bg-leaf text-white"
                          }`}
                        >
                          {availBusy
                            ? "Memproses…"
                            : item.is_available
                              ? "Tandai habis"
                              : "Tandai tersedia"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditor({ key: Date.now(), item })}
                          className="rounded-full border border-latte px-3 py-1.5 text-[11px] font-medium text-mocha"
                        >
                          Edit & modifier
                        </button>
                        <button
                          type="button"
                          disabled={delBusy}
                          onClick={() => void deleteItem(item)}
                          className="rounded-full border border-accent/40 px-3 py-1.5 text-[11px] font-medium text-accent disabled:opacity-50"
                        >
                          {delBusy ? "Menghapus…" : "Hapus"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {editor && (
        <MenuItemEditor
          key={editor.key}
          item={editor.item}
          categories={categories}
          onClose={() => {
            setEditor(null);
            void loadMenu();
          }}
          onChanged={() => void loadMenu()}
        />
      )}
    </main>
  );
}

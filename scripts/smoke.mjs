import { createClient } from "@supabase/supabase-js";

const BASE = process.env.SMOKE_BASE ?? "http://localhost:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const staffEmail = process.env.STAFF_EMAIL ?? "kasir@kopi.local";
const staffPassword = process.env.SMOKE_STAFF_PASSWORD;
const tableCode = process.env.SMOKE_TABLE ?? "m1-4h7k";

if (!url || !publishable || !secret || !staffPassword) {
  console.error("Env belum lengkap (butuh Supabase URL/keys + SMOKE_STAFF_PASSWORD)");
  process.exit(1);
}

const anon = createClient(url, publishable, { auth: { persistSession: false } });
const admin = createClient(url, secret, { auth: { persistSession: false } });

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) {
    console.log(`PASS  ${name}${extra ? " — " + extra : ""}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${name}${extra ? " — " + extra : ""}`);
  }
}

const createdIds = [];

async function createTestOrder(name) {
  const { data: menu, error: menuError } = await anon.rpc("get_menu", {
    p_table_code: tableCode,
  });
  if (menuError) throw new Error("get_menu: " + menuError.message);

  const drink = menu.items.find((i) => i.name === "Kopi Susu Gula Aren");
  const food = menu.items.find((i) => i.name === "Butter Croissant");
  if (!drink || !food) throw new Error("Menu seed tidak ditemukan");

  const gula = drink.groups.find((g) => g.name === "Gula");
  const es = drink.groups.find((g) => g.name === "Es");
  const extra = drink.groups.find((g) => g.name === "Extra");
  const lessSugar = gula.options.find((o) => o.name === "Less Sugar");
  const lessIce = es.options.find((o) => o.name === "Less Ice");
  const extraShot = extra.options.find((o) => o.name === "Extra Shot");

  const items = [
    {
      menu_item_id: drink.id,
      quantity: 2,
      option_ids: [lessSugar.id, lessIce.id, extraShot.id],
      note: "test panas",
    },
    { menu_item_id: food.id, quantity: 1, option_ids: [], note: null },
  ];

  const { data, error } = await anon.rpc("create_order", {
    p_table_code: tableCode,
    p_customer_name: name,
    p_items: items,
    p_push: null,
  });
  if (error) throw new Error("create_order: " + error.message);
  createdIds.push(data.id);
  return { order: data, drink, food };
}

async function main() {
  // 1. Customer creates order
  const { order, drink, food } = await createTestOrder("Tes Otomatis");
  check("create_order mengembalikan id & kode", Boolean(order.id && order.code), `#${order.code}`);
  const expectedTotal = (drink.price + 0 + 0 + 6000) * 2 + food.price;
  check("total harga sesuai modifier", order.total === expectedTotal, `${order.total} vs ${expectedTotal}`);

  // 2. Status awal
  let { data: statusData, error: statusError } = await anon.rpc("get_order_status", {
    p_order_id: order.id,
  });
  check("get_order_status pending", !statusError && statusData?.status === "pending");
  check("item & opsi tersimpan", statusData?.items?.length === 2 && statusData.items[0].options.length === 3);

  // 3. Harga dimanipulasi dari client harus diabaikan; opsi item lain harus ditolak
  const { error: badOptionError } = await anon.rpc("create_order", {
    p_table_code: tableCode,
    p_customer_name: "Tes Opsi Salah",
    p_items: [
      {
        menu_item_id: food.id,
        quantity: 1,
        option_ids: [drink.groups[0].options[0].id],
        note: null,
      },
    ],
    p_push: null,
  });
  check("opsi menu yang tidak cocok ditolak", Boolean(badOptionError));

  // 4. Anon tidak boleh baca tabel orders langsung
  const { data: anonOrders, error: anonOrdersError } = await anon
    .from("orders")
    .select("id")
    .limit(1);
  check(
    "anon tidak bisa baca tabel orders",
    Boolean(anonOrdersError) || (anonOrders?.length ?? 0) === 0,
    anonOrdersError?.message ?? "0 rows",
  );

  // 5. Login kasir
  const kasir = createClient(url, publishable, { auth: { persistSession: false } });
  const { data: loginData, error: loginError } = await kasir.auth.signInWithPassword({
    email: staffEmail,
    password: staffPassword,
  });
  check("login kasir", !loginError && Boolean(loginData.session?.access_token));
  if (loginError) throw loginError;
  const token = loginData.session.access_token;

  // 6. Kasir bisa baca orders via RLS
  const { data: staffOrders, error: staffOrdersError } = await kasir
    .from("orders")
    .select("id, code, orders_items:order_items(name, quantity)")
    .eq("id", order.id);
  check(
    "kasir bisa baca order + items",
    !staffOrdersError && staffOrders?.length === 1,
    staffOrdersError?.message ?? "",
  );

  async function transition(id, body, tokenOverride) {
    const res = await fetch(`${BASE}/api/kasir/orders/${id}/status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenOverride ?? token}`,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  }

  // 7. Guard API
  const noAuth = await transition(order.id, { status: "accepted" }, "salah");
  check("API menolak token tidak valid", noAuth.status === 401 || noAuth.status === 403);

  // 8. Transisi utama
  const acc = await transition(order.id, { status: "accepted" });
  check("accepted sukses", acc.status === 200 && acc.json.order?.status === "accepted");

  const skip = await transition(order.id, { status: "picked" });
  check("transisi tidak valid (accepted→picked) ditolak 409", skip.status === 409);

  const ready = await transition(order.id, { status: "ready" });
  check(
    "ready sukses",
    ready.status === 200 && ready.json.order?.status === "ready",
    `push=${JSON.stringify(ready.json.push)}`,
  );

  ({ data: statusData } = await anon.rpc("get_order_status", { p_order_id: order.id }));
  check("status pelanggan jadi ready", statusData?.status === "ready" && Boolean(statusData.ready_at));

  const picked = await transition(order.id, { status: "picked" });
  check("picked sukses", picked.status === 200 && picked.json.order?.status === "picked");

  // 9. Reject flow
  const second = await createTestOrder("Tes Tolak");
  const rejectNoReason = await transition(second.order.id, { status: "rejected" });
  check("reject tanpa alasan ditolak 400", rejectNoReason.status === 400);
  const rejected = await transition(second.order.id, { status: "rejected", reason: "Bahan habis" });
  check("reject dengan alasan sukses", rejected.status === 200 && rejected.json.order?.status === "rejected");

  const { data: rejectedStatus } = await anon.rpc("get_order_status", {
    p_order_id: second.order.id,
  });
  check(
    "alasan reject terbaca pelanggan",
    rejectedStatus?.status === "rejected" && rejectedStatus?.reject_reason === "Bahan habis",
  );

  // 10. Halaman utama & rekap bisa diakses
  const home = await fetch(BASE);
  check("GET / = 200", home.status === 200);

  const rekap = await fetch(`${BASE}/kasir/rekap`);
  check(
    "GET /kasir/rekap = 200",
    rekap.status === 200 && (await rekap.text()).includes("Rekap"),
  );

  // Cleanup data tes; counter harian dikembalikan ke posisi pesanan nyata yang tersisa
  const { error: delOrdersError } = await admin.from("orders").delete().in("id", createdIds);
  if (delOrdersError) console.error("Gagal cleanup orders:", delOrdersError.message);
  const { data: firstRow } = await admin
    .from("orders")
    .select("order_date")
    .eq("id", createdIds[0])
    .maybeSingle();
  const day = firstRow?.order_date ?? new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const { data: remainingOrders, error: remainingError } = await admin
    .from("orders")
    .select("code")
    .eq("order_date", day);
  if (remainingError) {
    console.error("Gagal baca sisa orders:", remainingError.message);
  } else {
    const seqs = (remainingOrders ?? [])
      .map((row) => Number.parseInt(String(row.code).split("-")[1] ?? "", 10))
      .filter((n) => Number.isFinite(n));
    const counterError =
      seqs.length === 0
        ? (await admin.from("order_counters").delete().eq("day", day)).error
        : (
            await admin
              .from("order_counters")
              .upsert({ day, last_seq: Math.max(...seqs) }, { onConflict: "day" })
          ).error;
    if (counterError) console.error("Gagal sinkron counter:", counterError.message);
  }

  console.log(failures === 0 ? "\nSEMUA TES LULUS" : `\n${failures} TES GAGAL`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FATAL:", err?.message ?? err);
  process.exit(1);
});

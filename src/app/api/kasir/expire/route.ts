import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendOrderPush } from "@/lib/push-server";

const STAFF_EMAIL = process.env.STAFF_EMAIL ?? "kasir@kopi.local";
const EXPIRE_AFTER_MS = 30 * 60 * 1000;

function requestOrigin(request: Request): string | undefined {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return undefined;
  const proto = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  return `${proto}://${host.split(",")[0].trim()}`;
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user || userData.user.email !== STAFF_EMAIL) {
      return NextResponse.json({ error: "Akses kasir ditolak." }, { status: 403 });
    }

    const cutoff = new Date(Date.now() - EXPIRE_AFTER_MS).toISOString();
    const { data: stale, error: staleError } = await admin
      .from("orders")
      .select("id, code, customer_name, ready_at")
      .eq("status", "ready")
      .lt("ready_at", cutoff)
      .order("ready_at", { ascending: true })
      .limit(50);
    if (staleError) throw staleError;

    const origin = requestOrigin(request);
    let expired = 0;
    let sent = 0;
    let failed = 0;
    const now = new Date().toISOString();

    for (const row of stale ?? []) {
      const { data: updated, error: updateError } = await admin
        .from("orders")
        .update({ status: "expired", expired_at: now })
        .eq("id", row.id)
        .eq("status", "ready")
        .select("id, code, customer_name")
        .maybeSingle();
      if (updateError) {
        console.error("Gagal menandai kedaluwarsa", row.id, updateError.message);
        continue;
      }
      if (!updated) continue;

      expired += 1;
      const push = await sendOrderPush(
        { id: updated.id, code: updated.code, customer_name: updated.customer_name },
        "expired",
        origin,
      );
      sent += push.sent;
      failed += push.failed;

      await admin.from("push_subscriptions").delete().eq("order_id", row.id);
    }

    return NextResponse.json({ ok: true, expired, sent, failed });
  } catch (err) {
    console.error("POST /api/kasir/expire error", err);
    return NextResponse.json({ error: "Terjadi kesalahan di server." }, { status: 500 });
  }
}

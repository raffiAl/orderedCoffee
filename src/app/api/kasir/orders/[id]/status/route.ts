import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendOrderPush } from "@/lib/push-server";

const STAFF_EMAIL = process.env.STAFF_EMAIL ?? "kasir@kopi.local";

function requestOrigin(request: Request): string | undefined {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return undefined;
  const proto = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  return `${proto}://${host.split(",")[0].trim()}`;
}

const STATUS_LABEL: Record<string, string> = {
  pending: "menunggu pembayaran",
  accepted: "sedang disiapkan",
  ready: "siap diambil",
  picked: "sudah diambil",
  rejected: "ditolak",
  expired: "kedaluwarsa",
};

type TargetStatus = "accepted" | "rejected" | "ready" | "picked";

const TRANSITIONS: Record<
  TargetStatus,
  { from: string[]; stamp: string; needsReason?: boolean; label: string }
> = {
  accepted: { from: ["pending"], stamp: "accepted_at", label: "diterima" },
  rejected: {
    from: ["pending", "accepted"],
    stamp: "rejected_at",
    needsReason: true,
    label: "ditolak",
  },
  ready: { from: ["accepted"], stamp: "ready_at", label: "ditandai siap" },
  picked: { from: ["ready"], stamp: "picked_at", label: "ditandai sudah diambil" },
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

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

    const body = (await request.json().catch(() => null)) as {
      status?: string;
      reason?: string;
    } | null;
    const target = body?.status as TargetStatus | undefined;
    const rule = target ? TRANSITIONS[target] : undefined;
    if (!target || !rule) {
      return NextResponse.json({ error: "Aksi status tidak dikenal." }, { status: 400 });
    }

    const reason = (body?.reason ?? "").trim();
    if (rule.needsReason && (reason.length < 1 || reason.length > 120)) {
      return NextResponse.json(
        { error: "Alasan penolakan wajib diisi (1-120 karakter)." },
        { status: 400 },
      );
    }

    const { data: current, error: currentError } = await admin
      .from("orders")
      .select("id, code, customer_name, status")
      .eq("id", id)
      .maybeSingle();

    if (currentError) throw currentError;
    if (!current) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }
    if (!rule.from.includes(current.status)) {
      return NextResponse.json(
        {
          error: `Pesanan #${current.code} berstatus ${
            STATUS_LABEL[current.status] ?? current.status
          }, tidak bisa ${rule.label}.`,
        },
        { status: 409 },
      );
    }

    const patch: Record<string, unknown> = {
      status: target,
      [rule.stamp]: new Date().toISOString(),
    };
    if (rule.needsReason) patch.reject_reason = reason;

    const { data: updated, error: updateError } = await admin
      .from("orders")
      .update(patch)
      .eq("id", id)
      .eq("status", current.status)
      .select(
        "id, code, customer_name, status, reject_reason, accepted_at, ready_at, picked_at, rejected_at",
      )
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      return NextResponse.json(
        { error: "Pesanan sudah diubah di perangkat lain. Muat ulang daftar." },
        { status: 409 },
      );
    }

    let push: Awaited<ReturnType<typeof sendOrderPush>> | null = null;
    if (target === "accepted" || target === "ready" || target === "rejected") {
      push = await sendOrderPush(
        {
          id: updated.id,
          code: updated.code,
          customer_name: updated.customer_name,
          reject_reason: updated.reject_reason ?? reason,
        },
        target,
        requestOrigin(request),
      );
    }

    if (target === "picked" || target === "rejected") {
      await admin.from("push_subscriptions").delete().eq("order_id", id);
    }

    return NextResponse.json({ ok: true, order: updated, push });
  } catch (err) {
    console.error("POST /api/kasir/orders/[id]/status error", err);
    return NextResponse.json({ error: "Terjadi kesalahan di server." }, { status: 500 });
  }
}

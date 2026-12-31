import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushKind = "accepted" | "ready" | "rejected" | "expired";

type PushableOrder = {
  id: string;
  code: string;
  customer_name: string;
  reject_reason?: string | null;
};

type PushResult = { sent: number; failed: number; removed: number; skipped?: boolean };

function buildPayload(order: PushableOrder, kind: PushKind) {
  if (kind === "ready") {
    return {
      title: `Pesanan ${order.code} siap diambil!`,
      body: `Atas nama ${order.customer_name}, silakan ambil pesananmu di kasir.`,
      tag: `order-${order.id}-ready`,
      url: `/order/${order.id}`,
      requireInteraction: true,
      renotify: true,
      vibrate: [300, 150, 300, 150, 300],
    };
  }
  if (kind === "rejected") {
    const reason = (order.reject_reason ?? "").trim() || "tidak disebutkan";
    return {
      title: `Pesanan ${order.code} ditolak`,
      body: `Pesanan atas nama ${order.customer_name} tidak bisa diproses. Alasan: ${reason}. Hubungi kasir untuk bantuan.`,
      tag: `order-${order.id}-rejected`,
      url: `/order/${order.id}`,
      requireInteraction: false,
      renotify: true,
      vibrate: [250, 120, 250],
    };
  }
  if (kind === "expired") {
    return {
      title: `Pesanan ${order.code} kedaluwarsa`,
      body: `Pesanan atas nama ${order.customer_name} tidak diambil dalam 30 menit setelah siap. Hubungi kasir bila masih membutuhkannya.`,
      tag: `order-${order.id}-expired`,
      url: `/order/${order.id}`,
      requireInteraction: true,
      renotify: true,
      vibrate: [250, 120, 250, 120, 250],
    };
  }
  return {
    title: `Pesanan ${order.code} diterima`,
    body: `Pembayaran diterima. Pesanan atas nama ${order.customer_name} sedang disiapkan.`,
    tag: `order-${order.id}-accepted`,
    url: `/order/${order.id}`,
    requireInteraction: false,
    renotify: false,
    vibrate: [200, 100, 200],
  };
}

function resolveVapidSubject(fallbackOrigin?: string): string | null {
  const configured = process.env.VAPID_SUBJECT?.trim() ?? "";
  const invalid =
    !configured ||
    /localhost/i.test(configured) ||
    /\.local(?::\d+)?(?:\/|$)/i.test(configured);
  if (!invalid) return configured;
  if (fallbackOrigin && /^https:\/\//i.test(fallbackOrigin)) return fallbackOrigin;
  return configured || null;
}

export async function sendOrderPush(
  order: PushableOrder,
  kind: PushKind,
  fallbackOrigin?: string,
): Promise<PushResult> {
  const subject = resolveVapidSubject(fallbackOrigin);
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!subject || !publicKey || !privateKey) {
    return { sent: 0, failed: 0, removed: 0, skipped: true };
  }

  setVapidDetails(subject, publicKey, privateKey);

  const admin = createAdminClient();
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("order_id", order.id);

  if (error) {
    console.error("Gagal membaca push_subscriptions", error.message);
    return { sent: 0, failed: 0, removed: 0 };
  }
  if (!subs || subs.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const payload = JSON.stringify(buildPayload(order, kind));
  let sent = 0;
  let failed = 0;
  let removed = 0;
  const staleIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          {
            TTL: kind === "rejected" || kind === "expired" ? 3600 : 900,
            urgency: kind === "ready" || kind === "expired" ? "high" : "normal",
          },
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        } else {
          const body = (err as { body?: string }).body;
          console.error("Push gagal dikirim", statusCode ?? err, body ? String(body).slice(0, 200) : "");
        }
      }
    }),
  );

  if (staleIds.length > 0) {
    const { error: delError } = await admin
      .from("push_subscriptions")
      .delete()
      .in("id", staleIds);
    if (delError) {
      console.error("Gagal menghapus subscription kedaluwarsa", delError.message);
    } else {
      removed = staleIds.length;
    }
  }

  return { sent, failed, removed };
}

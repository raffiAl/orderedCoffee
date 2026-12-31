"use client";

export type BrowserPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isInsecureContext(): boolean {
  return typeof window !== "undefined" && window.isSecureContext === false;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export const INSECURE_CONTEXT_REASON =
  "Notifikasi butuh alamat aman (HTTPS). Buka aplikasi lewat https:// atau localhost untuk mengaktifkan notifikasi.";

export function pushPermission(): NotificationPermission | "unsupported" {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) return existing;
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch (err) {
    console.error("Gagal mendaftarkan service worker", err);
    return null;
  }
}

function toPayload(sub: PushSubscription): BrowserPushSubscription | null {
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, p256dh, auth };
}

/** Ambil subscription yang sudah ada tanpa meminta izin. */
export async function getExistingPushSubscription(): Promise<BrowserPushSubscription | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  try {
    const reg = await getRegistration();
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub ? toPayload(sub) : null;
  } catch (err) {
    console.error("Gagal membaca push subscription", err);
    return null;
  }
}

/** Minta izin + subscribe. Harus dipanggil dari aksi user (klik). */
export async function enablePush(): Promise<{
  ok: boolean;
  subscription?: BrowserPushSubscription;
  reason?: string;
}> {
  if (isIOS() && !isStandalonePwa()) {
    return {
      ok: false,
      reason:
        "Di iPhone, tambahkan dulu situs ini ke Layar Utama (Share → Add to Home Screen), lalu buka dari ikon tersebut untuk mengaktifkan notifikasi.",
    };
  }

  if (!pushSupported()) {
    return {
      ok: false,
      reason: isInsecureContext()
        ? INSECURE_CONTEXT_REASON
        : "Browser ini belum mendukung notifikasi web. Di iPhone, tambahkan dulu situs ini ke Layar Utama.",
    };
  }

  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidKey) {
    return { ok: false, reason: "VAPID public key belum dikonfigurasi." };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        reason:
          permission === "denied"
            ? "Izin notifikasi ditolak. Aktifkan lewat pengaturan browser/HP."
            : "Izin notifikasi belum diberikan.",
      };
    }

    const reg = await getRegistration();
    if (!reg) return { ok: false, reason: "Service worker gagal didaftarkan." };

    const existing = await reg.pushManager.getSubscription();
    const sub =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      }));

    const payload = toPayload(sub);
    if (!payload) return { ok: false, reason: "Data subscription tidak lengkap." };
    return { ok: true, subscription: payload };
  } catch (err) {
    console.error("Gagal mengaktifkan push", err);
    const name = err instanceof DOMException ? err.name : "";
    let reason = "Gagal mengaktifkan notifikasi. Coba lagi atau cek pengaturan browser.";
    if (name === "NotAllowedError") {
      reason = "Izin notifikasi ditolak atau diblokir browser. Cek pengaturan situs di browser.";
    } else if (name === "AbortError") {
      reason =
        "Browser gagal membuat langganan push. Di Brave, aktifkan \"Use Google services for push messaging\" di Pengaturan → Privacy, atau coba Chrome/Edge. Pastikan juga bukan mode privat.";
    } else if (name === "NotSupportedError" || name === "SecurityError") {
      reason =
        "Browser ini tidak mengizinkan push di konteks ini. Buka lewat HTTPS dan pastikan bukan mode privat.";
    }
    return { ok: false, reason };
  }
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOSDevice = /iPad|iPhone|iPod/.test(ua);
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return iOSDevice || iPadOS;
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

export function iosNeedsInstallHint(): boolean {
  return isIOS() && !isStandalonePwa();
}

/* orderedCoffee service worker — Web Push */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Pass-through fetch handler (membantu syarat installability PWA).
self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "orderedCoffee", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "orderedCoffee";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge.png",
    vibrate: Array.isArray(data.vibrate) ? data.vibrate : [250, 120, 250, 120, 250],
    requireInteraction: Boolean(data.requireInteraction),
    renotify: Boolean(data.renotify),
    tag: data.tag || "orderedcoffee",
    data: { url: data.url || "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if ("focus" in client) {
          try {
            await client.focus();
            if ("navigate" in client) {
              await client.navigate(targetUrl);
            }
            return;
          } catch {
            // lanjut buka window baru
          }
        }
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});

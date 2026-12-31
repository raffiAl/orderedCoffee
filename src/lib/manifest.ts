import type { MetadataRoute } from "next";

export function buildManifest(startUrl: string): MetadataRoute.Manifest {
  return {
    name: "orderedCoffee — Pesan & Ambil",
    short_name: "orderedCoffee",
    description:
      "Pesan kopi dari meja, bayar di kasir, dan dapat notifikasi saat pesanan siap diambil.",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    background_color: "#f7f2ea",
    theme_color: "#2a1c14",
    lang: "id",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

import { buildManifest } from "@/lib/manifest";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(JSON.stringify(buildManifest(`/order/${id}`)), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

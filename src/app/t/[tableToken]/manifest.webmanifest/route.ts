import { buildManifest } from "@/lib/manifest";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ tableToken: string }> },
) {
  const { tableToken } = await params;
  if (!/^[a-zA-Z0-9-]{1,40}$/.test(tableToken)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(JSON.stringify(buildManifest(`/t/${tableToken}`)), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

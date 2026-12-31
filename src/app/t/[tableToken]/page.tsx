import type { Metadata } from "next";
import { MenuClient } from "@/components/MenuClient";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tableToken: string }>;
}): Promise<Metadata> {
  const { tableToken } = await params;
  return { manifest: `/t/${encodeURIComponent(tableToken)}/manifest.webmanifest` };
}

export default async function TableOrderPage({
  params,
}: {
  params: Promise<{ tableToken: string }>;
}) {
  const { tableToken } = await params;
  return <MenuClient tableToken={tableToken} />;
}

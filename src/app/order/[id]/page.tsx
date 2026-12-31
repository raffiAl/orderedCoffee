import type { Metadata } from "next";
import { OrderStatusClient } from "@/components/OrderStatusClient";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { manifest: `/order/${encodeURIComponent(id)}/manifest.webmanifest` };
}

export default async function OrderStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderStatusClient orderId={id} />;
}

import { OrderStatusClient } from "@/components/OrderStatusClient";

export const instant = false;

export default async function OrderStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderStatusClient orderId={id} />;
}

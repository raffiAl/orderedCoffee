import { MenuClient } from "@/components/MenuClient";

export const instant = false;

export default async function TableOrderPage({
  params,
}: {
  params: Promise<{ tableToken: string }>;
}) {
  const { tableToken } = await params;
  return <MenuClient tableToken={tableToken} />;
}

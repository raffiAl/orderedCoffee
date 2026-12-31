export type OrderStatus =
  | "pending"
  | "accepted"
  | "ready"
  | "picked"
  | "rejected"
  | "expired";

export type MenuOption = {
  id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
};

export type MenuOptionGroup = {
  id: string;
  name: string;
  max_select: number;
  options: MenuOption[];
};

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  is_available: boolean;
  groups: MenuOptionGroup[];
};

export type MenuResponse = {
  table: { label: string };
  items: MenuItem[];
};

export type OrderLineOption = {
  id: string;
  group: string;
  name: string;
  price_delta: number;
};

export type OrderLine = {
  name: string;
  quantity: number;
  unit_price: number;
  options: OrderLineOption[];
  note: string | null;
};

export type OrderStatusResponse = {
  id: string;
  code: string;
  customer_name: string;
  status: OrderStatus;
  total: number;
  reject_reason: string | null;
  created_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  picked_at: string | null;
  rejected_at: string | null;
  expired_at: string | null;
  table_label: string | null;
  has_push: boolean;
  items: OrderLine[];
};

export type ReadyOrder = {
  code: string;
  customer_name: string;
  ready_at: string;
  table_label: string | null;
};

export type CartLine = {
  key: string;
  menuItemId: string;
  name: string;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  optionIds: string[];
  optionLabels: string[];
  note: string;
};

export type KasirOrder = {
  id: string;
  code: string;
  customer_name: string;
  status: OrderStatus;
  total: number;
  reject_reason: string | null;
  created_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  picked_at: string | null;
  rejected_at: string | null;
  expired_at: string | null;
  tables: { label: string } | { label: string }[] | null;
  order_items: {
    name: string;
    quantity: number;
    unit_price: number;
    options: OrderLineOption[];
    note: string | null;
  }[];
};

export type ReportOrder = {
  id: string;
  code: string;
  customer_name: string;
  status: OrderStatus;
  total: number;
  reject_reason: string | null;
  created_at: string;
  picked_at: string | null;
  rejected_at: string | null;
  expired_at: string | null;
  tables: { label: string } | { label: string }[] | null;
  order_items: {
    name: string;
    quantity: number;
    unit_price: number;
  }[];
};

export type PushPayload = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Menunggu bayar di kasir",
  accepted: "Sedang disiapkan",
  ready: "Siap diambil",
  picked: "Sudah diambil",
  rejected: "Pesanan ditolak",
  expired: "Kedaluwarsa",
};

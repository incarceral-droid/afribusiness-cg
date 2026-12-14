import { database } from "@/lib/db";

export type PurchaseOrderStatus = "EN_ATTENTE" | "PARTIELLEMENT_RECU" | "RECU" | "ANNULEE";

export type PurchaseOrderItemRecord = {
  id: string;
  productId: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
};

export type PurchaseOrderRecord = {
  id: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  notes: string;
  createdAt: string;
  receivedAt: string | null;
  total: number;
  items: PurchaseOrderItemRecord[];
};

export async function getPurchaseOrders(companyId: string): Promise<PurchaseOrderRecord[]> {
  const rows = await database.prepare(`
    SELECT o.id,o.supplier_id,o.status,o.expected_date,o.notes,o.created_at,o.received_at,
      s.name AS supplier_name,
      i.id AS item_id,i.product_id,i.product_name,i.quantity_ordered,i.quantity_received,i.unit_cost
    FROM purchase_orders o
    JOIN suppliers s ON s.id = o.supplier_id AND s.company_id = o.company_id
    LEFT JOIN purchase_order_items i ON i.purchase_order_id = o.id
    WHERE o.company_id = ?
    ORDER BY o.created_at DESC,LOWER(i.product_name)
  `).all(companyId) as Array<{
    id: string;
    supplier_id: string;
    supplier_name: string;
    status: PurchaseOrderStatus;
    expected_date: string | null;
    notes: string;
    created_at: string;
    received_at: string | null;
    item_id: string | null;
    product_id: string | null;
    product_name: string | null;
    quantity_ordered: number | null;
    quantity_received: number | null;
    unit_cost: number | null;
  }>;
  const orders = new Map<string, PurchaseOrderRecord>();

  for (const row of rows) {
    let order = orders.get(row.id);
    if (!order) {
      order = {
        id: row.id,
        supplierId: row.supplier_id,
        supplierName: row.supplier_name,
        status: row.status,
        expectedDate: row.expected_date,
        notes: row.notes,
        createdAt: row.created_at,
        receivedAt: row.received_at,
        total: 0,
        items: [],
      };
      orders.set(row.id, order);
    }
    if (row.item_id && row.product_id && row.product_name !== null &&
        row.quantity_ordered !== null && row.quantity_received !== null && row.unit_cost !== null) {
      order.total += row.quantity_ordered * row.unit_cost;
      order.items.push({
        id: row.item_id,
        productId: row.product_id,
        productName: row.product_name,
        quantityOrdered: row.quantity_ordered,
        quantityReceived: row.quantity_received,
        unitCost: row.unit_cost,
      });
    }
  }
  return [...orders.values()];
}

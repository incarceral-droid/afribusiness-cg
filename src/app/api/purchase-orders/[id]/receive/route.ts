import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";
import { getPurchaseOrders } from "@/lib/procurement";

type ReceiptLine = { itemId: string; quantity: number };
type OrderLine = {
  id: string;
  product_id: string;
  quantity_ordered: number;
  quantity_received: number;
  unit_cost: number;
  stock: number;
  purchase_price: number;
};

class RollbackResponse extends Error {
  constructor(readonly response: NextResponse) {
    super("The transaction must be rolled back.");
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/purchase-orders/[id]/receive">,
) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id: orderId } = await context.params;
  const body = await request.json().catch(() => null);
  const operationId = typeof body?.id === "string" ? body.id : "";
  const rawLines: unknown[] = Array.isArray(body?.lines) ? body.lines : [];
  if (!orderId || !operationId || operationId.length > 64 || rawLines.length < 1 || rawLines.length > 50) {
    return NextResponse.json({ error: "La réception doit contenir un identifiant et des quantités valides." }, { status: 400 });
  }
  const lines: ReceiptLine[] = rawLines.map((value) => {
    const line = value && typeof value === "object" ? value as Record<string, unknown> : {};
    return { itemId: typeof line.itemId === "string" ? line.itemId : "", quantity: Number(line.quantity) };
  });
  if (lines.some((line) => !line.itemId || !Number.isSafeInteger(line.quantity) || line.quantity < 0) ||
      new Set(lines.map((line) => line.itemId)).size !== lines.length || !lines.some((line) => line.quantity > 0)) {
    return NextResponse.json({ error: "Indiquez une quantité entière positive pour au moins un article." }, { status: 400 });
  }

  try {
    return await database.transaction(async () => {
    const previousReceipt = await database.prepare(
      "SELECT purchase_order_id FROM purchase_receipts WHERE company_id = ? AND client_operation_id = ?",
    ).get(user.companyId, operationId) as { purchase_order_id: string } | undefined;
    if (previousReceipt) {
      if (previousReceipt.purchase_order_id !== orderId) {
        throw new RollbackResponse(NextResponse.json({ error: "Cet identifiant de réception est déjà utilisé." }, { status: 409 }));
      }
      const currentOrder = await database.prepare(
        "SELECT status FROM purchase_orders WHERE id = ? AND company_id = ?",
      ).get(orderId, user.companyId) as { status: string } | undefined;
      if (!currentOrder) {
        throw new RollbackResponse(NextResponse.json({ error: "Commande introuvable." }, { status: 404 }));
      }
      return NextResponse.json({
        order: (await getPurchaseOrders(user.companyId)).find((purchaseOrder) => purchaseOrder.id === orderId),
        duplicate: true,
      });
    }

    const order = await database.prepare(
      "SELECT status FROM purchase_orders WHERE id = ? AND company_id = ?",
    ).get(orderId, user.companyId) as { status: string } | undefined;
    if (!order) {
      throw new RollbackResponse(NextResponse.json({ error: "Commande introuvable dans cette entreprise." }, { status: 404 }));
    }
    if (order.status === "ANNULEE" || order.status === "RECU") {
      throw new RollbackResponse(NextResponse.json({ error: "Cette commande ne peut plus recevoir de marchandises." }, { status: 409 }));
    }

    const orderLines = await database.prepare(`
      SELECT i.id,i.product_id,i.quantity_ordered,i.quantity_received,i.unit_cost,
        p.stock,p.purchase_price
      FROM purchase_order_items i
      JOIN purchase_orders o ON o.id = i.purchase_order_id AND o.company_id = ?
      JOIN products p ON p.id = i.product_id AND p.company_id = o.company_id AND p.active = 1
      WHERE i.purchase_order_id = ?
      ${database.isPostgres ? "FOR UPDATE OF i, p" : ""}
    `).all(user.companyId, orderId) as OrderLine[];
    const orderLineById = new Map(orderLines.map((line) => [line.id, line]));
    for (const receiptLine of lines) {
      const orderLine = orderLineById.get(receiptLine.itemId);
      if (!orderLine || receiptLine.quantity > orderLine.quantity_ordered - orderLine.quantity_received) {
        throw new RollbackResponse(NextResponse.json({ error: "Une quantité dépasse le reste à recevoir pour cette commande." }, { status: 409 }));
      }
    }

    const receiptId = randomUUID();
    await database.prepare(`
      INSERT INTO purchase_receipts (id,company_id,purchase_order_id,user_id,client_operation_id)
      VALUES (?,?,?,?,?)
    `).run(receiptId, user.companyId, orderId, user.id, operationId);

    for (const receiptLine of lines.filter((line) => line.quantity > 0)) {
      const orderLine = orderLineById.get(receiptLine.itemId)!;
      const nextStock = orderLine.stock + receiptLine.quantity;
      const currentStockValue = orderLine.stock * orderLine.purchase_price;
      const receivedValue = receiptLine.quantity * orderLine.unit_cost;
      if (!Number.isSafeInteger(nextStock) || !Number.isSafeInteger(currentStockValue) ||
          !Number.isSafeInteger(receivedValue) || !Number.isSafeInteger(currentStockValue + receivedValue)) {
        throw new RollbackResponse(NextResponse.json({ error: "La valeur du stock dépasse la limite autorisée." }, { status: 400 }));
      }
      const nextPurchasePrice = Math.round((currentStockValue + receivedValue) / nextStock);
      const productUpdate = await database.prepare(`
        UPDATE products SET stock = ?,purchase_price = ?,updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND company_id = ? AND active = 1
      `).run(nextStock, nextPurchasePrice, orderLine.product_id, user.companyId);
      const orderLineUpdate = await database.prepare(`
        UPDATE purchase_order_items SET quantity_received = quantity_received + ?
        WHERE id = ? AND quantity_received + ? <= quantity_ordered
      `).run(receiptLine.quantity, orderLine.id, receiptLine.quantity);
      if (!productUpdate.changes || !orderLineUpdate.changes) {
        throw new RollbackResponse(NextResponse.json({ error: "Le stock ou la quantité restante a changé; rechargez la commande." }, { status: 409 }));
      }
      await database.prepare(`
        INSERT INTO purchase_receipt_items (id,receipt_id,purchase_order_item_id,quantity,unit_cost)
        VALUES (?,?,?,?,?)
      `).run(randomUUID(), receiptId, orderLine.id, receiptLine.quantity, orderLine.unit_cost);
      await database.prepare(`
        INSERT INTO stock_movements
          (id,company_id,product_id,user_id,quantity_delta,reason,purchase_order_id,purchase_receipt_id)
        VALUES (?,?,?, ?,?,'PURCHASE_RECEIPT',?,?)
      `).run(
        randomUUID(), user.companyId, orderLine.product_id, user.id, receiptLine.quantity, orderId, receiptId,
      );
    }

    const totals = await database.prepare(`
      SELECT SUM(quantity_ordered) AS ordered,SUM(quantity_received) AS received
      FROM purchase_order_items WHERE purchase_order_id = ?
    `).get(orderId) as { ordered: number; received: number };
    const status = totals.received === totals.ordered
      ? "RECU"
      : totals.received > 0
        ? "PARTIELLEMENT_RECU"
        : "EN_ATTENTE";
    await database.prepare(`
      UPDATE purchase_orders SET status = ?,updated_at = CURRENT_TIMESTAMP,
        received_at = CASE WHEN ? = 'RECU' THEN CURRENT_TIMESTAMP ELSE NULL END
      WHERE id = ? AND company_id = ?
    `).run(status, status, orderId, user.companyId);
    return NextResponse.json({
      order: (await getPurchaseOrders(user.companyId)).find((purchaseOrder) => purchaseOrder.id === orderId),
    });
    });
  } catch (error) {
    if (error instanceof RollbackResponse) return error.response;
    throw error;
  }
}

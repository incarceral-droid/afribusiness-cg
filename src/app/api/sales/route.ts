import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const sales = await database.prepare(`
    SELECT s.id,s.total,s.discount,s.payment_method,s.created_at,
      i.product_id,i.product_name,i.quantity,i.unit_price,i.unit_cost
    FROM sales s JOIN sale_items i ON i.sale_id = s.id
    WHERE s.company_id = ? ORDER BY s.created_at DESC
  `).all(user.companyId) as Array<{
    id: string; total: number; discount: number; payment_method: string; created_at: string;
    product_id: string; product_name: string; quantity: number; unit_price: number; unit_cost: number;
  }>;
  return NextResponse.json({ sales: sales.map((sale) => ({
    id: sale.id, total: sale.total, discount: sale.discount, paymentMethod: sale.payment_method,
    date: sale.created_at, productId: sale.product_id, productName: sale.product_name,
    quantity: sale.quantity, unitPrice: sale.unit_price, unitCost: sale.unit_cost,
  })) });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const productId = typeof body?.productId === "string" ? body.productId : "";
  const quantity = Number(body?.quantity);
  const discount = Number(body?.discount ?? 0);
  const paymentMethod = typeof body?.paymentMethod === "string" ? body.paymentMethod : "Espèces";
  const clientOperationId = typeof body?.id === "string" ? body.id : randomUUID();
  if (!productId || !Number.isSafeInteger(quantity) || quantity <= 0 ||
      !Number.isSafeInteger(discount) || discount < 0 || clientOperationId.length > 64) {
    return NextResponse.json({ error: "Vérifiez le produit, la quantité et la réduction." }, { status: 400 });
  }

  return database.transaction(async () => {
    const previous = await database.prepare(
      "SELECT id,total,discount,payment_method,created_at FROM sales WHERE company_id = ? AND client_operation_id = ?",
    ).get(user.companyId, clientOperationId) as { id: string; total: number; discount: number; payment_method: string; created_at: string } | undefined;
    if (previous) {
      return NextResponse.json({ sale: {
        id: previous.id, total: previous.total, discount: previous.discount,
        paymentMethod: previous.payment_method, date: previous.created_at,
      } });
    }

    const product = await database.prepare(`
      SELECT id,name,sale_price,purchase_price,stock FROM products
      WHERE id = ? AND company_id = ? AND active = 1
    `).get(productId, user.companyId) as { id: string; name: string; sale_price: number; purchase_price: number; stock: number } | undefined;
    if (!product) {
      return NextResponse.json({ error: "Produit introuvable dans cette entreprise." }, { status: 404 });
    }
    if (product.stock < quantity) {
      return NextResponse.json({ error: `Stock insuffisant. Disponible : ${product.stock}.` }, { status: 409 });
    }
    const subtotal = product.sale_price * quantity;
    if (!Number.isSafeInteger(subtotal) || discount > subtotal) {
      return NextResponse.json({ error: "La réduction dépasse le total de la vente." }, { status: 400 });
    }

    const saleId = clientOperationId;
    const total = subtotal - discount;
    await database.prepare(`
      INSERT INTO sales (id,company_id,user_id,total,discount,payment_method,client_operation_id)
      VALUES (?,?,?,?,?,?,?)
    `).run(saleId, user.companyId, user.id, total, discount, paymentMethod, clientOperationId);
    await database.prepare(`
      INSERT INTO sale_items (id,sale_id,product_id,product_name,quantity,unit_price,unit_cost,line_total)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(randomUUID(), saleId, product.id, product.name, quantity, product.sale_price, product.purchase_price, subtotal);
    const update = await database.prepare(
      "UPDATE products SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ? AND stock >= ?",
    ).run(quantity, product.id, user.companyId, quantity);
    if (!update.changes) throw new Error("Stock insuffisant pour valider cette vente.");
    await database.prepare(`
      INSERT INTO stock_movements (id,company_id,product_id,user_id,quantity_delta,reason,sale_id)
      VALUES (?,?,?,?,?,'SALE',?)
    `).run(randomUUID(), user.companyId, product.id, user.id, -quantity, saleId);
    return NextResponse.json({ sale: {
      id: saleId, total, discount, paymentMethod, date: new Date().toISOString(),
      productId: product.id, productName: product.name, quantity, unitPrice: product.sale_price, unitCost: product.purchase_price,
    } }, { status: 201 });
  });
}

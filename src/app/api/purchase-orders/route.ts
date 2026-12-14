import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";
import { getPurchaseOrders } from "@/lib/procurement";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  return NextResponse.json({ orders: await getPurchaseOrders(user.companyId) });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const supplierId = typeof body?.supplierId === "string" ? body.supplierId : "";
  const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
  const expectedDate = typeof body?.expectedDate === "string" && body.expectedDate ? body.expectedDate : null;
  const operationId = typeof body?.id === "string" ? body.id : randomUUID();
  const rawLines: unknown[] = Array.isArray(body?.lines) ? body.lines : [];
  if (!supplierId || notes.length > 1000 || !operationId || operationId.length > 64 ||
      (expectedDate !== null && (
        !/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) ||
        !Number.isFinite(Date.parse(`${expectedDate}T00:00:00.000Z`)) ||
        new Date(`${expectedDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== expectedDate
      )) ||
      rawLines.length < 1 || rawLines.length > 50) {
    return NextResponse.json({ error: "Vérifiez le fournisseur, la date et les articles de la commande." }, { status: 400 });
  }

  const lines = rawLines.map((value) => {
    const line = value && typeof value === "object" ? value as Record<string, unknown> : {};
    return {
      productId: typeof line.productId === "string" ? line.productId : "",
      quantity: Number(line.quantity),
      unitCost: Number(line.unitCost),
    };
  });
  if (lines.some((line) => !line.productId || !Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
      !Number.isSafeInteger(line.unitCost) || line.unitCost < 0) ||
      new Set(lines.map((line) => line.productId)).size !== lines.length ||
      lines.some((line) => !Number.isSafeInteger(line.quantity * line.unitCost)) ||
      !Number.isSafeInteger(lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0))) {
    return NextResponse.json({ error: "Chaque article doit avoir un produit, une quantité entière et un coût valide." }, { status: 400 });
  }

  const orderId = randomUUID();
  return database.transaction(async () => {
    const previous = await database.prepare(
      "SELECT id FROM purchase_orders WHERE company_id = ? AND client_operation_id = ?",
    ).get(user.companyId, operationId) as { id: string } | undefined;
    if (previous) {
      return NextResponse.json({
        order: (await getPurchaseOrders(user.companyId)).find((order) => order.id === previous.id),
      });
    }
    const supplier = await database.prepare(
      "SELECT id FROM suppliers WHERE id = ? AND company_id = ?",
    ).get(supplierId, user.companyId);
    if (!supplier) return NextResponse.json({ error: "Fournisseur introuvable dans cette entreprise." }, { status: 404 });
    const products = await database.prepare(`
      SELECT id,name FROM products WHERE company_id = ? AND active = 1 AND id IN (${lines.map(() => "?").join(",")})
    `).all(user.companyId, ...lines.map((line) => line.productId)) as Array<{ id: string; name: string }>;
    if (products.length !== lines.length) {
      return NextResponse.json({ error: "Un ou plusieurs produits sont introuvables dans cette entreprise." }, { status: 404 });
    }

    await database.prepare(`
      INSERT INTO purchase_orders
        (id,company_id,supplier_id,user_id,expected_date,notes,client_operation_id)
      VALUES (?,?,?,?,?,?,?)
    `).run(orderId, user.companyId, supplierId, user.id, expectedDate, notes, operationId);
    const productById = new Map(products.map((product) => [product.id, product]));
    for (const line of lines) {
      await database.prepare(`
        INSERT INTO purchase_order_items
          (id,purchase_order_id,product_id,product_name,quantity_ordered,unit_cost)
        VALUES (?,?,?,?,?,?)
      `).run(randomUUID(), orderId, line.productId, productById.get(line.productId)!.name, line.quantity, line.unitCost);
    }
    return NextResponse.json({
      order: (await getPurchaseOrders(user.companyId)).find((order) => order.id === orderId),
    }, { status: 201 });
  });
}

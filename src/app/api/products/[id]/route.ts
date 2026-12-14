import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function PATCH(request: NextRequest, context: RouteContext<"/api/products/[id]">) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const current = await database.prepare(
    "SELECT stock FROM products WHERE id = ? AND company_id = ? AND active = 1",
  ).get(id, user.companyId) as { stock: number } | undefined;
  if (!current) return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });

  const fields: string[] = [];
  const values: (string | number | null)[] = [];
  for (const [key, column] of [["name", "name"], ["sku", "sku"]] as const) {
    if (body?.[key] !== undefined) {
      if (key === "name" && (typeof body[key] !== "string" || !body[key].trim())) {
        return NextResponse.json({ error: "Le nom du produit est requis." }, { status: 400 });
      }
      fields.push(`${column} = ?`);
      values.push(body[key] === null ? null : String(body[key]).trim());
    }
  }
  for (const [key, column] of [["buy", "purchase_price"], ["sell", "sale_price"], ["lowStockThreshold", "low_stock_threshold"]] as const) {
    if (body?.[key] !== undefined) {
      const value = Number(body[key]);
      if (!Number.isSafeInteger(value) || value < 0) return NextResponse.json({ error: "Prix et seuils doivent être des entiers positifs." }, { status: 400 });
      fields.push(`${column} = ?`);
      values.push(value);
    }
  }
  let stockDifference = 0;
  if (body?.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isSafeInteger(stock) || stock < 0) return NextResponse.json({ error: "Le stock doit être un entier positif." }, { status: 400 });
    stockDifference = stock - current.stock;
    fields.push("stock = ?");
    values.push(stock);
  }
  fields.push("updated_at = CURRENT_TIMESTAMP");
  await database.transaction(async () => {
    await database.prepare(`UPDATE products SET ${fields.join(", ")} WHERE id = ? AND company_id = ?`)
      .run(...values, id, user.companyId);
    if (stockDifference) {
      await database.prepare(`
        INSERT INTO stock_movements (id,company_id,product_id,user_id,quantity_delta,reason)
        VALUES (?,?,?,?,?,'INVENTORY_ADJUSTMENT')
      `).run(randomUUID(), user.companyId, id, user.id, stockDifference);
    }
  });
  const product = await database.prepare(`
    SELECT id,name,sku,purchase_price,sale_price,stock,low_stock_threshold,created_at
    FROM products WHERE id = ?
  `).get(id) as Record<string, unknown>;
  return NextResponse.json({ product: {
    id: product.id, name: product.name, sku: product.sku, buy: product.purchase_price,
    sell: product.sale_price, stock: product.stock, lowStockThreshold: product.low_stock_threshold,
    createdAt: product.created_at,
  } });
}

export async function DELETE(request: NextRequest, context: RouteContext<"/api/products/[id]">) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id } = await context.params;
  const result = await database.prepare(
    "UPDATE products SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND company_id = ? AND active = 1",
  ).run(id, user.companyId);
  if (!result.changes) return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

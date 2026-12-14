import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

type ProductRow = {
  id: string;
  name: string;
  sku: string | null;
  purchase_price: number;
  sale_price: number;
  stock: number;
  low_stock_threshold: number;
  created_at: string;
};

function serialize(product: ProductRow) {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    buy: product.purchase_price,
    sell: product.sale_price,
    stock: product.stock,
    lowStockThreshold: product.low_stock_threshold,
    createdAt: product.created_at,
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const products = await database.prepare(`
    SELECT id,name,sku,purchase_price,sale_price,stock,low_stock_threshold,created_at
    FROM products WHERE company_id = ? AND active = 1 ORDER BY created_at DESC
  `).all(user.companyId) as ProductRow[];
  return NextResponse.json({ products: products.map(serialize) });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const buy = Number(body?.buy);
  const sell = Number(body?.sell);
  const stock = Number(body?.stock);
  const lowStockThreshold = Number(body?.lowStockThreshold ?? 5);
  if (!name || !Number.isSafeInteger(buy) || buy < 0 || !Number.isSafeInteger(sell) || sell < 0 ||
      !Number.isSafeInteger(stock) || stock < 0 || !Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0) {
    return NextResponse.json({ error: "Vérifiez le nom, les prix et les quantités du produit." }, { status: 400 });
  }

  const id = typeof body.id === "string" && body.id.length <= 64 ? body.id : randomUUID();
  const sku = typeof body.sku === "string" && body.sku.trim() ? body.sku.trim() : null;
  const productLimit = user.plan === "FREE" ? 30 : user.plan === "STARTER" ? 200 : null;
  try {
    return await database.transaction(async () => {
      await database.prepare(`SELECT id FROM companies WHERE id = ? ${database.isPostgres ? "FOR UPDATE" : ""}`)
        .get(user.companyId);
      const existing = await database.prepare(`
        SELECT id,name,sku,purchase_price,sale_price,stock,low_stock_threshold,created_at
        FROM products WHERE id = ? AND company_id = ?
      `).get(id, user.companyId) as ProductRow | undefined;
      if (existing) return NextResponse.json({ product: serialize(existing) });

      if (productLimit !== null) {
        const productCount = await database.prepare(
          "SELECT COUNT(*) AS count FROM products WHERE company_id = ? AND active = 1",
        ).get(user.companyId) as { count: number };
        if (productCount.count >= productLimit) {
          return NextResponse.json({
            error: `Votre formule ${user.plan} est limitée à ${productLimit} produits. Consultez les offres pour évoluer.`,
            upgradeUrl: "/tarifs",
          }, { status: 403 });
        }
      }

      await database.prepare(`
        INSERT INTO products (id,company_id,name,sku,purchase_price,sale_price,stock,low_stock_threshold)
        VALUES (?,?,?,?,?,?,?,?)
      `).run(id, user.companyId, name, sku, buy, sell, stock, lowStockThreshold);
      if (stock > 0) {
        await database.prepare(`
          INSERT INTO stock_movements (id,company_id,product_id,user_id,quantity_delta,reason)
          VALUES (?,?,?,?,?,'INITIAL_STOCK')
        `).run(randomUUID(), user.companyId, id, user.id, stock);
      }
      const product = await database.prepare(`
        SELECT id,name,sku,purchase_price,sale_price,stock,low_stock_threshold,created_at
        FROM products WHERE id = ? AND company_id = ?
      `).get(id, user.companyId) as ProductRow;
      return NextResponse.json({ product: serialize(product) }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes("UNIQUE constraint failed") ||
      ("code" in error && error.code === "23505")
    )) {
      return NextResponse.json({ error: "Ce code produit existe déjà." }, { status: 409 });
    }
    throw error;
  }
}

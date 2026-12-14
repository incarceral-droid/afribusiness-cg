import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const suppliers = await database.prepare(`
    SELECT id,name,phone,email,address,created_at AS createdAt
    FROM suppliers WHERE company_id = ? ORDER BY LOWER(name)
  `).all(user.companyId);
  return NextResponse.json({ suppliers });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const address = typeof body?.address === "string" ? body.address.trim() : "";
  if (typeof body?.id === "string" && body.id.length > 64) {
    return NextResponse.json({ error: "L’identifiant du fournisseur est invalide." }, { status: 400 });
  }
  const id = typeof body?.id === "string" && body.id.length <= 64 ? body.id : randomUUID();
  if (!name || name.length > 120 || phone.length > 40 || email.length > 254 || address.length > 250 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return NextResponse.json({ error: "Vérifiez le nom, le téléphone, l’e-mail et l’adresse du fournisseur." }, { status: 400 });
  }

  const existing = await database.prepare(
    "SELECT id,name,phone,email,address,created_at AS createdAt FROM suppliers WHERE id = ? AND company_id = ?",
  ).get(id, user.companyId);
  if (existing) return NextResponse.json({ supplier: existing });

  try {
    return await database.transaction(async () => {
      const duplicate = await database.prepare(
        "SELECT id FROM suppliers WHERE company_id = ? AND LOWER(name) = LOWER(?)",
      ).get(user.companyId, name);
      if (duplicate) return NextResponse.json({ error: "Ce fournisseur est déjà enregistré." }, { status: 409 });
      await database.prepare(`
        INSERT INTO suppliers (id,company_id,name,phone,email,address)
        VALUES (?,?,?,?,?,?)
      `).run(id, user.companyId, name, phone || null, email || null, address || null);

      return NextResponse.json({
        supplier: { id, name, phone: phone || null, email: email || null, address: address || null },
      }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes("UNIQUE constraint failed") ||
      ("code" in error && error.code === "23505")
    )) {
      return NextResponse.json({ error: "Ce fournisseur est déjà enregistré." }, { status: 409 });
    }
    throw error;
  }
}

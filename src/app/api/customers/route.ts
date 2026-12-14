import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const customers = await database.prepare(
    "SELECT id,name,phone,email,address,created_at FROM customers WHERE company_id = ? ORDER BY name",
  ).all(user.companyId);
  return NextResponse.json({ customers });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Le nom du client est requis." }, { status: 400 });
  const customer = {
    id: typeof body.id === "string" ? body.id : randomUUID(),
    name,
    phone: typeof body.phone === "string" ? body.phone.trim() : null,
    email: typeof body.email === "string" ? body.email.trim().toLowerCase() : null,
    address: typeof body.address === "string" ? body.address.trim() : null,
  };
  await database.prepare(`
    INSERT OR IGNORE INTO customers (id,company_id,name,phone,email,address)
    VALUES (?,?,?,?,?,?)
  `).run(customer.id, user.companyId, customer.name, customer.phone, customer.email, customer.address);
  return NextResponse.json({ customer }, { status: 201 });
}

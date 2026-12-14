import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const expenses = await database.prepare(`
    SELECT id,category,amount,description,expense_date AS date,created_at
    FROM expenses WHERE company_id = ? ORDER BY expense_date DESC
  `).all(user.companyId);
  return NextResponse.json({ expenses });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const category = typeof body?.category === "string" ? body.category.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const amount = Number(body?.amount);
  const date = typeof body?.date === "string" ? body.date : new Date().toISOString();
  if (!category || !description || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isFinite(Date.parse(date))) {
    return NextResponse.json({ error: "Vérifiez la catégorie, la description, le montant et la date." }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : randomUUID();
  await database.prepare(`
    INSERT OR IGNORE INTO expenses (id,company_id,user_id,category,amount,description,expense_date)
    VALUES (?,?,?,?,?,?,?)
  `).run(id, user.companyId, user.id, category, amount, description, date);
  return NextResponse.json({ expense: { id, category, amount, description, date } }, { status: 201 });
}

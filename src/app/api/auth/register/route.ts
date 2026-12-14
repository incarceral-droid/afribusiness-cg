import { NextRequest, NextResponse } from "next/server";
import { createSession, registerUser } from "@/lib/auth-store";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const password = String(body.password || "");
    const companyName = String(body.companyName || "").trim() || "Mon entreprise";
    if (!name || !email || !password) return NextResponse.json({ error: "Tous les champs sont requis." }, { status: 400 });
    const user = await registerUser(name, email, password, companyName);
    const sessionId = await createSession(user.id);
    const response = NextResponse.json({ user: {
      id: user.id,
      name: user.name,
      email: user.email,
      companyId: user.companyId,
      companyName: user.companyName,
      plan: user.plan,
    } });
    response.cookies.set("afribusiness_session", sessionId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 604800, path: "/" });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de créer le compte." }, { status: 400 });
  }
}

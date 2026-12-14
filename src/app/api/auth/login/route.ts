import { NextRequest, NextResponse } from "next/server";
import { authenticateUser, createSession } from "@/lib/auth-store";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const user = await authenticateUser(String(body.email || ""), String(body.password || ""));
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
    return NextResponse.json({ error: error instanceof Error ? error.message : "Connexion impossible." }, { status: 401 });
  }
}

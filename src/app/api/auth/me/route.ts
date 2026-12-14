import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user: {
    id: user.id,
    name: user.name,
    email: user.email,
    companyId: user.companyId,
    companyName: user.companyName,
    plan: user.plan,
  } });
}

import { NextRequest, NextResponse } from "next/server";
import { destroySession } from "@/lib/auth-store";

export async function POST(request: Request) {
  const cookie = (request as NextRequest).cookies?.get("afribusiness_session")?.value;
  await destroySession(cookie);
  const response = NextResponse.json({ ok: true });
  response.cookies.set("afribusiness_session", "", { httpOnly: true, maxAge: 0, path: "/" });
  return response;
}

import { NextResponse } from "next/server";
import { completePasswordReset } from "@/lib/password-reset";

export async function POST(request: Request) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Lien invalide ou expiré." }, { status: 400 });
  }

  const token = typeof body?.token === "string" ? body.token : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!token || password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Le lien ou le mot de passe est invalide. Le mot de passe doit contenir entre 8 et 128 caractères." },
      { status: 400 },
    );
  }

  if (!await completePasswordReset(token, password)) {
    return NextResponse.json({ error: "Lien invalide ou expiré. Demandez un nouveau lien." }, { status: 400 });
  }

  const response = NextResponse.json({ message: "Votre mot de passe a été modifié. Vous pouvez vous connecter." });
  response.cookies.set("afribusiness_session", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
  return response;
}

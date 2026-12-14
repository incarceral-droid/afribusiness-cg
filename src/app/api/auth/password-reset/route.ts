import { NextResponse } from "next/server";
import {
  createPasswordResetRequest,
  getPasswordResetMailConfig,
  invalidatePasswordResetToken,
  sendPasswordResetEmail,
} from "@/lib/password-reset";

const genericResponse = {
  message: "Si un compte est associé à cette adresse, un e-mail de réinitialisation lui sera envoyé.",
};

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(genericResponse, { status: 202 });
  }

  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(genericResponse, { status: 202 });
  }

  let mailConfig: ReturnType<typeof getPasswordResetMailConfig>;
  try {
    mailConfig = getPasswordResetMailConfig();
  } catch (error) {
    console.error("Password reset email service is not configured.", error);
    return NextResponse.json(
      { error: "La récupération par e-mail n’est pas encore configurée sur ce serveur." },
      { status: 503 },
    );
  }

  const resetRequest = await createPasswordResetRequest(email);
  if (resetRequest) {
    try {
      await sendPasswordResetEmail(resetRequest.email, resetRequest.token, mailConfig);
    } catch (error) {
      console.error("Password reset email delivery failed.", error);
      try {
        await invalidatePasswordResetToken(resetRequest.tokenHash);
      } catch (cleanupError) {
        console.error("Could not invalidate an undelivered password reset token.", cleanupError);
      }
    }
  }

  return NextResponse.json(genericResponse, { status: 202 });
}

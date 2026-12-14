import { createHash, randomBytes, randomUUID, scryptSync } from "node:crypto";
import nodemailer from "nodemailer";
import { database } from "@/lib/db";

const TOKEN_TTL_MS = 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 3;

type ResetRequest = {
  email: string;
  token: string;
  tokenHash: string;
};

type ResetRateLimit = {
  window_started_at: number;
  request_count: number;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPasswordResetRequest(email: string): Promise<ResetRequest | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const now = Date.now();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);

  return database.transaction(async () => {
    await database.prepare(
      "DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL",
    ).run(now);

    const user = await database.prepare(
      "SELECT id, email FROM users WHERE LOWER(email) = LOWER(?)",
    ).get(normalizedEmail) as { id: string; email: string } | undefined;
    if (!user) return null;

    const rateLimit = await database.prepare(
      "SELECT window_started_at, request_count FROM password_reset_limits WHERE user_id = ?",
    ).get(user.id) as ResetRateLimit | undefined;
    if (rateLimit && now - rateLimit.window_started_at < RATE_LIMIT_WINDOW_MS) {
      if (rateLimit.request_count >= MAX_REQUESTS_PER_WINDOW) return null;
      await database.prepare(
        "UPDATE password_reset_limits SET request_count = request_count + 1 WHERE user_id = ?",
      ).run(user.id);
    } else {
      await database.prepare(`
        INSERT INTO password_reset_limits (user_id, window_started_at, request_count)
        VALUES (?, ?, 1)
        ON CONFLICT(user_id) DO UPDATE SET
          window_started_at = excluded.window_started_at,
          request_count = 1
      `).run(user.id, now);
    }

    await database.prepare(`
      INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(randomUUID(), user.id, tokenHash, now + TOKEN_TTL_MS, now);
    return { email: user.email, token, tokenHash };
  });
}

export async function invalidatePasswordResetToken(tokenHash: string) {
  await database.prepare("DELETE FROM password_reset_tokens WHERE token_hash = ?").run(tokenHash);
}

export async function completePasswordReset(token: string, password: string) {
  if (password.length < 8 || password.length > 128) {
    throw new Error("Le mot de passe doit contenir entre 8 et 128 caractères.");
  }
  if (token.length !== 43 || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;

  const tokenHash = hashToken(token);
  const now = Date.now();
  const candidate = await database.prepare(`
    SELECT user_id FROM password_reset_tokens
    WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
  `).get(tokenHash, now) as { user_id: string } | undefined;
  if (!candidate) return false;

  const salt = randomBytes(16).toString("hex");
  const passwordHash = scryptSync(password, salt, 64).toString("hex");

  return database.transaction(async () => {
    const result = await database.prepare(`
      UPDATE password_reset_tokens SET used_at = ?
      WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
    `).run(now, tokenHash, now);
    if (result.changes !== 1) return false;

    await database.prepare(
      "UPDATE users SET password_hash = ?, salt = ? WHERE id = ?",
    ).run(passwordHash, salt, candidate.user_id);
    await database.prepare(`
      UPDATE password_reset_tokens SET used_at = ?
      WHERE user_id = ? AND used_at IS NULL
    `).run(now, candidate.user_id);
    await database.prepare("DELETE FROM sessions WHERE user_id = ?").run(candidate.user_id);
    return true;
  });
}

export function getPasswordResetMailConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const from = process.env.SMTP_FROM?.trim();
  const appUrlValue = process.env.APP_URL?.trim();
  const username = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const secureValue = process.env.SMTP_SECURE?.toLowerCase();

  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_HOST, SMTP_PORT et SMTP_FROM doivent être configurés.");
  }
  if (!appUrlValue) throw new Error("APP_URL doit être configuré.");
  if ((username && !password) || (!username && password)) {
    throw new Error("SMTP_USER et SMTP_PASSWORD doivent être fournis ensemble.");
  }
  if (secureValue && secureValue !== "true" && secureValue !== "false") {
    throw new Error("SMTP_SECURE doit valoir true ou false.");
  }

  const appUrl = new URL(appUrlValue);
  if (appUrl.protocol !== "https:" && appUrl.protocol !== "http:") {
    throw new Error("APP_URL doit utiliser HTTP ou HTTPS.");
  }
  if (appUrl.username || appUrl.password || appUrl.search || appUrl.hash) {
    throw new Error("APP_URL ne doit pas contenir d’identifiants, de paramètres ou de fragment.");
  }
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(appUrl.hostname.toLowerCase());
  if (process.env.NODE_ENV === "production" && appUrl.protocol !== "https:" && !localHost) {
    throw new Error("APP_URL doit utiliser HTTPS en production.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: secureValue ? secureValue === "true" : port === 465,
    auth: username ? { user: username, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  return { transporter, from, appUrl };
}

export async function sendPasswordResetEmail(
  email: string,
  token: string,
  config: ReturnType<typeof getPasswordResetMailConfig>,
) {
  const resetUrl = new URL("/reset-password", config.appUrl);
  resetUrl.hash = `token=${token}`;
  const link = resetUrl.toString();

  await config.transporter.sendMail({
    from: config.from,
    to: email,
    subject: "Réinitialisation de votre mot de passe AFRIBUSINESS AI",
    text: `Une demande de réinitialisation du mot de passe de votre compte AFRIBUSINESS AI a été reçue.\n\nOuvrez ce lien dans l’heure pour choisir un nouveau mot de passe :\n${link}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.`,
    html: `<p>Une demande de réinitialisation du mot de passe de votre compte AFRIBUSINESS AI a été reçue.</p><p><a href="${link}">Choisir un nouveau mot de passe</a></p><p>Ce lien expire dans une heure. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p>`,
  });
}

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { database } from "@/lib/db";

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  companyId: string;
  companyName: string;
  plan: "FREE" | "STARTER" | "PRO" | "BUSINESS";
  role: "PROPRIETAIRE";
};

async function publicUser(id: string) {
  return await database.prepare(`
    SELECT users.id, users.name, users.email, users.role, companies.id AS companyId,
      companies.name AS companyName, companies.plan
    FROM users JOIN companies ON companies.owner_id = users.id
    WHERE users.id = ?
  `).get(id) as UserRecord | undefined;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return { salt, passwordHash: scryptSync(password, salt, 64).toString("hex") };
}

function verifyPassword(password: string, salt: string, passwordHash: string) {
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(passwordHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function registerUser(name: string, email: string, password: string, companyName = "Mon entreprise") {
  const normalizedEmail = email.trim().toLowerCase();
  if (password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
  if (await database.prepare("SELECT 1 FROM users WHERE LOWER(email) = LOWER(?)").get(normalizedEmail)) {
    throw new Error("Cette adresse e-mail est déjà utilisée.");
  }

  const id = randomBytes(12).toString("hex");
  const companyId = randomBytes(12).toString("hex");
  const { salt, passwordHash } = hashPassword(password);
  try {
    await database.transaction(async () => {
      await database.prepare(
        "INSERT INTO users (id,name,email,password_hash,salt) VALUES (?,?,?,?,?)",
      ).run(id, name.trim(), normalizedEmail, passwordHash, salt);
      await database.prepare(
        "INSERT INTO companies (id,owner_id,name) VALUES (?,?,?)",
      ).run(companyId, id, companyName.trim() || "Mon entreprise");
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new Error("Cette adresse e-mail est déjà utilisée.");
    }
    throw error;
  }
  return (await publicUser(id))!;
}

export async function authenticateUser(email: string, password: string) {
  const user = await database.prepare(
    "SELECT id, salt, password_hash FROM users WHERE LOWER(email) = LOWER(?)",
  ).get(email.trim().toLowerCase()) as { id: string; salt: string; password_hash: string } | undefined;
  if (!user || !verifyPassword(password, user.salt, user.password_hash)) {
    throw new Error("E-mail ou mot de passe incorrect.");
  }
  return (await publicUser(user.id))!;
}

export async function createSession(userId: string) {
  const sessionId = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await database.prepare("INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,?)").run(
    sessionId,
    userId,
    expiresAt,
  );
  return sessionId;
}

export async function getSessionUser(sessionId?: string) {
  if (!sessionId) return null;
  const session = await database.prepare(
    "SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?",
  ).get(sessionId, Date.now()) as { user_id: string } | undefined;
  return session ? (await publicUser(session.user_id)) || null : null;
}

export async function destroySession(sessionId?: string) {
  if (sessionId) await database.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  await database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
}

function isUniqueConstraintError(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.message.includes("UNIQUE constraint failed") ||
    ("code" in error && error.code === "23505");
}

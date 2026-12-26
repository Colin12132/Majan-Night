import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "./db";

const scrypt = promisify(scryptCallback);
const SESSION_DAYS = 30;

export type AuthUser = {
  id: string;
  username: string;
  displayName: string;
  accent: string;
};

type UserRow = {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  accent: string;
};

function mapUser(row: Pick<UserRow, "id" | "username" | "display_name" | "accent">): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    accent: row.accent,
  };
}

export function normalizeUsername(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(username);
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= 8 && password.length <= 72;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const key = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== key.length) return false;
  return timingSafeEqual(expected, key);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createUser(username: string, displayName: string, password: string): Promise<AuthUser> {
  const existing = await sql<{ id: string }>("select id from users where lower(username) = $1", [username]);
  if (existing[0]) throw new Error("That username is already taken.");
  const accents = ["#1B4D3E", "#8A5A2B", "#3D6B58", "#A67C3D", "#2F5D50", "#6B4F3A"];
  const id = randomBytes(16).toString("hex");
  const accent = accents[Math.floor(Math.random() * accents.length)];
  await sql(
    "insert into users (id, username, display_name, password_hash, accent) values ($1, $2, $3, $4, $5)",
    [id, username, displayName, await hashPassword(password), accent],
  );
  return { id, username, displayName, accent };
}

export async function findUserByUsername(username: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    "select id, username, display_name, password_hash, accent from users where lower(username) = $1",
    [username],
  );
  return rows[0] ?? null;
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const id = randomBytes(16).toString("hex");
  await sql(
    "insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, now() + ($4 || ' days')::interval)",
    [id, userId, hashToken(token), String(SESSION_DAYS)],
  );
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export function readBearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  return header.slice(7).trim();
}

export async function getUserFromRequest(request: Request): Promise<AuthUser | null> {
  const token = readBearer(request);
  if (!token) return null;
  const rows = await sql<UserRow>(
    `select u.id, u.username, u.display_name, u.password_hash, u.accent
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function requireUser(request: Request): Promise<AuthUser | Response> {
  const user = await getUserFromRequest(request);
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  return user;
}

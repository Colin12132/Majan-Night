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
  email: string | null;
  emailNotificationsEnabled: boolean;
  emailWaitlistAlerts: boolean;
  emailInviteUpdates: boolean;
  emailFriendRequests: boolean;
};

type UserRow = {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  accent: string;
  email: string | null;
  email_notifications_enabled: boolean;
  email_waitlist_alerts: boolean;
  email_invite_updates: boolean;
  email_friend_requests: boolean;
};

export function mapUser(
  row: Pick<
    UserRow,
    | "id"
    | "username"
    | "display_name"
    | "accent"
    | "email"
    | "email_notifications_enabled"
    | "email_waitlist_alerts"
    | "email_invite_updates"
    | "email_friend_requests"
  >,
): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    accent: row.accent,
    email: row.email,
    emailNotificationsEnabled: row.email_notifications_enabled !== false,
    emailWaitlistAlerts: row.email_waitlist_alerts !== false,
    emailInviteUpdates: row.email_invite_updates !== false,
    emailFriendRequests: row.email_friend_requests !== false,
  };
}

const USER_COLUMNS =
  "id, username, display_name, password_hash, accent, email, email_notifications_enabled, email_waitlist_alerts, email_invite_updates, email_friend_requests";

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

export function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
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

export async function createUser(
  username: string,
  displayName: string,
  password: string,
  email: string,
): Promise<AuthUser> {
  const existing = await sql<{ id: string }>("select id from users where lower(username) = $1", [username]);
  if (existing[0]) throw new Error("That username is already taken.");
  const takenEmail = await sql<{ id: string }>("select id from users where lower(email) = $1", [email]);
  if (takenEmail[0]) throw new Error("That email is already used.");
  const accents = ["#1B4D3E", "#8A5A2B", "#3D6B58", "#A67C3D", "#2F5D50", "#6B4F3A"];
  const id = randomBytes(16).toString("hex");
  const accent = accents[Math.floor(Math.random() * accents.length)];
  await sql(
    "insert into users (id, username, display_name, password_hash, accent, email) values ($1, $2, $3, $4, $5, $6)",
    [id, username, displayName, await hashPassword(password), accent, email],
  );
  return {
    id,
    username,
    displayName,
    accent,
    email,
    emailNotificationsEnabled: true,
    emailWaitlistAlerts: true,
    emailInviteUpdates: true,
    emailFriendRequests: true,
  };
}

export async function findUserByUsername(username: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(`select ${USER_COLUMNS} from users where lower(username) = $1`, [username]);
  return rows[0] ?? null;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(`select ${USER_COLUMNS} from users where lower(email) = $1`, [email]);
  return rows[0] ?? null;
}

export async function findUserById(userId: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(`select ${USER_COLUMNS} from users where id = $1`, [userId]);
  return rows[0] ?? null;
}

export async function updateUserEmail(userId: string, email: string): Promise<AuthUser> {
  const taken = await sql<{ id: string }>("select id from users where lower(email) = $1 and id <> $2", [email, userId]);
  if (taken[0]) throw new Error("That email is already used.");
  await sql("update users set email = $2 where id = $1", [userId, email]);
  const user = await findUserById(userId);
  if (!user) throw new Error("Could not save that email.");
  return mapUser(user);
}

export async function changeUserPassword(userId: string, currentPassword: string, nextPassword: string): Promise<void> {
  const user = await findUserById(userId);
  if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
    throw new Error("Current password is incorrect.");
  }
  await sql("update users set password_hash = $2 where id = $1", [userId, await hashPassword(nextPassword)]);
}

export async function updateEmailPreferences(
  userId: string,
  prefs: {
    emailNotificationsEnabled?: boolean;
    emailWaitlistAlerts?: boolean;
    emailInviteUpdates?: boolean;
    emailFriendRequests?: boolean;
  },
): Promise<AuthUser> {
  if (typeof prefs.emailNotificationsEnabled === "boolean") {
    await sql("update users set email_notifications_enabled = $2 where id = $1", [userId, prefs.emailNotificationsEnabled]);
  }
  if (typeof prefs.emailWaitlistAlerts === "boolean") {
    await sql("update users set email_waitlist_alerts = $2 where id = $1", [userId, prefs.emailWaitlistAlerts]);
  }
  if (typeof prefs.emailInviteUpdates === "boolean") {
    await sql("update users set email_invite_updates = $2 where id = $1", [userId, prefs.emailInviteUpdates]);
  }
  if (typeof prefs.emailFriendRequests === "boolean") {
    await sql("update users set email_friend_requests = $2 where id = $1", [userId, prefs.emailFriendRequests]);
  }
  const user = await findUserById(userId);
  if (!user) throw new Error("Could not save email settings.");
  return mapUser(user);
}

export async function createPasswordReset(userId: string): Promise<string> {
  const token = randomBytes(24).toString("hex");
  await sql("update password_resets set used_at = now() where user_id = $1 and used_at is null", [userId]);
  await sql(
    "insert into password_resets (id, user_id, token_hash, expires_at) values ($1, $2, $3, now() + interval '45 minutes')",
    [randomBytes(16).toString("hex"), userId, hashToken(token)],
  );
  return token;
}

export async function resetPasswordWithToken(token: string, nextPassword: string): Promise<void> {
  const rows = await sql<{ id: string; user_id: string }>(
    `select id, user_id from password_resets
     where token_hash = $1 and used_at is null and expires_at > now()`,
    [hashToken(token)],
  );
  const reset = rows[0];
  if (!reset) throw new Error("That reset code is invalid or expired.");
  await sql("update users set password_hash = $2 where id = $1", [reset.user_id, await hashPassword(nextPassword)]);
  await sql("update password_resets set used_at = now() where id = $1", [reset.id]);
  await sql("delete from sessions where user_id = $1", [reset.user_id]);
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
    `select u.id, u.username, u.display_name, u.password_hash, u.accent,
            u.email, u.email_notifications_enabled, u.email_waitlist_alerts, u.email_invite_updates, u.email_friend_requests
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

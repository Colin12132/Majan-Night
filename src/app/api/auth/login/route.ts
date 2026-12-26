import { createSession, findUserByUsername, isValidPassword, normalizeUsername, verifyPassword } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const username = normalizeUsername(body?.username);
    const password = body?.password;
    if (!username || !isValidPassword(password)) return fail("Please enter your username and password.");
    const user = await findUserByUsername(username);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return fail("Username or password is incorrect.", 401);
    }
    const token = await createSession(user.id);
    return json({
      token,
      user: { id: user.id, username: user.username, displayName: user.display_name, accent: user.accent },
    });
  } catch (error) {
    console.error("login", error);
    return fail("Could not sign in.", 500);
  }
}

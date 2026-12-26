import { createSession, createUser, isValidPassword, isValidUsername, normalizeUsername } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { cleanText } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const username = normalizeUsername(body?.username);
    const displayName = cleanText(body?.displayName, 80);
    const password = body?.password;
    if (!isValidUsername(username)) return fail("Username must be 3-24 letters, numbers, or underscores.");
    if (!displayName) return fail("Please add the name friends will see.");
    if (!isValidPassword(password)) return fail("Password must be at least 8 characters.");
    const user = await createUser(username, displayName, password);
    const token = await createSession(user.id);
    return json({ token, user }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create that account.";
    return fail(message, message.includes("taken") ? 409 : 500);
  }
}

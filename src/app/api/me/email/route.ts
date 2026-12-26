import { isValidEmail, normalizeEmail, requireUser, updateUserEmail } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const email = normalizeEmail(body?.email);
    if (!isValidEmail(email)) return fail("Please add a valid email address.");
    const updated = await updateUserEmail(user.id, email);
    return json({ user: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that email.";
    return fail(message, message.includes("already used") ? 409 : 500);
  }
}

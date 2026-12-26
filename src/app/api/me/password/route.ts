import { changeUserPassword, isValidPassword, requireUser } from "@/lib/auth";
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
    const currentPassword = body?.currentPassword;
    const nextPassword = body?.password;
    if (typeof currentPassword !== "string" || !currentPassword) return fail("Enter your current password.");
    if (!isValidPassword(nextPassword)) return fail("New password must be at least 8 characters.");
    await changeUserPassword(user.id, currentPassword, nextPassword);
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not change that password.";
    return fail(message, message.includes("incorrect") ? 401 : 500);
  }
}

import { isValidPassword, resetPasswordWithToken } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const password = body?.password;
    if (!token) return fail("Enter the reset code from your email.");
    if (!isValidPassword(password)) return fail("Password must be at least 8 characters.");
    await resetPasswordWithToken(token, password);
    return json({ ok: true, message: "Password updated. Sign in with your new password." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reset that password.";
    return fail(message, message.includes("invalid") ? 400 : 500);
  }
}

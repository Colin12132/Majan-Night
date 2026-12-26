import {
  createPasswordReset,
  findUserByEmail,
  findUserByUsername,
  isValidEmail,
  normalizeEmail,
  normalizeUsername,
} from "@/lib/auth";
import { emailConfigured, sendEmail } from "@/lib/email";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GENERIC =
  "If that account has an email, we sent a reset code. It expires in 45 minutes.";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const raw = typeof body?.account === "string" ? body.account.trim() : "";
    if (!raw) return fail("Enter your email or username.");
    const configured = emailConfigured();
    const user = isValidEmail(normalizeEmail(raw))
      ? await findUserByEmail(normalizeEmail(raw))
      : await findUserByUsername(normalizeUsername(raw));
    if (user?.email) {
      const token = await createPasswordReset(user.id);
      const origin = new URL(request.url).origin;
      await sendEmail(
        user.email,
        "Reset your Majan Night password",
        `Use this reset code within 45 minutes: ${token}\n\nOr open: ${origin}/?reset=${token}\n\nIf you did not ask for this, you can ignore this email.`,
      );
    }
    return json({
      ok: true,
      message: configured
        ? GENERIC
        : "Email sending is not set up on this app yet, so no reset email was delivered. You can still change your password from Account after you sign in.",
      emailConfigured: configured,
    });
  } catch (error) {
    console.error("forgot password", error);
    return fail("Could not start a password reset.", 500);
  }
}

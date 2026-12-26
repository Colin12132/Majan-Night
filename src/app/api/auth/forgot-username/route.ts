import { findUserByEmail, isValidEmail, normalizeEmail } from "@/lib/auth";
import { emailConfigured, sendEmail } from "@/lib/email";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GENERIC =
  "If that email is on a Majan Night account, we sent the username to it. Check your inbox.";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const email = normalizeEmail(body?.email);
    if (!isValidEmail(email)) return fail("Please enter a valid email address.");
    const configured = emailConfigured();
    const user = await findUserByEmail(email);
    if (user?.email) {
      await sendEmail(
        user.email,
        "Your Majan Night username",
        `Your Majan Night username is ${user.username}.`,
      );
    }
    return json({
      ok: true,
      message: configured
        ? GENERIC
        : "Email sending is not set up on this app yet, so no message was delivered. Your account still works.",
      emailConfigured: configured,
    });
  } catch (error) {
    console.error("forgot username", error);
    return fail("Could not look up that username.", 500);
  }
}

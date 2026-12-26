import { requireUser, updateEmailPreferences } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { fail, json, options, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  return json({ user, emailConfigured: emailConfigured() });
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const updated = await updateEmailPreferences(user.id, {
      emailNotificationsEnabled:
        typeof body?.emailNotificationsEnabled === "boolean" ? body.emailNotificationsEnabled : undefined,
      emailWaitlistAlerts: typeof body?.emailWaitlistAlerts === "boolean" ? body.emailWaitlistAlerts : undefined,
      emailInviteUpdates: typeof body?.emailInviteUpdates === "boolean" ? body.emailInviteUpdates : undefined,
      emailFriendRequests: typeof body?.emailFriendRequests === "boolean" ? body.emailFriendRequests : undefined,
    });
    return json({ user: updated, emailConfigured: emailConfigured() });
  } catch (error) {
    console.error("email preferences", error);
    return fail("Could not save email settings.", 500);
  }
}

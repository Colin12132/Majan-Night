import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { getPushPreferences, updatePushPreferences } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  return json(await getPushPreferences(user.id));
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const prefs = await updatePushPreferences(user.id, {
      pushNotificationsEnabled:
        typeof body?.pushNotificationsEnabled === "boolean" ? body.pushNotificationsEnabled : undefined,
      pushWaitlistAlerts: typeof body?.pushWaitlistAlerts === "boolean" ? body.pushWaitlistAlerts : undefined,
      pushInviteUpdates: typeof body?.pushInviteUpdates === "boolean" ? body.pushInviteUpdates : undefined,
      pushFriendRequests: typeof body?.pushFriendRequests === "boolean" ? body.pushFriendRequests : undefined,
    });
    return json(prefs);
  } catch (error) {
    console.error("push preferences", error);
    return fail("Could not save push settings.", 500);
  }
}

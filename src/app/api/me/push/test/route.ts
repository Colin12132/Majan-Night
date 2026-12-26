import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { sendPushToUser } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const sent = await sendPushToUser(user.id, "Majan Night", "This is a test notification.", "/");
    if (!sent) return fail("No push subscription is saved for this account yet.", 400);
    return json({ ok: true, sent });
  } catch (error) {
    console.error("push test", error);
    return fail("Could not send a test push.", 500);
  }
}

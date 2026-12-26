import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { deletePushSubscription } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as { endpoint?: unknown } | null;
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    if (!endpoint) return fail("Missing push subscription.");
    await deletePushSubscription(user.id, endpoint);
    return json({ ok: true });
  } catch (error) {
    console.error("push unsubscribe", error);
    return fail("Could not turn off push on this device.", 500);
  }
}

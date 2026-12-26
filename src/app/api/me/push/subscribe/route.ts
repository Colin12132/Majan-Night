import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { savePushSubscription } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
    await savePushSubscription(user.id, body ?? {});
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that push subscription.";
    return fail(message, 400);
  }
}

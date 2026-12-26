import { normalizeUsername, requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { requestFriend } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = (await readJson(request)) as { username?: unknown } | null;
    const username = normalizeUsername(body?.username);
    if (!username) return fail("Enter a username to add.");
    await requestFriend(user.id, username);
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send that friend request.";
    return fail(message, 400);
  }
}

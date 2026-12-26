import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { acceptFriend, declineFriend } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export function OPTIONS() {
  return options();
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const { id } = await ctx.params;
    const body = (await readJson(request)) as { action?: unknown } | null;
    if (body?.action === "accept") await acceptFriend(user.id, id);
    else if (body?.action === "decline") await declineFriend(user.id, id);
    else return fail("Choose accept or decline.");
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update that friend request.";
    return fail(message, 400);
  }
}

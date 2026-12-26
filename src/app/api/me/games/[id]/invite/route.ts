import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { inviteFriends } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export function OPTIONS() {
  return options();
}

export async function POST(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const body = await readJson(request);
  const inviteUserIds =
    body && typeof body === "object" && Array.isArray((body as { inviteUserIds?: unknown }).inviteUserIds)
      ? ((body as { inviteUserIds: unknown[] }).inviteUserIds.filter((value) => typeof value === "string") as string[])
      : [];
  if (inviteUserIds.length === 0) return fail("Pick at least one friend to invite.");
  const game = await inviteFriends(user.id, id, inviteUserIds);
  if (!game) return fail("Only the host can invite friends.", 403);
  return json(game);
}

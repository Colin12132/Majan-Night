import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { respondGameInviteRequest } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; userId: string }> };

export function OPTIONS() {
  return options();
}

export async function POST(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id, userId } = await ctx.params;
  const body = (await readJson(request)) as { action?: unknown } | null;
  if (body?.action !== "approve" && body?.action !== "decline") return fail("Choose approve or decline.");
  const game = await respondGameInviteRequest(user.id, id, userId, body.action);
  if ("error" in game) return fail(game.error, game.status);
  return json(game);
}

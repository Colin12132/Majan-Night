import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { requestGameInvite } from "@/lib/social";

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
  const game = await requestGameInvite(user.id, id);
  if ("error" in game) return fail(game.error, game.status);
  return json(game);
}

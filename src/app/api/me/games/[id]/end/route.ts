import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { endOwnedGame } from "@/lib/social";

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
  const game = await endOwnedGame(user.id, id);
  if (!game) return fail("Only the host can mark this game night over.", 403);
  return json(game);
}

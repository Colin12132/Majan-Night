import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { saveMyNightStats } from "@/lib/social";
import { parsePlayerStatsInput } from "@/lib/validate";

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
  const parsed = parsePlayerStatsInput(await readJson(request));
  if (typeof parsed === "string") return fail(parsed);
  const game = await saveMyNightStats(user.id, id, parsed);
  if ("error" in game) return fail(game.error, game.status);
  return json(game);
}

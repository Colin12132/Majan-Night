import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { rsvpToGame } from "@/lib/social";
import { parseRsvpStatus } from "@/lib/validate";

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
  const status = parseRsvpStatus(await readJson(request));
  if (typeof status !== "string") return fail(status.error);
  const game = await rsvpToGame(user.id, id, status);
  if (!game) return fail("You are not invited to that game night.", 404);
  return json(game);
}

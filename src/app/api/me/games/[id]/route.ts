import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { deleteOwnedGame, getMyGame, updateOwnedGame } from "@/lib/social";
import { parseGameInput } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export function OPTIONS() {
  return options();
}

export async function GET(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const game = await getMyGame(user.id, id);
  if (!game) return fail("That game night is not on your schedule.", 404);
  return json(game);
}

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const parsed = parseGameInput(await readJson(request));
  if (typeof parsed === "string") return fail(parsed);
  const game = await updateOwnedGame(user.id, id, parsed);
  if (!game) return fail("Only the host can edit this game night.", 403);
  return json(game);
}

export async function DELETE(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const ok = await deleteOwnedGame(user.id, id);
  if (!ok) return fail("Only the host can delete this game night.", 403);
  return json({ ok: true });
}

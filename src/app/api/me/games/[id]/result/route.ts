import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { saveOwnedResult } from "@/lib/social";
import { parseResultInput } from "@/lib/validate";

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
  const parsed = parseResultInput(await readJson(request));
  if (typeof parsed === "string") return fail(parsed);
  const game = await saveOwnedResult(user.id, id, parsed);
  if (!game) return fail("Only the host can log the winner.", 403);
  return json(game);
}

import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { dismissNotification } from "@/lib/social";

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
  const ok = await dismissNotification(user.id, id);
  if (!ok) return fail("That alert is gone.", 404);
  return json({ ok: true });
}

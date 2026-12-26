import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { getPersonalStats } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    return json({ stats: await getPersonalStats(user.id) });
  } catch (error) {
    console.error("personal stats", error);
    return fail("Could not load your stats.", 500);
  }
}

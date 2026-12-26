import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { searchUsers } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length < 2) return json({ users: [] });
    return json({ users: await searchUsers(user.id, query) });
  } catch (error) {
    console.error("search users", error);
    return fail("Could not search players.", 500);
  }
}

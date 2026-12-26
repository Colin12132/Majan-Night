import { requireUser } from "@/lib/auth";
import { fail, json, options, readJson } from "@/lib/http";
import { createOwnedGame, listMyGames } from "@/lib/social";
import { parseGameInput } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    return json({ games: await listMyGames(user.id) });
  } catch (error) {
    console.error("list games", error);
    return fail("Could not load your games.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const body = await readJson(request);
    const parsed = parseGameInput(body);
    if (typeof parsed === "string") return fail(parsed);
    const inviteUserIds =
      body && typeof body === "object" && Array.isArray((body as { inviteUserIds?: unknown }).inviteUserIds)
        ? ((body as { inviteUserIds: unknown[] }).inviteUserIds.filter((id) => typeof id === "string") as string[])
        : [];
    return json(await createOwnedGame(user, parsed, inviteUserIds), 201);
  } catch (error) {
    console.error("create owned game", error);
    return fail("Could not save that game night.", 500);
  }
}

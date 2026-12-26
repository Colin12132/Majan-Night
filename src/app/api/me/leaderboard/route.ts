import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { getFriendsLeaderboard } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    return json({ leaderboard: await getFriendsLeaderboard(user) });
  } catch (error) {
    console.error("friends leaderboard", error);
    return fail("Could not load the friends leaderboard.", 500);
  }
}

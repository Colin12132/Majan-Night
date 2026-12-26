import { requireUser } from "@/lib/auth";
import { fail, json, options } from "@/lib/http";
import { listFriendRequests, listFriends } from "@/lib/social";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const [friends, requests] = await Promise.all([listFriends(user.id), listFriendRequests(user.id)]);
    return json({ friends, requests });
  } catch (error) {
    console.error("friends", error);
    return fail("Could not load friends.", 500);
  }
}

import { fail, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function PATCH() {
  return fail("Sign in from the Majan Night app to edit a game night.", 401);
}

export async function DELETE() {
  return fail("Sign in from the Majan Night app to delete a game night.", 401);
}

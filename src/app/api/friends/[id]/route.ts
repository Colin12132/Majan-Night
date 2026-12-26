import { fail, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function PATCH() {
  return fail("Sign in from the Majan Night app to manage friends.", 401);
}

export async function DELETE() {
  return fail("Sign in from the Majan Night app to manage friends.", 401);
}

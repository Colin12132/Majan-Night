import { fail, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function DELETE() {
  return fail("Sample data is no longer used. Create an account in the Majan Night app.", 401);
}

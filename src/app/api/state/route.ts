import { fail, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET() {
  return fail("Sign in from the Majan Night app to see your games.", 401);
}

import { emailConfigured } from "@/lib/email";
import { json, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET() {
  return json({ emailConfigured: emailConfigured() });
}

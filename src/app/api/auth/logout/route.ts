import { deleteSession, readBearer } from "@/lib/auth";
import { json, options } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  const token = readBearer(request);
  if (token) await deleteSession(token);
  return json({ ok: true });
}

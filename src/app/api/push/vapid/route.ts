import { fail, json, options } from "@/lib/http";
import { getVapidKeys } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function OPTIONS() {
  return options();
}

export async function GET() {
  try {
    const keys = await getVapidKeys();
    return json({ publicKey: keys.publicKey });
  } catch (error) {
    console.error("vapid", error);
    return fail("Could not load push keys.", 500);
  }
}

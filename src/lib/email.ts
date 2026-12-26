import { sql } from "./db";

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export function notificationEmailAllowed(
  user: {
    email: string | null;
    email_notifications_enabled: boolean;
    email_waitlist_alerts: boolean;
    email_invite_updates: boolean;
    email_friend_requests: boolean;
  },
  kind: "waitlist" | "invite" | "friend",
): boolean {
  if (!user.email) return false;
  if (user.email_notifications_enabled === false) return false;
  if (kind === "waitlist" && user.email_waitlist_alerts === false) return false;
  if (kind === "invite" && user.email_invite_updates === false) return false;
  if (kind === "friend" && user.email_friend_requests === false) return false;
  return true;
}

export async function notifyUserEmail(
  userId: string,
  kind: "waitlist" | "invite" | "friend",
  subject: string,
  text: string,
): Promise<void> {
  try {
    const rows = await sql<{
      email: string | null;
      email_notifications_enabled: boolean;
      email_waitlist_alerts: boolean;
      email_invite_updates: boolean;
      email_friend_requests: boolean;
    }>(
      `select email, email_notifications_enabled, email_waitlist_alerts, email_invite_updates, email_friend_requests
       from users where id = $1`,
      [userId],
    );
    const user = rows[0];
    if (!user || !notificationEmailAllowed(user, kind) || !user.email) return;
    await sendEmail(user.email, subject, text);
  } catch (error) {
    console.error("notify email", error);
  }
}

export async function sendEmail(to: string, subject: string, text: string): Promise<{ sent: boolean; configured: boolean }> {
  if (!emailConfigured()) return { sent: false, configured: false };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM!.trim(),
        to: [to],
        subject,
        text,
      }),
    });
    return { sent: response.ok, configured: true };
  } catch (error) {
    console.error("email send", error);
    return { sent: false, configured: true };
  }
}

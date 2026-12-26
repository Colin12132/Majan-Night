import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { sql } from "./db";

type PushKind = "waitlist" | "invite" | "friend";

type VapidKeys = { publicKey: string; privateKey: string; subject: string };

let cachedKeys: VapidKeys | null = null;

export async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:majan-night@localhost";
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (envPublic && envPrivate) {
    cachedKeys = { publicKey: envPublic, privateKey: envPrivate, subject };
    return cachedKeys;
  }

  const rows = await sql<{ key: string; value: string }>(
    "select key, value from app_settings where key in ('vapid_public_key', 'vapid_private_key')",
  );
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  if (stored.vapid_public_key && stored.vapid_private_key) {
    cachedKeys = { publicKey: stored.vapid_public_key, privateKey: stored.vapid_private_key, subject };
    return cachedKeys;
  }

  const generated = generateVAPIDKeys();
  await sql(
    `insert into app_settings (key, value) values ('vapid_public_key', $1)
     on conflict (key) do nothing`,
    [generated.publicKey],
  );
  await sql(
    `insert into app_settings (key, value) values ('vapid_private_key', $1)
     on conflict (key) do nothing`,
    [generated.privateKey],
  );
  const saved = await sql<{ key: string; value: string }>(
    "select key, value from app_settings where key in ('vapid_public_key', 'vapid_private_key')",
  );
  const next = Object.fromEntries(saved.map((row) => [row.key, row.value]));
  cachedKeys = {
    publicKey: next.vapid_public_key || generated.publicKey,
    privateKey: next.vapid_private_key || generated.privateKey,
    subject,
  };
  return cachedKeys;
}

export async function savePushSubscription(
  userId: string,
  subscription: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } },
): Promise<void> {
  const endpoint = typeof subscription.endpoint === "string" ? subscription.endpoint.trim() : "";
  const p256dh = typeof subscription.keys?.p256dh === "string" ? subscription.keys.p256dh.trim() : "";
  const auth = typeof subscription.keys?.auth === "string" ? subscription.keys.auth.trim() : "";
  if (!endpoint || !p256dh || !auth) throw new Error("That push subscription is incomplete.");
  const id = `${userId}:${endpoint}`.slice(0, 180);
  await sql(
    `insert into push_subscriptions (id, user_id, endpoint, p256dh, auth)
     values ($1, $2, $3, $4, $5)
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    [id, userId, endpoint, p256dh, auth],
  );
}

export async function deletePushSubscription(userId: string, endpoint: string): Promise<void> {
  await sql("delete from push_subscriptions where user_id = $1 and endpoint = $2", [userId, endpoint]);
}

export async function getPushPreferences(userId: string) {
  const rows = await sql<{
    push_notifications_enabled: boolean;
    push_waitlist_alerts: boolean;
    push_invite_updates: boolean;
    push_friend_requests: boolean;
  }>(
    `select push_notifications_enabled, push_waitlist_alerts, push_invite_updates, push_friend_requests
     from users where id = $1`,
    [userId],
  );
  const row = rows[0];
  return {
    pushNotificationsEnabled: row?.push_notifications_enabled !== false,
    pushWaitlistAlerts: row?.push_waitlist_alerts !== false,
    pushInviteUpdates: row?.push_invite_updates !== false,
    pushFriendRequests: row?.push_friend_requests !== false,
  };
}

export async function updatePushPreferences(
  userId: string,
  prefs: {
    pushNotificationsEnabled?: boolean;
    pushWaitlistAlerts?: boolean;
    pushInviteUpdates?: boolean;
    pushFriendRequests?: boolean;
  },
) {
  if (typeof prefs.pushNotificationsEnabled === "boolean") {
    await sql("update users set push_notifications_enabled = $2 where id = $1", [userId, prefs.pushNotificationsEnabled]);
  }
  if (typeof prefs.pushWaitlistAlerts === "boolean") {
    await sql("update users set push_waitlist_alerts = $2 where id = $1", [userId, prefs.pushWaitlistAlerts]);
  }
  if (typeof prefs.pushInviteUpdates === "boolean") {
    await sql("update users set push_invite_updates = $2 where id = $1", [userId, prefs.pushInviteUpdates]);
  }
  if (typeof prefs.pushFriendRequests === "boolean") {
    await sql("update users set push_friend_requests = $2 where id = $1", [userId, prefs.pushFriendRequests]);
  }
  return getPushPreferences(userId);
}

async function pushAllowed(userId: string, kind: PushKind): Promise<boolean> {
  const prefs = await getPushPreferences(userId);
  if (!prefs.pushNotificationsEnabled) return false;
  if (kind === "waitlist" && !prefs.pushWaitlistAlerts) return false;
  if (kind === "invite" && !prefs.pushInviteUpdates) return false;
  if (kind === "friend" && !prefs.pushFriendRequests) return false;
  return true;
}

export async function sendPushToUser(
  userId: string,
  title: string,
  body: string,
  url: string,
  kind?: PushKind,
): Promise<number> {
  if (kind && !(await pushAllowed(userId, kind))) return 0;
  const keys = await getVapidKeys();
  setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  const rows = await sql<{ endpoint: string; p256dh: string; auth: string }>(
    "select endpoint, p256dh, auth from push_subscriptions where user_id = $1",
    [userId],
  );
  let sent = 0;
  for (const row of rows) {
    try {
      await sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        JSON.stringify({ title, body, url }),
      );
      sent += 1;
    } catch (error) {
      const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 0;
      if (status === 404 || status === 410) {
        await sql("delete from push_subscriptions where endpoint = $1", [row.endpoint]);
      } else {
        console.error("push send", error);
      }
    }
  }
  return sent;
}

export async function notifyUserPush(userId: string, kind: PushKind, title: string, body: string, url: string): Promise<void> {
  try {
    await sendPushToUser(userId, title, body, url, kind);
  } catch (error) {
    console.error("notify push", error);
  }
}

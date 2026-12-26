import { randomUUID } from "node:crypto";
import { sql } from "./db";

const ACCENTS = ["#1B4D3E", "#8A5A2B", "#3D6B58", "#A67C3D", "#2F5D50", "#6B4F3A", "#245C4A", "#7A6238"];

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function nextWeekday(from: Date, weekday: number, minDaysAhead: number): Date {
  const date = addDays(from, minDaysAhead);
  while (date.getDay() !== weekday) date.setDate(date.getDate() + 1);
  return date;
}

function previousWeekday(from: Date, weekday: number): Date {
  const date = addDays(from, -1);
  while (date.getDay() !== weekday) date.setDate(date.getDate() - 1);
  return date;
}

const seedCache = globalThis as unknown as { majanSeed?: Promise<void> };

export async function ensureSeeded(): Promise<void> {
  seedCache.majanSeed ??= seedIfNeeded().catch((error: unknown) => {
    seedCache.majanSeed = undefined;
    throw error;
  });
  await seedCache.majanSeed;
}

async function seedIfNeeded(): Promise<void> {
  const flag = await sql<{ value: string }>("select value from app_settings where key = $1", ["seeded"]);
  if (flag[0]?.value === "true") return;

  const existing = await sql<{ count: string }>("select count(*)::text as count from friends");
  if (Number(existing[0]?.count ?? 0) > 0) {
    await sql("insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [
      "seeded",
      "true",
    ]);
    return;
  }

  const today = new Date();
  const lastSaturday = previousWeekday(today, 6);
  const comingSaturday = nextWeekday(today, 6, 1);
  const followingWednesday = nextWeekday(comingSaturday, 3, 2);

  const names = [
    "Helen Park",
    "Linda Chen",
    "Patricia Walsh",
    "Mei Wong",
    "Susan Adler",
    "Rosa Martinez",
    "Diane Brooks",
    "Carol Nguyen",
  ];
  const friends = names.map((name, i) => ({
    id: randomUUID(),
    name,
    accent: ACCENTS[i % ACCENTS.length],
  }));
  const byName = Object.fromEntries(friends.map((f) => [f.name, f]));

  for (const friend of friends) {
    await sql(
      "insert into friends (id, name, accent, is_sample) values ($1, $2, $3, true)",
      [friend.id, friend.name, friend.accent],
    );
  }

  const pastId = randomUUID();
  const satId = randomUUID();
  const wedId = randomUUID();

  await sql(
    `insert into games (id, title, game_date, game_time, host_name, location_name, address, max_players, notes, is_sample)
     values
     ($1, $2, $3, $4, $5, $6, $7, $8, $9, true),
     ($10, $11, $12, $13, $14, $15, $16, $17, $18, true),
     ($19, $20, $21, $22, $23, $24, $25, $26, $27, true)`,
    [
      pastId,
      "Saturday Majan",
      isoDate(lastSaturday),
      "19:00",
      "Helen Park",
      "Helen's dining room",
      "18 Willow Lane",
      4,
      "Helen made sesame noodles. We played until the tea went cold.",
      satId,
      "Saturday Majan",
      isoDate(comingSaturday),
      "18:30",
      "Mei Wong",
      "Mei's kitchen table",
      "42 Orchard Street",
      4,
      "Please bring a snack to share. Extra chairs are in the garage.",
      wedId,
      "Weeknight tiles",
      isoDate(followingWednesday),
      "19:00",
      "Patricia Walsh",
      "Patricia's sunroom",
      "9 Maple Court",
      4,
      "Park on the street. Table is set by 6:45.",
    ],
  );

  const rsvp = async (gameId: string, name: string, status: "going" | "maybe" | "cant") => {
    await sql("insert into rsvps (game_id, friend_id, status) values ($1, $2, $3)", [
      gameId,
      byName[name].id,
      status,
    ]);
  };

  await rsvp(pastId, "Helen Park", "going");
  await rsvp(pastId, "Linda Chen", "going");
  await rsvp(pastId, "Patricia Walsh", "going");
  await rsvp(pastId, "Mei Wong", "going");
  await rsvp(pastId, "Susan Adler", "maybe");
  await rsvp(pastId, "Rosa Martinez", "cant");

  await rsvp(satId, "Mei Wong", "going");
  await rsvp(satId, "Helen Park", "going");
  await rsvp(satId, "Linda Chen", "going");
  await rsvp(satId, "Susan Adler", "maybe");
  await rsvp(satId, "Diane Brooks", "going");
  await rsvp(satId, "Carol Nguyen", "maybe");

  await rsvp(wedId, "Patricia Walsh", "going");
  await rsvp(wedId, "Rosa Martinez", "going");
  await rsvp(wedId, "Helen Park", "maybe");
  await rsvp(wedId, "Linda Chen", "going");

  await sql(
    `insert into results (game_id, winner_kind, team_name, winners, scores, notes)
     values ($1, 'individual', '', $2::jsonb, $3::jsonb, $4)`,
    [
      pastId,
      JSON.stringify([{ friendId: byName["Linda Chen"].id, name: "Linda Chen" }]),
      JSON.stringify([
        { friendId: byName["Linda Chen"].id, name: "Linda Chen", points: 38 },
        { friendId: byName["Helen Park"].id, name: "Helen Park", points: 24 },
        { friendId: byName["Mei Wong"].id, name: "Mei Wong", points: 21 },
        { friendId: byName["Patricia Walsh"].id, name: "Patricia Walsh", points: 17 },
      ]),
      "Linda closed the last hand with a quiet smile. Rematch requested.",
    ],
  );

  await sql("insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [
    "seeded",
    "true",
  ]);
}

export async function clearSampleData(): Promise<void> {
  await sql("delete from results where game_id in (select id from games where is_sample = true)");
  await sql("delete from rsvps where game_id in (select id from games where is_sample = true)");
  await sql("delete from games where is_sample = true");
  await sql("delete from friends where is_sample = true");
  await sql(
    "insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    ["seeded", "true"],
  );
  await sql(
    "insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    ["sample_cleared", "true"],
  );
}

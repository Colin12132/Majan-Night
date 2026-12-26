import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { ensureSeeded } from "./seed";
import type {
  AppState,
  Friend,
  Game,
  GameInput,
  GameResult,
  LeaderboardRow,
  ResultInput,
  Rsvp,
  RsvpStatus,
  ScoreLine,
  Winner,
} from "./types";

type FriendRow = {
  id: string;
  name: string;
  accent: string;
  is_sample: boolean;
};

type GameRow = {
  id: string;
  title: string;
  game_date: string;
  game_time: string;
  host_name: string;
  location_name: string;
  address: string;
  max_players: number | null;
  notes: string;
  is_sample: boolean;
};

type RsvpRow = {
  game_id: string;
  friend_id: string;
  name: string;
  accent: string;
  status: RsvpStatus;
};

type ResultRow = {
  game_id: string;
  winner_kind: "individual" | "team";
  team_name: string;
  winners: Winner[] | string;
  scores: ScoreLine[] | string | null;
  notes: string;
  recorded_at: string | Date;
};

function asJson<T>(value: T | string | null): T | null {
  if (value == null) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return value;
}

function mapFriend(row: FriendRow): Friend {
  return { id: row.id, name: row.name, accent: row.accent, isSample: row.is_sample };
}

function mapResult(row: ResultRow): GameResult {
  return {
    winnerKind: row.winner_kind,
    teamName: row.team_name,
    winners: asJson<Winner[]>(row.winners) ?? [],
    scores: asJson<ScoreLine[]>(row.scores),
    notes: row.notes,
    recordedAt: typeof row.recorded_at === "string" ? row.recorded_at : row.recorded_at.toISOString(),
  };
}

async function ready(): Promise<void> {
  await ensureSeeded();
}

export async function getAppState(): Promise<AppState> {
  await ready();
  const friends = (await sql<FriendRow>("select id, name, accent, is_sample from friends order by lower(name)")).map(
    mapFriend,
  );
  const gameRows = await sql<GameRow>(
    `select id, title, game_date, game_time, host_name, location_name, address, max_players, notes, is_sample
     from games
     order by game_date, game_time`,
  );
  const rsvpRows = await sql<RsvpRow>(
    `select r.game_id, r.friend_id, f.name, f.accent, r.status
     from rsvps r
     join friends f on f.id = r.friend_id
     order by lower(f.name)`,
  );
  const resultRows = await sql<ResultRow>(
    "select game_id, winner_kind, team_name, winners, scores, notes, recorded_at from results",
  );

  const rsvpsByGame = new Map<string, Rsvp[]>();
  for (const row of rsvpRows) {
    const list = rsvpsByGame.get(row.game_id) ?? [];
    list.push({ friendId: row.friend_id, name: row.name, accent: row.accent, status: row.status });
    rsvpsByGame.set(row.game_id, list);
  }
  const resultsByGame = new Map(resultRows.map((row) => [row.game_id, mapResult(row)]));

  const games: Game[] = gameRows.map((row) => ({
    id: row.id,
    title: row.title,
    gameDate: row.game_date,
    gameTime: row.game_time.slice(0, 5),
    hostName: row.host_name,
    locationName: row.location_name,
    address: row.address,
    maxPlayers: row.max_players,
    notes: row.notes,
    isSample: row.is_sample,
    rsvps: rsvpsByGame.get(row.id) ?? [],
    result: resultsByGame.get(row.id) ?? null,
  }));

  return {
    friends,
    games,
    leaderboard: buildLeaderboard(friends, games),
    hasSampleData: friends.some((f) => f.isSample) || games.some((g) => g.isSample),
  };
}

function buildLeaderboard(friends: Friend[], games: Game[]): LeaderboardRow[] {
  const rows = new Map<string, LeaderboardRow>();
  for (const friend of friends) {
    rows.set(friend.id, {
      friendId: friend.id,
      name: friend.name,
      accent: friend.accent,
      wins: 0,
      gamesAttended: 0,
      gamesMaybe: 0,
    });
  }

  for (const game of games) {
    if (game.result) {
      for (const winner of game.result.winners) {
        if (winner.friendId && rows.has(winner.friendId)) {
          rows.get(winner.friendId)!.wins += 1;
        }
      }
    }
    const counted = Boolean(game.result) || isPastGame(game);
    if (!counted) continue;
    for (const rsvp of game.rsvps) {
      const row = rows.get(rsvp.friendId);
      if (!row) continue;
      if (rsvp.status === "going") row.gamesAttended += 1;
      if (rsvp.status === "maybe") row.gamesMaybe += 1;
    }
  }

  return [...rows.values()].sort((a, b) => b.wins - a.wins || b.gamesAttended - a.gamesAttended || a.name.localeCompare(b.name));
}

export function isPastGame(game: Pick<Game, "gameDate" | "gameTime">, now = new Date()): boolean {
  const stamp = new Date(`${game.gameDate}T${game.gameTime}:00`);
  return stamp.getTime() < now.getTime() - 3 * 60 * 60 * 1000;
}

export async function createGame(input: GameInput): Promise<Game> {
  await ready();
  const count = await sql<{ count: string }>("select count(*)::text as count from games");
  if (Number(count[0]?.count ?? 0) >= 400) {
    throw new Error("The schedule is full. Please remove an older game night first.");
  }
  const id = randomUUID();
  await sql(
    `insert into games (id, title, game_date, game_time, host_name, location_name, address, max_players, notes, is_sample)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, false)`,
    [
      id,
      input.title || "Majan Night",
      input.gameDate,
      input.gameTime,
      input.hostName,
      input.locationName,
      input.address ?? "",
      input.maxPlayers ?? null,
      input.notes ?? "",
    ],
  );
  const state = await getAppState();
  const game = state.games.find((g) => g.id === id);
  if (!game) throw new Error("Could not save that game night.");
  return game;
}

export async function updateGame(id: string, input: GameInput): Promise<Game | null> {
  await ready();
  const updated = await sql<{ id: string }>(
    `update games
     set title = $2, game_date = $3, game_time = $4, host_name = $5, location_name = $6,
         address = $7, max_players = $8, notes = $9, updated_at = now()
     where id = $1
     returning id`,
    [
      id,
      input.title || "Majan Night",
      input.gameDate,
      input.gameTime,
      input.hostName,
      input.locationName,
      input.address ?? "",
      input.maxPlayers ?? null,
      input.notes ?? "",
    ],
  );
  if (!updated[0]) return null;
  const state = await getAppState();
  return state.games.find((g) => g.id === id) ?? null;
}

export async function deleteGame(id: string): Promise<boolean> {
  await ready();
  const deleted = await sql<{ id: string }>("delete from games where id = $1 returning id", [id]);
  return Boolean(deleted[0]);
}

export async function createFriend(name: string): Promise<Friend> {
  await ready();
  const count = await sql<{ count: string }>("select count(*)::text as count from friends");
  if (Number(count[0]?.count ?? 0) >= 80) {
    throw new Error("The roster is full for now.");
  }
  const existing = await sql<FriendRow>("select id, name, accent, is_sample from friends where lower(name) = lower($1)", [
    name,
  ]);
  if (existing[0]) return mapFriend(existing[0]);
  const accents = ["#1B4D3E", "#8A5A2B", "#3D6B58", "#A67C3D", "#2F5D50", "#6B4F3A"];
  const accent = accents[Math.floor(Math.random() * accents.length)];
  const id = randomUUID();
  await sql("insert into friends (id, name, accent, is_sample) values ($1, $2, $3, false)", [id, name, accent]);
  return { id, name, accent, isSample: false };
}

export async function renameFriend(id: string, name: string): Promise<Friend | null> {
  await ready();
  const clash = await sql<{ id: string }>("select id from friends where lower(name) = lower($1) and id <> $2", [name, id]);
  if (clash[0]) throw new Error("Someone on the roster already uses that name.");
  const updated = await sql<FriendRow>(
    "update friends set name = $2 where id = $1 returning id, name, accent, is_sample",
    [id, name],
  );
  return updated[0] ? mapFriend(updated[0]) : null;
}

export async function deleteFriend(id: string): Promise<boolean> {
  await ready();
  const deleted = await sql<{ id: string }>("delete from friends where id = $1 returning id", [id]);
  return Boolean(deleted[0]);
}

export async function setRsvp(gameId: string, friendId: string, status: RsvpStatus): Promise<Game | null> {
  await ready();
  const game = await sql<{ id: string }>("select id from games where id = $1", [gameId]);
  const friend = await sql<{ id: string }>("select id from friends where id = $1", [friendId]);
  if (!game[0] || !friend[0]) return null;
  await sql(
    `insert into rsvps (game_id, friend_id, status, updated_at)
     values ($1, $2, $3, now())
     on conflict (game_id, friend_id) do update set status = excluded.status, updated_at = now()`,
    [gameId, friendId, status],
  );
  const state = await getAppState();
  return state.games.find((g) => g.id === gameId) ?? null;
}

export async function saveResult(gameId: string, input: ResultInput): Promise<Game | null> {
  await ready();
  const game = await sql<{ id: string }>("select id from games where id = $1", [gameId]);
  if (!game[0]) return null;
  await sql(
    `insert into results (game_id, winner_kind, team_name, winners, scores, notes, recorded_at)
     values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, now())
     on conflict (game_id) do update set
       winner_kind = excluded.winner_kind,
       team_name = excluded.team_name,
       winners = excluded.winners,
       scores = excluded.scores,
       notes = excluded.notes,
       recorded_at = now()`,
    [
      gameId,
      input.winnerKind,
      input.teamName ?? "",
      JSON.stringify(input.winners),
      input.scores ? JSON.stringify(input.scores) : null,
      input.notes ?? "",
    ],
  );
  const state = await getAppState();
  return state.games.find((g) => g.id === gameId) ?? null;
}

export async function deleteResult(gameId: string): Promise<boolean> {
  await ready();
  const deleted = await sql<{ game_id: string }>("delete from results where game_id = $1 returning game_id", [gameId]);
  return Boolean(deleted[0]);
}

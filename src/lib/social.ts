import { randomUUID } from "node:crypto";
import type { AuthUser } from "./auth";
import { sql } from "./db";
import type { GameInput, GameResult, ResultInput, RsvpStatus, ScoreLine, Winner } from "./types";

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  accent: string;
};

export type FriendRequest = {
  id: string;
  user: PublicUser;
  direction: "incoming" | "outgoing";
};

export type InviteStatus = "invited" | RsvpStatus;

export type GameInvite = {
  userId: string;
  username: string;
  displayName: string;
  accent: string;
  status: InviteStatus;
};

export type SocialGame = {
  id: string;
  title: string;
  gameDate: string;
  gameTime: string;
  hostName: string;
  locationName: string;
  address: string;
  maxPlayers: number | null;
  notes: string;
  createdBy: string;
  invites: GameInvite[];
  result: GameResult | null;
};

type UserRow = {
  id: string;
  username: string;
  display_name: string;
  accent: string;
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
  created_by: string;
};

type InviteRow = {
  game_id: string;
  user_id: string;
  username: string;
  display_name: string;
  accent: string;
  status: InviteStatus;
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

function mapUser(row: UserRow): PublicUser {
  return { id: row.id, username: row.username, displayName: row.display_name, accent: row.accent };
}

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

export async function searchUsers(viewerId: string, query: string): Promise<PublicUser[]> {
  const q = `%${query.toLowerCase()}%`;
  const rows = await sql<UserRow>(
    `select id, username, display_name, accent
     from users
     where id <> $1 and (lower(username) like $2 or lower(display_name) like $2)
     order by lower(username)
     limit 20`,
    [viewerId, q],
  );
  return rows.map(mapUser);
}

export async function listFriends(userId: string): Promise<PublicUser[]> {
  const rows = await sql<UserRow>(
    `select u.id, u.username, u.display_name, u.accent
     from friendships f
     join users u on u.id = case when f.requester_id = $1 then f.addressee_id else f.requester_id end
     where f.status = 'accepted' and (f.requester_id = $1 or f.addressee_id = $1)
     order by lower(u.display_name)`,
    [userId],
  );
  return rows.map(mapUser);
}

export async function listFriendRequests(userId: string): Promise<FriendRequest[]> {
  const rows = await sql<UserRow & { friendship_id: string; direction: "incoming" | "outgoing" }>(
    `select f.id as friendship_id,
            case when f.addressee_id = $1 then 'incoming' else 'outgoing' end as direction,
            u.id, u.username, u.display_name, u.accent
     from friendships f
     join users u on u.id = case when f.addressee_id = $1 then f.requester_id else f.addressee_id end
     where f.status = 'pending' and (f.requester_id = $1 or f.addressee_id = $1)
     order by f.created_at desc`,
    [userId],
  );
  return rows.map((row) => ({ id: row.friendship_id, direction: row.direction, user: mapUser(row) }));
}

export async function requestFriend(userId: string, username: string): Promise<void> {
  const target = await sql<UserRow>("select id, username, display_name, accent from users where lower(username) = $1", [
    username,
  ]);
  if (!target[0]) throw new Error("No player uses that username.");
  if (target[0].id === userId) throw new Error("You cannot add yourself.");
  const existing = await sql<{ id: string; status: string; requester_id: string; addressee_id: string }>(
    `select id, status, requester_id, addressee_id from friendships
     where (requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1)`,
    [userId, target[0].id],
  );
  if (existing[0]?.status === "accepted") throw new Error("You are already friends.");
  if (existing[0]?.status === "pending") {
    if (existing[0].addressee_id === userId) {
      await sql("update friendships set status = 'accepted' where id = $1", [existing[0].id]);
      return;
    }
    throw new Error("Friend request already sent.");
  }
  await sql("insert into friendships (id, requester_id, addressee_id, status) values ($1, $2, $3, 'pending')", [
    randomUUID(),
    userId,
    target[0].id,
  ]);
}

export async function acceptFriend(userId: string, friendshipId: string): Promise<void> {
  const updated = await sql<{ id: string }>(
    "update friendships set status = 'accepted' where id = $1 and addressee_id = $2 and status = 'pending' returning id",
    [friendshipId, userId],
  );
  if (!updated[0]) throw new Error("That friend request is gone.");
}

export async function declineFriend(userId: string, friendshipId: string): Promise<void> {
  const deleted = await sql<{ id: string }>(
    `delete from friendships
     where id = $1 and status = 'pending' and (addressee_id = $2 or requester_id = $2)
     returning id`,
    [friendshipId, userId],
  );
  if (!deleted[0]) throw new Error("That friend request is gone.");
}

async function areFriends(a: string, b: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `select id from friendships
     where status = 'accepted'
       and ((requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1))`,
    [a, b],
  );
  return Boolean(rows[0]);
}

async function canSeeGame(userId: string, gameId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `select g.id from games g
     left join game_invites i on i.game_id = g.id and i.user_id = $2
     where g.id = $1 and (g.created_by = $2 or i.user_id = $2)`,
    [gameId, userId],
  );
  return Boolean(rows[0]);
}

async function loadGames(userId: string, gameId?: string): Promise<SocialGame[]> {
  const gameRows = await sql<GameRow>(
    `select distinct g.id, g.title, g.game_date, g.game_time, g.host_name, g.location_name, g.address,
            g.max_players, g.notes, g.created_by
     from games g
     left join game_invites i on i.game_id = g.id
     where g.created_by is not null
       and (g.created_by = $1 or i.user_id = $1)
       and ($2::text is null or g.id = $2)
     order by g.game_date, g.game_time`,
    [userId, gameId ?? null],
  );
  if (gameRows.length === 0) return [];
  const ids = gameRows.map((row) => row.id);
  const inviteRows = await sql<InviteRow>(
    `select i.game_id, i.user_id, u.username, u.display_name, u.accent, i.status
     from game_invites i
     join users u on u.id = i.user_id
     where i.game_id = any($1::text[])
     order by lower(u.display_name)`,
    [ids],
  );
  const resultRows = await sql<ResultRow>(
    `select game_id, winner_kind, team_name, winners, scores, notes, recorded_at
     from results where game_id = any($1::text[])`,
    [ids],
  );
  const invitesByGame = new Map<string, GameInvite[]>();
  for (const row of inviteRows) {
    const list = invitesByGame.get(row.game_id) ?? [];
    list.push({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      accent: row.accent,
      status: row.status,
    });
    invitesByGame.set(row.game_id, list);
  }
  const resultsByGame = new Map(resultRows.map((row) => [row.game_id, mapResult(row)]));
  return gameRows.map((row) => ({
    id: row.id,
    title: row.title,
    gameDate: row.game_date,
    gameTime: row.game_time.slice(0, 5),
    hostName: row.host_name,
    locationName: row.location_name,
    address: row.address,
    maxPlayers: row.max_players,
    notes: row.notes,
    createdBy: row.created_by,
    invites: invitesByGame.get(row.id) ?? [],
    result: resultsByGame.get(row.id) ?? null,
  }));
}

export async function listMyGames(userId: string): Promise<SocialGame[]> {
  return loadGames(userId);
}

export async function getMyGame(userId: string, gameId: string): Promise<SocialGame | null> {
  const games = await loadGames(userId, gameId);
  return games[0] ?? null;
}

export async function createOwnedGame(user: AuthUser, input: GameInput, inviteUserIds: string[]): Promise<SocialGame> {
  const id = randomUUID();
  await sql(
    `insert into games (id, title, game_date, game_time, host_name, location_name, address, max_players, notes, is_sample, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10)`,
    [
      id,
      input.title || "Majan Night",
      input.gameDate,
      input.gameTime,
      input.hostName || user.displayName,
      input.locationName,
      input.address ?? "",
      input.maxPlayers ?? null,
      input.notes ?? "",
      user.id,
    ],
  );
  await sql("insert into game_invites (game_id, user_id, status) values ($1, $2, 'going')", [id, user.id]);
  const uniqueInvites = [...new Set(inviteUserIds.filter((inviteId) => inviteId && inviteId !== user.id))];
  for (const inviteId of uniqueInvites) {
    if (!(await areFriends(user.id, inviteId))) continue;
    await sql(
      `insert into game_invites (game_id, user_id, status) values ($1, $2, 'invited')
       on conflict (game_id, user_id) do nothing`,
      [id, inviteId],
    );
  }
  const game = await getMyGame(user.id, id);
  if (!game) throw new Error("Could not save that game night.");
  return game;
}

export async function updateOwnedGame(userId: string, gameId: string, input: GameInput): Promise<SocialGame | null> {
  const updated = await sql<{ id: string }>(
    `update games
     set title = $3, game_date = $4, game_time = $5, host_name = $6, location_name = $7,
         address = $8, max_players = $9, notes = $10, updated_at = now()
     where id = $1 and created_by = $2
     returning id`,
    [
      gameId,
      userId,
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
  return getMyGame(userId, gameId);
}

export async function deleteOwnedGame(userId: string, gameId: string): Promise<boolean> {
  const deleted = await sql<{ id: string }>("delete from games where id = $1 and created_by = $2 returning id", [
    gameId,
    userId,
  ]);
  return Boolean(deleted[0]);
}

export async function inviteFriends(userId: string, gameId: string, inviteUserIds: string[]): Promise<SocialGame | null> {
  const owned = await sql<{ id: string }>("select id from games where id = $1 and created_by = $2", [gameId, userId]);
  if (!owned[0]) return null;
  for (const inviteId of [...new Set(inviteUserIds)]) {
    if (inviteId === userId) continue;
    if (!(await areFriends(userId, inviteId))) continue;
    await sql(
      `insert into game_invites (game_id, user_id, status) values ($1, $2, 'invited')
       on conflict (game_id, user_id) do nothing`,
      [gameId, inviteId],
    );
  }
  return getMyGame(userId, gameId);
}

export async function rsvpToGame(userId: string, gameId: string, status: RsvpStatus): Promise<SocialGame | null> {
  if (!(await canSeeGame(userId, gameId))) return null;
  const invite = await sql<{ user_id: string }>("select user_id from game_invites where game_id = $1 and user_id = $2", [
    gameId,
    userId,
  ]);
  if (!invite[0]) return null;
  await sql("update game_invites set status = $3, updated_at = now() where game_id = $1 and user_id = $2", [
    gameId,
    userId,
    status,
  ]);
  return getMyGame(userId, gameId);
}

export async function saveOwnedResult(userId: string, gameId: string, input: ResultInput): Promise<SocialGame | null> {
  const owned = await sql<{ id: string }>("select id from games where id = $1 and created_by = $2", [gameId, userId]);
  if (!owned[0]) return null;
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
  return getMyGame(userId, gameId);
}

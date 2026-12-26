import { randomUUID } from "node:crypto";
import type { AuthUser } from "./auth";
import { sql } from "./db";
import { notifyUserEmail } from "./email";
import { notifyUserPush } from "./push";
import type {
  GameInput,
  GameResult,
  FriendsLeaderboard,
  FriendsLeaderboardEntry,
  PersonalStats,
  PlayerNightStats,
  PlayerStatsInput,
  ResultInput,
  RsvpStatus,
  ScoreLine,
  Winner,
} from "./types";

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

export type AppNotification = {
  id: string;
  gameId: string;
  message: string;
  createdAt: string;
};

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
  endedAt: string | null;
  visibility: "public" | "open" | "invite";
  invites: GameInvite[];
  inviteRequests: { userId: string; displayName: string; username: string }[];
  myInviteRequest: "pending" | "approved" | "declined" | null;
  result: GameResult | null;
  myStats: PlayerNightStats | null;
  playerStats: PlayerNightStats[];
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
  ended_at: string | Date | null;
  visibility: "public" | "open" | "invite";
};

type StatsRow = {
  game_id: string;
  user_id: string;
  display_name: string;
  games_played: number;
  wins: number;
  losses: number;
  ties: number;
  entered_by_host: boolean;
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

function asIso(value: string | Date | null): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.toISOString();
}

function mapStats(row: StatsRow): PlayerNightStats {
  return {
    userId: row.user_id,
    displayName: row.display_name,
    gamesPlayed: Number(row.games_played),
    wins: Number(row.wins),
    losses: Number(row.losses),
    ties: Number(row.ties),
    enteredByHost: row.entered_by_host === true,
  };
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
      await notifyUserEmail(
        existing[0].requester_id,
        "friend",
        "Friend request accepted",
        "Your Majan Night friend request was accepted. Open the app to see your friends.",
      );
      await notifyUserPush(
        existing[0].requester_id,
        "friend",
        "Friend request accepted",
        "Your Majan Night friend request was accepted.",
        "/?tab=friends",
      );
      return;
    }
    throw new Error("Friend request already sent.");
  }
  await sql("insert into friendships (id, requester_id, addressee_id, status) values ($1, $2, $3, 'pending')", [
    randomUUID(),
    userId,
    target[0].id,
  ]);
  await notifyUserEmail(
    target[0].id,
    "friend",
    "New Majan Night friend request",
    "Someone sent you a friend request. Open Majan Night to accept or decline.",
  );
  await notifyUserPush(
    target[0].id,
    "friend",
    "New friend request",
    "Someone sent you a friend request.",
    "/?tab=friends",
  );
}

export async function acceptFriend(userId: string, friendshipId: string): Promise<void> {
  const updated = await sql<{ id: string; requester_id: string }>(
    "update friendships set status = 'accepted' where id = $1 and addressee_id = $2 and status = 'pending' returning id, requester_id",
    [friendshipId, userId],
  );
  if (!updated[0]) throw new Error("That friend request is gone.");
  await notifyUserEmail(
    updated[0].requester_id,
    "friend",
    "Friend request accepted",
    "Your Majan Night friend request was accepted. Open the app to see your friends.",
  );
  await notifyUserPush(
    updated[0].requester_id,
    "friend",
    "Friend request accepted",
    "Your Majan Night friend request was accepted.",
    "/?tab=friends",
  );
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
     where g.id = $1 and (
       g.created_by = $2
       or i.user_id = $2
       or g.visibility = 'public'
       or (
         g.visibility = 'open'
         and exists (
           select 1 from friendships f
           where f.status = 'accepted'
             and ((f.requester_id = $2 and f.addressee_id = g.created_by)
               or (f.addressee_id = $2 and f.requester_id = g.created_by))
         )
       )
     )`,
    [gameId, userId],
  );
  return Boolean(rows[0]);
}

async function loadGames(userId: string, gameId?: string): Promise<SocialGame[]> {
  const gameRows = await sql<GameRow>(
    `select distinct g.id, g.title, g.game_date, g.game_time, g.host_name, g.location_name, g.address,
            g.max_players, g.notes, g.created_by, g.ended_at, g.visibility
     from games g
     left join game_invites i on i.game_id = g.id
     where g.created_by is not null
       and (
         g.created_by = $1
         or i.user_id = $1
         or g.visibility = 'public'
         or (
           g.visibility = 'open'
           and exists (
             select 1 from friendships f
             where f.status = 'accepted'
               and ((f.requester_id = $1 and f.addressee_id = g.created_by)
                 or (f.addressee_id = $1 and f.requester_id = g.created_by))
           )
         )
       )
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
  const requestRows = await sql<{ game_id: string; user_id: string; display_name: string; username: string }>(
    `select r.game_id, r.user_id, u.display_name, u.username
     from game_invite_requests r
     join users u on u.id = r.user_id
     join games g on g.id = r.game_id
     where r.game_id = any($1::text[])
       and r.status = 'pending'
       and g.created_by = $2
     order by r.created_at`,
    [ids, userId],
  );
  const myRequestRows = await sql<{ game_id: string; status: "pending" | "approved" | "declined" }>(
    `select game_id, status from game_invite_requests
     where game_id = any($1::text[]) and user_id = $2`,
    [ids, userId],
  );
  const statsRows = await sql<StatsRow>(
    `select s.game_id, s.user_id, u.display_name, s.games_played, s.wins, s.losses, s.ties, s.entered_by_host
     from player_night_stats s
     join users u on u.id = s.user_id
     where s.game_id = any($1::text[])
     order by lower(u.display_name)`,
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
  const requestsByGame = new Map<string, { userId: string; displayName: string; username: string }[]>();
  for (const row of requestRows) {
    const list = requestsByGame.get(row.game_id) ?? [];
    list.push({ userId: row.user_id, displayName: row.display_name, username: row.username });
    requestsByGame.set(row.game_id, list);
  }
  const statsByGame = new Map<string, PlayerNightStats[]>();
  for (const row of statsRows) {
    const list = statsByGame.get(row.game_id) ?? [];
    list.push(mapStats(row));
    statsByGame.set(row.game_id, list);
  }
  return gameRows.map((row) => {
    const playerStats = statsByGame.get(row.id) ?? [];
    return {
      id: row.id,
      title: row.title,
      gameDate: row.game_date,
      gameTime: row.game_time.slice(0, 5),
      hostName: row.host_name,
      locationName: row.location_name,
      address:
        row.created_by === userId || (invitesByGame.get(row.id) ?? []).some((invite) => invite.userId === userId)
          ? row.address
          : "",
      maxPlayers: row.max_players,
      notes: row.notes,
      createdBy: row.created_by,
      endedAt: asIso(row.ended_at),
      visibility: row.visibility === "invite" || row.visibility === "public" ? row.visibility : "open",
      invites: invitesByGame.get(row.id) ?? [],
      inviteRequests: requestsByGame.get(row.id) ?? [],
      myInviteRequest: myRequestRows.find((request) => request.game_id === row.id)?.status ?? null,
      result: resultsByGame.get(row.id) ?? null,
      myStats: playerStats.find((entry) => entry.userId === userId) ?? null,
      playerStats,
    };
  });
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
    `insert into games (id, title, game_date, game_time, host_name, location_name, address, max_players, notes, is_sample, created_by, visibility)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10, $11)`,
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
      input.visibility === "invite" || input.visibility === "public" ? input.visibility : "open",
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

export async function updateOwnedGame(
  userId: string,
  gameId: string,
  input: GameInput,
): Promise<SocialGame | { error: string; status: number }> {
  const existing = await sql<{ id: string; created_by: string; max_players: number | null; title: string }>(
    "select id, created_by, max_players, title from games where id = $1",
    [gameId],
  );
  if (!existing[0]) return { error: "That game night was not found.", status: 404 };
  if (existing[0].created_by !== userId) return { error: "Only the host can edit this game night.", status: 403 };

  const goingRows = await sql<{ count: string | number }>(
    "select count(*) as count from game_invites where game_id = $1 and status = 'going'",
    [gameId],
  );
  const going = Number(goingRows[0]?.count ?? 0);
  const nextMax = input.maxPlayers ?? null;
  if (nextMax && going > nextMax) {
    return {
      error: `This night already has ${going} going. Raise the seat limit or keep it at ${going} or more.`,
      status: 400,
    };
  }

  const updated = await sql<{ id: string }>(
    `update games
     set title = $3, game_date = $4, game_time = $5, host_name = $6, location_name = $7,
         address = $8, max_players = $9, notes = $10, visibility = $11, updated_at = now()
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
      nextMax,
      input.notes ?? "",
      input.visibility === "invite" || input.visibility === "public" ? input.visibility : "open",
    ],
  );
  if (!updated[0]) return { error: "Only the host can edit this game night.", status: 403 };

  const wasFull = Boolean(existing[0].max_players && going >= existing[0].max_players);
  const nowOpen = !nextMax || going < nextMax;
  if (wasFull && nowOpen) {
    await notifyWaitlistSeatOpened(gameId, input.title || existing[0].title, nextMax);
  }

  const game = await getMyGame(userId, gameId);
  if (!game) return { error: "Could not save those changes.", status: 500 };
  return game;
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
    const title = (await sql<{ title: string }>("select title from games where id = $1", [gameId]))[0]?.title ?? "a game night";
    await notifyUserEmail(inviteId, "invite", "Majan Night invite", `You were invited to ${title}. Open Majan Night to RSVP.`);
    await notifyUserPush(inviteId, "invite", "Majan Night invite", `You were invited to ${title}.`, `/?game=${gameId}`);
  }
  return getMyGame(userId, gameId);
}

export async function rsvpToGame(
  userId: string,
  gameId: string,
  status: RsvpStatus,
): Promise<SocialGame | { error: string; status: number }> {
  if (!(await canSeeGame(userId, gameId))) return { error: "You cannot see that game night.", status: 404 };
  const game = await getMyGame(userId, gameId);
  if (!game) return { error: "That game night is not on your schedule.", status: 404 };
  if (gameIsOver(game)) return { error: "That game night is already over.", status: 400 };

  const invite = game.invites.find((row) => row.userId === userId);
  if (!invite) {
    return { error: "Request an invite before you RSVP.", status: 403 };
  }

  const previousStatus = invite?.status ?? null;

  if (status === "going") {
    const going = await sql<{ count: string | number }>(
      "select count(*) as count from game_invites where game_id = $1 and status = 'going'",
      [gameId],
    );
    const alreadyGoing = previousStatus === "going";
    if (game.maxPlayers && !alreadyGoing && Number(going[0]?.count ?? 0) >= game.maxPlayers) {
      return { error: "This game night is full.", status: 409 };
    }
  }

  await sql(
    `insert into game_invites (game_id, user_id, status) values ($1, $2, $3)
     on conflict (game_id, user_id) do update set status = excluded.status, updated_at = now()`,
    [gameId, userId, status],
  );

  if (previousStatus === "going" && status !== "going") {
    await notifyWaitlistSeatOpened(gameId, game.title, game.maxPlayers);
  }
  const updated = await getMyGame(userId, gameId);
  if (!updated) return { error: "Could not save that RSVP.", status: 500 };
  return updated;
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
  await sql("update games set ended_at = coalesce(ended_at, now()), updated_at = now() where id = $1", [gameId]);
  return getMyGame(userId, gameId);
}

export function gameIsOver(game: Pick<SocialGame, "endedAt" | "result">): boolean {
  return Boolean(game.endedAt || game.result);
}

export async function endOwnedGame(userId: string, gameId: string): Promise<SocialGame | null> {
  const updated = await sql<{ id: string }>(
    `update games
     set ended_at = coalesce(ended_at, now()), updated_at = now()
     where id = $1 and created_by = $2
     returning id`,
    [gameId, userId],
  );
  if (!updated[0]) return null;
  return getMyGame(userId, gameId);
}

async function canLogNightStats(userId: string, gameId: string): Promise<boolean> {
  const rows = await sql<{ created_by: string; status: string | null }>(
    `select g.created_by, i.status
     from games g
     left join game_invites i on i.game_id = g.id and i.user_id = $2
     where g.id = $1`,
    [gameId, userId],
  );
  const row = rows[0];
  if (!row) return false;
  return row.created_by === userId || row.status === "going";
}

export async function saveMyNightStats(
  userId: string,
  gameId: string,
  input: PlayerStatsInput,
  targetUserId = userId,
  clear = false,
): Promise<SocialGame | { error: string; status: number }> {
  const game = await getMyGame(userId, gameId);
  if (!game) return { error: "That game night is not on your schedule.", status: 404 };
  if (!gameIsOver(game)) return { error: "Log stats after the game night is over.", status: 400 };

  const host = game.createdBy === userId;
  if (targetUserId !== userId && !host) {
    return { error: "Only the host can enter stats for another player.", status: 403 };
  }
  const attended = game.invites.some((invite) => invite.userId === targetUserId && invite.status === "going");
  if (!attended && targetUserId !== game.createdBy) {
    return { error: "Stats can only be entered for people who went.", status: 400 };
  }
  if (targetUserId === userId && !host && !(await canLogNightStats(userId, gameId))) {
    return { error: "Only the host and people who went can log stats.", status: 403 };
  }

  const existing = await sql<{ entered_by_host: boolean }>(
    "select entered_by_host from player_night_stats where game_id = $1 and user_id = $2",
    [gameId, targetUserId],
  );
  if (!host && existing[0]?.entered_by_host) {
    return { error: "The host already recorded your stats for this night.", status: 403 };
  }

  if (clear) {
    if (!host) return { error: "Only the host can clear stats for this night.", status: 403 };
    await sql("delete from player_night_stats where game_id = $1 and user_id = $2", [gameId, targetUserId]);
  } else {
    await sql(
      `insert into player_night_stats (game_id, user_id, games_played, wins, losses, ties, entered_by_host, recorded_by, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (game_id, user_id) do update set
         games_played = excluded.games_played,
         wins = excluded.wins,
         losses = excluded.losses,
         ties = excluded.ties,
         entered_by_host = excluded.entered_by_host,
         recorded_by = excluded.recorded_by,
         updated_at = now()`,
      [gameId, targetUserId, input.gamesPlayed, input.wins, input.losses, input.ties, host, userId],
    );
  }
  const updated = await getMyGame(userId, gameId);
  if (!updated) return { error: "Could not save those stats.", status: 500 };
  return updated;
}

async function notifyWaitlistSeatOpened(gameId: string, title: string, maxPlayers: number | null): Promise<void> {
  const going = await sql<{ count: string | number }>(
    "select count(*) as count from game_invites where game_id = $1 and status = 'going'",
    [gameId],
  );
  if (maxPlayers && Number(going[0]?.count ?? 0) >= maxPlayers) return;
  const waiting = await sql<{ user_id: string }>(
    "select user_id from game_invites where game_id = $1 and status = 'waitlist'",
    [gameId],
  );
  const message = `A spot opened up for ${title} — tap to view or claim a seat`;
  for (const row of waiting) {
    await sql(
      `insert into notifications (id, user_id, game_id, message)
       values ($1, $2, $3, $4)`,
      [randomUUID(), row.user_id, gameId, message],
    );
    await notifyUserEmail(row.user_id, "waitlist", "A Majan Night seat opened", message);
    await notifyUserPush(row.user_id, "waitlist", "A seat opened", message, `/?game=${gameId}`);
  }
}

export async function listNotifications(userId: string): Promise<AppNotification[]> {
  const rows = await sql<{ id: string; game_id: string; message: string; created_at: string | Date }>(
    `select id, game_id, message, created_at
     from notifications
     where user_id = $1 and dismissed_at is null
     order by created_at desc
     limit 20`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    gameId: row.game_id,
    message: row.message,
    createdAt: typeof row.created_at === "string" ? row.created_at : row.created_at.toISOString(),
  }));
}

export async function dismissNotification(userId: string, notificationId: string): Promise<boolean> {
  const updated = await sql<{ id: string }>(
    `update notifications
     set dismissed_at = now()
     where id = $1 and user_id = $2 and dismissed_at is null
     returning id`,
    [notificationId, userId],
  );
  return Boolean(updated[0]);
}

export async function requestGameInvite(userId: string, gameId: string): Promise<SocialGame | { error: string; status: number }> {
  const game = await getMyGame(userId, gameId);
  if (!game) return { error: "That game night is not available.", status: 404 };
  if (game.createdBy === userId) return { error: "You already host this game night.", status: 400 };
  if (game.invites.some((invite) => invite.userId === userId)) {
    return { error: "You are already on this game night.", status: 400 };
  }
  if (game.visibility !== "public") return { error: "This game night is not on the public billboard.", status: 403 };
  if (gameIsOver(game)) return { error: "That game night is already over.", status: 400 };
  await sql(
    `insert into game_invite_requests (game_id, user_id, status)
     values ($1, $2, 'pending')
     on conflict (game_id, user_id) do update set status = 'pending', updated_at = now()`,
    [gameId, userId],
  );
  await notifyUserEmail(
    game.createdBy,
    "invite",
    "Majan Night invite request",
    `Someone asked to join ${game.title}. Open Majan Night to approve or decline.`,
  );
  await notifyUserPush(
    game.createdBy,
    "invite",
    "Invite request",
    `Someone asked to join ${game.title}.`,
    `/?game=${gameId}`,
  );
  const updated = await getMyGame(userId, gameId);
  if (!updated) return { error: "Could not send that invite request.", status: 500 };
  return updated;
}

export async function respondGameInviteRequest(
  hostId: string,
  gameId: string,
  requesterId: string,
  action: "approve" | "decline",
): Promise<SocialGame | { error: string; status: number }> {
  const owned = await sql<{ id: string }>("select id from games where id = $1 and created_by = $2", [gameId, hostId]);
  if (!owned[0]) return { error: "Only the host can answer invite requests.", status: 403 };
  const pending = await sql<{ user_id: string }>(
    "select user_id from game_invite_requests where game_id = $1 and user_id = $2 and status = 'pending'",
    [gameId, requesterId],
  );
  if (!pending[0]) return { error: "That invite request is gone.", status: 404 };
  if (action === "decline") {
    await sql(
      "update game_invite_requests set status = 'declined', updated_at = now() where game_id = $1 and user_id = $2",
      [gameId, requesterId],
    );
  } else {
    await sql(
      "update game_invite_requests set status = 'approved', updated_at = now() where game_id = $1 and user_id = $2",
      [gameId, requesterId],
    );
    await sql(
      `insert into game_invites (game_id, user_id, status) values ($1, $2, 'invited')
       on conflict (game_id, user_id) do nothing`,
      [gameId, requesterId],
    );
  }
  const title = (await sql<{ title: string }>("select title from games where id = $1", [gameId]))[0]?.title ?? "a game night";
  await notifyUserEmail(
    requesterId,
    "invite",
    action === "approve" ? "Invite request approved" : "Invite request declined",
    action === "approve"
      ? `Your request to join ${title} was approved. Open Majan Night to RSVP.`
      : `Your request to join ${title} was declined.`,
  );
  await notifyUserPush(
    requesterId,
    "invite",
    action === "approve" ? "Invite request approved" : "Invite request declined",
    action === "approve" ? `Your request to join ${title} was approved.` : `Your request to join ${title} was declined.`,
    `/?game=${gameId}`,
  );
  const updated = await getMyGame(hostId, gameId);
  if (!updated) return { error: "Could not update that invite request.", status: 500 };
  return updated;
}

function gameIsFinished(game: SocialGame): boolean {
  return Boolean(game.endedAt || game.result);
}

function winRateValue(wins: number, gamesPlayed: number): number {
  return gamesPlayed > 0 ? wins / gamesPlayed : 0;
}

export async function getFriendsLeaderboard(user: AuthUser): Promise<FriendsLeaderboard> {
  const [friends, games] = await Promise.all([listFriends(user.id), listMyGames(user.id)]);
  const finished = games.filter(gameIsFinished);
  const players = [
    {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      accent: user.accent,
    },
    ...friends,
  ];
  const totals = new Map(
    players.map((player) => [
      player.id,
      { wins: 0, losses: 0, ties: 0, gamesPlayed: 0, nightsWon: 0 },
    ]),
  );

  for (const game of finished) {
    for (const entry of game.playerStats) {
      const row = totals.get(entry.userId);
      if (!row) continue;
      row.wins += entry.wins;
      row.losses += entry.losses;
      row.ties += entry.ties;
      row.gamesPlayed += entry.gamesPlayed;
    }
    const winnerIds = new Set(
      (game.result?.winners ?? []).map((winner) => winner.friendId).filter((id): id is string => Boolean(id)),
    );
    for (const winnerId of winnerIds) {
      const row = totals.get(winnerId);
      if (row) row.nightsWon += 1;
    }
  }

  const ranked = players
    .map((player) => {
      const row = totals.get(player.id) ?? { wins: 0, losses: 0, ties: 0, gamesPlayed: 0, nightsWon: 0 };
      return {
        userId: player.id,
        username: player.username,
        displayName: player.displayName,
        accent: player.accent,
        wins: row.wins,
        losses: row.losses,
        ties: row.ties,
        gamesPlayed: row.gamesPlayed,
        winRate: row.gamesPlayed > 0 ? Math.round((row.wins / row.gamesPlayed) * 1000) / 10 : null,
        nightsWon: row.nightsWon,
        isYou: player.id === user.id,
      };
    })
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.nightsWon !== a.nightsWon) return b.nightsWon - a.nightsWon;
      const rateDiff = winRateValue(b.wins, b.gamesPlayed) - winRateValue(a.wins, a.gamesPlayed);
      if (rateDiff !== 0) return rateDiff;
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      return a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base" });
    })
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  const hasRecordedGames = ranked.some(
    (entry) => entry.gamesPlayed > 0 || entry.wins > 0 || entry.losses > 0 || entry.ties > 0 || entry.nightsWon > 0,
  );

  return {
    entries: ranked satisfies FriendsLeaderboardEntry[],
    friendCount: friends.length,
    hasRecordedGames,
  };
}

export async function getPersonalStats(userId: string): Promise<PersonalStats> {
  const attended = await sql<{ count: string | number }>(
    `select count(*) as count
     from games g
     left join game_invites i on i.game_id = g.id and i.user_id = $1
     where (g.ended_at is not null or exists (select 1 from results r where r.game_id = g.id))
       and (g.created_by = $1 or i.status = 'going')`,
    [userId],
  );
  const totals = await sql<{
    nights_logged: string | number;
    games_played: string | number | null;
    wins: string | number | null;
    losses: string | number | null;
    ties: string | number | null;
  }>(
    `select count(*) as nights_logged,
            coalesce(sum(games_played), 0) as games_played,
            coalesce(sum(wins), 0) as wins,
            coalesce(sum(losses), 0) as losses,
            coalesce(sum(ties), 0) as ties
     from player_night_stats
     where user_id = $1`,
    [userId],
  );
  const gamesPlayed = Number(totals[0]?.games_played ?? 0);
  const wins = Number(totals[0]?.wins ?? 0);
  return {
    nightsAttended: Number(attended[0]?.count ?? 0),
    nightsLogged: Number(totals[0]?.nights_logged ?? 0),
    gamesPlayed,
    wins,
    losses: Number(totals[0]?.losses ?? 0),
    ties: Number(totals[0]?.ties ?? 0),
    winPercent: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0,
  };
}

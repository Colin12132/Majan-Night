import type { GameInput, PlayerStatsInput, ResultInput, RsvpStatus, ScoreLine, Winner } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function parseGameInput(body: unknown): GameInput | string {
  if (!body || typeof body !== "object") return "Please fill in the game details.";
  const data = body as Record<string, unknown>;
  const gameDate = cleanText(data.gameDate, 10);
  const gameTime = cleanText(data.gameTime, 5);
  const hostName = cleanText(data.hostName, 80);
  const locationName = cleanText(data.locationName, 120);
  const address = cleanText(data.address, 200);
  const notes = cleanMultiline(data.notes, 1000);
  const title = cleanText(data.title, 80) || "Majan Night";

  if (!DATE_RE.test(gameDate)) return "Please pick a date.";
  if (!TIME_RE.test(gameTime)) return "Please pick a time.";
  if (!hostName) return "Please add a host name.";
  if (!locationName) return "Please add a location.";

  let maxPlayers: number | null = null;
  if (data.maxPlayers !== undefined && data.maxPlayers !== null && data.maxPlayers !== "") {
    const n = Number(data.maxPlayers);
    if (!Number.isInteger(n) || n < 2 || n > 16) return "Seats should be between 2 and 16.";
    maxPlayers = n;
  }

  const visibility = data.visibility === "invite" || data.visibility === "public" ? data.visibility : "open";

  return { title, gameDate, gameTime, hostName, locationName, address, maxPlayers, notes, visibility };
}

export function parseFriendName(body: unknown): string | { error: string } {
  if (!body || typeof body !== "object") return { error: "Please enter a name." };
  const name = cleanText((body as Record<string, unknown>).name, 80);
  if (!name) return { error: "Please enter a name." };
  return name;
}

export function parseRsvpStatus(body: unknown): RsvpStatus | { error: string } {
  if (!body || typeof body !== "object") return { error: "Please choose Going, Maybe, or Can't Make It." };
  const status = (body as Record<string, unknown>).status;
  if (status === "going" || status === "maybe" || status === "cant" || status === "waitlist") return status;
  return { error: "Please choose Going, Maybe, Waiting room, or Can't Make It." };
}

function parseWinners(value: unknown): Winner[] | string {
  if (!Array.isArray(value) || value.length === 0) return "Please pick at least one winner.";
  if (value.length > 16) return "That's more winners than we can record.";
  const winners: Winner[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return "Winner details look incomplete.";
    const row = item as Record<string, unknown>;
    const name = cleanText(row.name, 80);
    if (!name) return "Each winner needs a name.";
    const friendId = typeof row.friendId === "string" && row.friendId.trim() ? row.friendId.trim() : null;
    winners.push({ friendId, name });
  }
  return winners;
}

function parseScores(value: unknown): ScoreLine[] | null | string {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) return "Scores should be a list.";
  if (value.length === 0) return null;
  if (value.length > 16) return "That's more score lines than we can record.";
  const scores: ScoreLine[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return "Score details look incomplete.";
    const row = item as Record<string, unknown>;
    const name = cleanText(row.name, 80);
    if (!name) continue;
    let points: number | null = null;
    if (row.points !== undefined && row.points !== null && row.points !== "") {
      const n = Number(row.points);
      if (!Number.isFinite(n) || n < -9999 || n > 99999) return "Please use reasonable score numbers.";
      points = Math.round(n);
    }
    const friendId = typeof row.friendId === "string" && row.friendId.trim() ? row.friendId.trim() : null;
    scores.push({ friendId, name, points });
  }
  return scores.length ? scores : null;
}

export function parseResultInput(body: unknown): ResultInput | string {
  if (!body || typeof body !== "object") return "Please fill in the result.";
  const data = body as Record<string, unknown>;
  const winnerKind = data.winnerKind === "team" ? "team" : data.winnerKind === "individual" ? "individual" : null;
  if (!winnerKind) return "Choose individual winners or a winning team.";
  const winners = parseWinners(data.winners);
  if (typeof winners === "string") return winners;
  const scores = parseScores(data.scores);
  if (typeof scores === "string") return scores;
  const teamName = cleanText(data.teamName, 80);
  if (winnerKind === "team" && !teamName) return "Please name the winning team.";
  return {
    winnerKind,
    teamName,
    winners,
    scores,
    notes: cleanMultiline(data.notes, 1000),
  };
}

function parseCount(value: unknown, label: string): number | string {
  if (value === undefined || value === null || value === "") return 0;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 999) return `${label} must be a whole number from 0 to 999.`;
  return n;
}

export function parsePlayerStatsInput(body: unknown): PlayerStatsInput | string {
  if (!body || typeof body !== "object") return "Please fill in your game stats.";
  const data = body as Record<string, unknown>;
  const wins = parseCount(data.wins, "Wins");
  const losses = parseCount(data.losses, "Losses");
  const ties = parseCount(data.ties, "Ties");
  if (typeof wins === "string") return wins;
  if (typeof losses === "string") return losses;
  if (typeof ties === "string") return ties;
  const recorded = wins + losses + ties;
  let gamesPlayed = parseCount(data.gamesPlayed, "Games played");
  if (typeof gamesPlayed === "string") return gamesPlayed;
  if (data.gamesPlayed === undefined || data.gamesPlayed === null || data.gamesPlayed === "" || gamesPlayed === 0) {
    gamesPlayed = recorded;
  }
  if (recorded > gamesPlayed) return "Wins, losses, and ties cannot be more than games played.";
  return { gamesPlayed, wins, losses, ties };
}

export function mapsUrl(address: string, locationName: string): string | null {
  const query = [locationName, address].filter(Boolean).join(", ").trim();
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

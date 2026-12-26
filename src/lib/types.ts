export type RsvpStatus = "going" | "maybe" | "cant";
export type WinnerKind = "individual" | "team";

export type Friend = {
  id: string;
  name: string;
  accent: string;
  isSample: boolean;
};

export type Rsvp = {
  friendId: string;
  name: string;
  accent: string;
  status: RsvpStatus;
};

export type Winner = {
  friendId: string | null;
  name: string;
};

export type ScoreLine = {
  friendId: string | null;
  name: string;
  points: number | null;
};

export type GameResult = {
  winnerKind: WinnerKind;
  teamName: string;
  winners: Winner[];
  scores: ScoreLine[] | null;
  notes: string;
  recordedAt: string;
};

export type Game = {
  id: string;
  title: string;
  gameDate: string;
  gameTime: string;
  hostName: string;
  locationName: string;
  address: string;
  maxPlayers: number | null;
  notes: string;
  isSample: boolean;
  rsvps: Rsvp[];
  result: GameResult | null;
};

export type LeaderboardRow = {
  friendId: string;
  name: string;
  accent: string;
  wins: number;
  gamesAttended: number;
  gamesMaybe: number;
};

export type AppState = {
  friends: Friend[];
  games: Game[];
  leaderboard: LeaderboardRow[];
  hasSampleData: boolean;
};

export type GameInput = {
  title?: string;
  gameDate: string;
  gameTime: string;
  hostName: string;
  locationName: string;
  address?: string;
  maxPlayers?: number | null;
  notes?: string;
};

export type ResultInput = {
  winnerKind: WinnerKind;
  teamName?: string;
  winners: Winner[];
  scores?: ScoreLine[] | null;
  notes?: string;
};

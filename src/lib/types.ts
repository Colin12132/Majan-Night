export type RsvpStatus = "going" | "maybe" | "cant" | "waitlist";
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

export type GameVisibility = "public" | "open" | "invite";

export type GameInput = {
  title?: string;
  gameDate: string;
  gameTime: string;
  hostName: string;
  locationName: string;
  address?: string;
  maxPlayers?: number | null;
  notes?: string;
  visibility?: GameVisibility;
};

export type ResultInput = {
  winnerKind: WinnerKind;
  teamName?: string;
  winners: Winner[];
  scores?: ScoreLine[] | null;
  notes?: string;
};

export type PlayerNightStats = {
  userId: string;
  displayName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  enteredByHost: boolean;
};

export type PlayerStatsInput = {
  gamesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
};

export type PersonalStats = {
  nightsAttended: number;
  nightsLogged: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  winPercent: number;
};

export type FriendsLeaderboardEntry = {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  accent: string;
  wins: number;
  losses: number;
  ties: number;
  gamesPlayed: number;
  winRate: number | null;
  nightsWon: number;
  isYou: boolean;
};

export type FriendsLeaderboard = {
  entries: FriendsLeaderboardEntry[];
  friendCount: number;
  hasRecordedGames: boolean;
};

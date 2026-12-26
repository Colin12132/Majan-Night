export type User = {
  id: string;
  username: string;
  displayName: string;
  accent: string;
  email?: string | null;
};

export type FriendRequest = {
  id: string;
  direction: "incoming" | "outgoing";
  user: User;
};

export type Invite = {
  userId: string;
  username: string;
  displayName: string;
  accent: string;
  status: "invited" | "going" | "maybe" | "cant" | "waitlist";
};

export type PlayerNightStats = {
  userId: string;
  displayName: string;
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
  createdBy: string;
  endedAt: string | null;
  visibility: "public" | "open" | "invite";
  invites: Invite[];
  result: {
    winnerKind: "individual" | "team";
    teamName: string;
    winners: { friendId: string | null; name: string }[];
    notes: string;
  } | null;
  myStats: PlayerNightStats | null;
  playerStats: PlayerNightStats[];
};

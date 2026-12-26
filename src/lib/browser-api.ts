export type User = {
  id: string;
  username: string;
  displayName: string;
  accent: string;
  email?: string | null;
  emailNotificationsEnabled?: boolean;
  emailWaitlistAlerts?: boolean;
  emailInviteUpdates?: boolean;
  emailFriendRequests?: boolean;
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
  enteredByHost?: boolean;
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

export type AppNotification = {
  id: string;
  gameId: string;
  message: string;
  createdAt: string;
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
  inviteRequests: { userId: string; displayName: string; username: string }[];
  myInviteRequest: "pending" | "approved" | "declined" | null;
  result: {
    winnerKind: "individual" | "team";
    teamName: string;
    winners: { friendId: string | null; name: string }[];
    notes: string;
  } | null;
  myStats: PlayerNightStats | null;
  playerStats: PlayerNightStats[];
};

async function request<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export const browserApi = {
  register: (username: string, displayName: string, password: string, email: string) =>
    request<{ token: string; user: User }>("/api/auth/register", null, {
      method: "POST",
      body: JSON.stringify({ username, displayName, password, email }),
    }),
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", null, {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: (token: string) => request<{ user: User }>("/api/auth/me", token),
  logout: (token: string) => request<{ ok: boolean }>("/api/auth/logout", token, { method: "POST" }),
  emailStatus: () => request<{ emailConfigured: boolean }>("/api/auth/email-status", null),
  forgotUsername: (email: string) =>
    request<{ ok: boolean; message: string; emailConfigured: boolean }>("/api/auth/forgot-username", null, {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  forgotPassword: (account: string) =>
    request<{ ok: boolean; message: string; emailConfigured: boolean }>("/api/auth/forgot-password", null, {
      method: "POST",
      body: JSON.stringify({ account }),
    }),
  resetPassword: (token: string, password: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/reset-password", null, {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),
  saveEmail: (token: string, email: string) =>
    request<{ user: User }>("/api/me/email", token, { method: "POST", body: JSON.stringify({ email }) }),
  changePassword: (token: string, currentPassword: string, password: string) =>
    request<{ ok: boolean }>("/api/me/password", token, {
      method: "POST",
      body: JSON.stringify({ currentPassword, password }),
    }),
  emailPreferences: (token: string) =>
    request<{ user: User; emailConfigured: boolean }>("/api/me/email-preferences", token),
  saveEmailPreferences: (
    token: string,
    prefs: {
      emailNotificationsEnabled?: boolean;
      emailWaitlistAlerts?: boolean;
      emailInviteUpdates?: boolean;
      emailFriendRequests?: boolean;
    },
  ) =>
    request<{ user: User; emailConfigured: boolean }>("/api/me/email-preferences", token, {
      method: "POST",
      body: JSON.stringify(prefs),
    }),
  games: (token: string) => request<{ games: Game[] }>("/api/me/games", token),
  stats: (token: string) => request<{ stats: PersonalStats }>("/api/me/stats", token),
  leaderboard: (token: string) => request<{ leaderboard: FriendsLeaderboard }>("/api/me/leaderboard", token),
  notifications: (token: string) => request<{ notifications: AppNotification[] }>("/api/me/notifications", token),
  dismissNotification: (token: string, id: string) =>
    request<{ ok: boolean }>(`/api/me/notifications/${id}`, token, { method: "POST" }),
  createGame: (token: string, body: Record<string, unknown>) =>
    request<Game>("/api/me/games", token, { method: "POST", body: JSON.stringify(body) }),
  updateGame: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}`, token, { method: "PATCH", body: JSON.stringify(body) }),
  rsvp: (token: string, gameId: string, status: string) =>
    request<Game>(`/api/me/games/${gameId}/rsvp`, token, { method: "POST", body: JSON.stringify({ status }) }),
  saveResult: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}/result`, token, { method: "POST", body: JSON.stringify(body) }),
  endGame: (token: string, gameId: string) =>
    request<Game>(`/api/me/games/${gameId}/end`, token, { method: "POST" }),
  requestInvite: (token: string, gameId: string) =>
    request<Game>(`/api/me/games/${gameId}/request`, token, { method: "POST" }),
  respondInviteRequest: (token: string, gameId: string, userId: string, action: "approve" | "decline") =>
    request<Game>(`/api/me/games/${gameId}/requests/${userId}`, token, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  saveStats: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}/stats`, token, { method: "POST", body: JSON.stringify(body) }),
  vapidKey: () => request<{ publicKey: string }>("/api/push/vapid", null),
  subscribePush: (token: string, subscription: Record<string, unknown>) =>
    request<{ ok: boolean }>("/api/me/push/subscribe", token, { method: "POST", body: JSON.stringify(subscription) }),
  unsubscribePush: (token: string, endpoint: string) =>
    request<{ ok: boolean }>("/api/me/push/unsubscribe", token, { method: "POST", body: JSON.stringify({ endpoint }) }),
  testPush: (token: string) => request<{ ok: boolean; sent: number }>("/api/me/push/test", token, { method: "POST" }),
  pushPreferences: (token: string) =>
    request<{
      pushNotificationsEnabled: boolean;
      pushWaitlistAlerts: boolean;
      pushInviteUpdates: boolean;
      pushFriendRequests: boolean;
    }>("/api/me/push-preferences", token),
  savePushPreferences: (
    token: string,
    prefs: {
      pushNotificationsEnabled?: boolean;
      pushWaitlistAlerts?: boolean;
      pushInviteUpdates?: boolean;
      pushFriendRequests?: boolean;
    },
  ) =>
    request<{
      pushNotificationsEnabled: boolean;
      pushWaitlistAlerts: boolean;
      pushInviteUpdates: boolean;
      pushFriendRequests: boolean;
    }>("/api/me/push-preferences", token, { method: "POST", body: JSON.stringify(prefs) }),
  friends: (token: string) => request<{ friends: User[]; requests: FriendRequest[] }>("/api/me/friends", token),
  requestFriend: (token: string, username: string) =>
    request<{ ok: boolean }>("/api/me/friends/request", token, { method: "POST", body: JSON.stringify({ username }) }),
  respondFriend: (token: string, id: string, action: "accept" | "decline") =>
    request<{ ok: boolean }>(`/api/me/friends/${id}`, token, { method: "POST", body: JSON.stringify({ action }) }),
  searchUsers: (token: string, q: string) =>
    request<{ users: User[] }>(`/api/me/users?q=${encodeURIComponent(q)}`, token),
};

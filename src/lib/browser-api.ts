export type User = {
  id: string;
  username: string;
  displayName: string;
  accent: string;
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
  status: "invited" | "going" | "maybe" | "cant";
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
  invites: Invite[];
  result: {
    winnerKind: "individual" | "team";
    teamName: string;
    winners: { friendId: string | null; name: string }[];
    notes: string;
  } | null;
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
  register: (username: string, displayName: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/register", null, {
      method: "POST",
      body: JSON.stringify({ username, displayName, password }),
    }),
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", null, {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: (token: string) => request<{ user: User }>("/api/auth/me", token),
  logout: (token: string) => request<{ ok: boolean }>("/api/auth/logout", token, { method: "POST" }),
  games: (token: string) => request<{ games: Game[] }>("/api/me/games", token),
  createGame: (token: string, body: Record<string, unknown>) =>
    request<Game>("/api/me/games", token, { method: "POST", body: JSON.stringify(body) }),
  rsvp: (token: string, gameId: string, status: string) =>
    request<Game>(`/api/me/games/${gameId}/rsvp`, token, { method: "POST", body: JSON.stringify({ status }) }),
  saveResult: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}/result`, token, { method: "POST", body: JSON.stringify(body) }),
  friends: (token: string) => request<{ friends: User[]; requests: FriendRequest[] }>("/api/me/friends", token),
  requestFriend: (token: string, username: string) =>
    request<{ ok: boolean }>("/api/me/friends/request", token, { method: "POST", body: JSON.stringify({ username }) }),
  respondFriend: (token: string, id: string, action: "accept" | "decline") =>
    request<{ ok: boolean }>(`/api/me/friends/${id}`, token, { method: "POST", body: JSON.stringify({ action }) }),
  searchUsers: (token: string, q: string) =>
    request<{ users: User[] }>(`/api/me/users?q=${encodeURIComponent(q)}`, token),
};

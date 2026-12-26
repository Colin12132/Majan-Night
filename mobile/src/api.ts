import type { FriendRequest, Game, PersonalStats, User } from "./types";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:3000";

async function request<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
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

export const api = {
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
  games: (token: string) => request<{ games: Game[] }>("/api/me/games", token),
  stats: (token: string) => request<{ stats: PersonalStats }>("/api/me/stats", token),
  createGame: (token: string, body: Record<string, unknown>) =>
    request<Game>("/api/me/games", token, { method: "POST", body: JSON.stringify(body) }),
  updateGame: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}`, token, { method: "PATCH", body: JSON.stringify(body) }),
  rsvp: (token: string, gameId: string, status: string) =>
    request<Game>(`/api/me/games/${gameId}/rsvp`, token, { method: "POST", body: JSON.stringify({ status }) }),
  invite: (token: string, gameId: string, inviteUserIds: string[]) =>
    request<Game>(`/api/me/games/${gameId}/invite`, token, { method: "POST", body: JSON.stringify({ inviteUserIds }) }),
  saveResult: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}/result`, token, { method: "POST", body: JSON.stringify(body) }),
  endGame: (token: string, gameId: string) =>
    request<Game>(`/api/me/games/${gameId}/end`, token, { method: "POST" }),
  saveStats: (token: string, gameId: string, body: Record<string, unknown>) =>
    request<Game>(`/api/me/games/${gameId}/stats`, token, { method: "POST", body: JSON.stringify(body) }),
  friends: (token: string) => request<{ friends: User[]; requests: FriendRequest[] }>("/api/me/friends", token),
  requestFriend: (token: string, username: string) =>
    request<{ ok: boolean }>("/api/me/friends/request", token, { method: "POST", body: JSON.stringify({ username }) }),
  respondFriend: (token: string, id: string, action: "accept" | "decline") =>
    request<{ ok: boolean }>(`/api/me/friends/${id}`, token, { method: "POST", body: JSON.stringify({ action }) }),
  searchUsers: (token: string, q: string) =>
    request<{ users: User[] }>(`/api/me/users?q=${encodeURIComponent(q)}`, token),
};

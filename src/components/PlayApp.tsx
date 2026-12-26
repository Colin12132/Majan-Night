"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  browserApi,
  type FriendRequest,
  type Game,
  type User,
} from "@/lib/browser-api";

type Tab = "games" | "friends" | "account";
type AuthMode = "login" | "register";

const TOKEN_KEY = "majan-night-token";

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function PlayApp() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("games");
  const [games, setGames] = useState<Game[]>([]);
  const [friends, setFriends] = useState<User[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [error, setError] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [friendQuery, setFriendQuery] = useState("");
  const [searchHits, setSearchHits] = useState<User[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("Majan Night");
  const [gameDate, setGameDate] = useState(todayIso);
  const [gameTime, setGameTime] = useState("19:00");
  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [inviteIds, setInviteIds] = useState<string[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [winnerId, setWinnerId] = useState("");

  async function refresh(nextToken = token) {
    if (!nextToken) return;
    const [gameData, friendData] = await Promise.all([
      browserApi.games(nextToken),
      browserApi.friends(nextToken),
    ]);
    setGames(gameData.games);
    setFriends(friendData.friends);
    setRequests(friendData.requests);
    setSelectedGame((current) =>
      current ? (gameData.games.find((game) => game.id === current.id) ?? current) : null,
    );
  }

  useEffect(() => {
    (async () => {
      try {
        const stored = localStorage.getItem(TOKEN_KEY);
        if (!stored) return;
        const me = await browserApi.me(stored);
        setToken(stored);
        setUser(me.user);
        await refresh(stored);
      } catch {
        localStorage.removeItem(TOKEN_KEY);
      } finally {
        setBooting(false);
      }
    })();
    // Load the saved session once on first paint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upcoming = useMemo(() => games.filter((game) => !game.result), [games]);
  const history = useMemo(() => games.filter((game) => game.result), [games]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const result =
        authMode === "register"
          ? await browserApi.register(username, displayName, password)
          : await browserApi.login(username, password);
      localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setUser(result.user);
      setPassword("");
      await refresh(result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    }
  }

  async function signOut() {
    if (token) await browserApi.logout(token).catch(() => undefined);
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setGames([]);
    setFriends([]);
    setRequests([]);
    setSelectedGame(null);
    setTab("games");
    setUsername("");
    setDisplayName("");
    setPassword("");
    setFriendQuery("");
    setSearchHits([]);
    setError("");
    setCreating(false);
  }

  if (booting) {
    return (
      <main className="app-main">
        <p className="text-muted">Loading Majan Night…</p>
      </main>
    );
  }

  if (!user || !token) {
    return (
      <main className="app-main">
        <p className="text-sm font-extrabold tracking-[0.16em] text-gold-deep uppercase">Your table, your friends</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-4xl text-jade-deep">Majan Night</h1>
        <p className="mt-3 text-muted">Create an account, add friends, and invite them to the games you host.</p>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-[#efe6d4] p-1">
          <button
            type="button"
            className={`min-h-11 rounded-xl font-extrabold ${authMode === "login" ? "bg-white" : ""}`}
            onClick={() => setAuthMode("login")}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`min-h-11 rounded-xl font-extrabold ${authMode === "register" ? "bg-white" : ""}`}
            onClick={() => setAuthMode("register")}
          >
            Create account
          </button>
        </div>
        <form className="mt-4 grid gap-3" onSubmit={submitAuth}>
          <label className="field">
            <span>Username</span>
            <input autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} />
          </label>
          {authMode === "register" ? (
            <label className="field">
              <span>Name friends will see</span>
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </label>
          ) : null}
          <label className="field">
            <span>Password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error ? <p className="font-extrabold text-[#8a4b3a]">{error}</p> : null}
          <button className="primary-btn" type="submit">
            {authMode === "register" ? "Create account" : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <p className="text-sm font-extrabold tracking-[0.16em] text-gold-deep uppercase">Signed in as {user.displayName}</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-4xl text-jade-deep">Majan Night</h1>
        {error ? <p className="mt-3 font-extrabold text-[#8a4b3a]">{error}</p> : null}

        {tab === "games" ? (
          <section className="mt-5">
            <button className="primary-btn w-full" type="button" onClick={() => setCreating((value) => !value)}>
              {creating ? "Close" : "Host a game night"}
            </button>
            {creating ? (
              <form
                className="card mt-3 grid gap-3 p-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setError("");
                  try {
                    await browserApi.createGame(token, {
                      title,
                      gameDate,
                      gameTime,
                      hostName: user.displayName,
                      locationName,
                      address,
                      notes,
                      inviteUserIds: inviteIds,
                    });
                    setCreating(false);
                    setInviteIds([]);
                    setLocationName("");
                    setAddress("");
                    setNotes("");
                    await refresh();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not save that game.");
                  }
                }}
              >
                <label className="field">
                  <span>Title</span>
                  <input value={title} onChange={(event) => setTitle(event.target.value)} />
                </label>
                <label className="field">
                  <span>Date</span>
                  <input type="date" value={gameDate} onChange={(event) => setGameDate(event.target.value)} />
                </label>
                <label className="field">
                  <span>Time</span>
                  <input type="time" value={gameTime} onChange={(event) => setGameTime(event.target.value)} />
                </label>
                <label className="field">
                  <span>Location</span>
                  <input value={locationName} onChange={(event) => setLocationName(event.target.value)} />
                </label>
                <label className="field">
                  <span>Address</span>
                  <input value={address} onChange={(event) => setAddress(event.target.value)} />
                </label>
                <label className="field">
                  <span>Notes</span>
                  <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
                </label>
                <p className="font-extrabold text-jade-deep">Invite friends</p>
                {friends.length === 0 ? <p className="text-muted">Add a friend first, then invite them here.</p> : null}
                {friends.map((friend) => {
                  const selected = inviteIds.includes(friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      className={`flex min-h-14 items-center justify-between rounded-2xl border px-3 text-left ${
                        selected ? "border-jade bg-jade-soft" : "border-line bg-paper"
                      }`}
                      onClick={() =>
                        setInviteIds((current) =>
                          current.includes(friend.id)
                            ? current.filter((id) => id !== friend.id)
                            : [...current, friend.id],
                        )
                      }
                    >
                      <span className="font-extrabold">{friend.displayName}</span>
                      <span className="text-muted">@{friend.username}</span>
                    </button>
                  );
                })}
                <button className="primary-btn" type="submit">
                  Save and send invites
                </button>
              </form>
            ) : null}

            <h2 className="mt-6 text-xl font-bold text-jade-deep">Upcoming</h2>
            {upcoming.length === 0 ? (
              <p className="mt-2 text-muted">No upcoming games yet. Host one and invite friends.</p>
            ) : null}
            <div className="mt-3 grid gap-3">
              {upcoming.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  className="card p-4 text-left"
                  onClick={() => {
                    setSelectedGame(game);
                    setWinnerId(game.invites.find((invite) => invite.status === "going")?.userId ?? user.id);
                  }}
                >
                  <p className="text-lg font-bold text-jade-deep">{game.title}</p>
                  <p className="text-muted">
                    {game.gameDate} · {game.gameTime}
                  </p>
                  <p>
                    {game.hostName} at {game.locationName}
                  </p>
                  <p className="font-extrabold text-jade">
                    {game.invites.filter((invite) => invite.status === "going").length} going · {game.invites.length} invited
                  </p>
                </button>
              ))}
            </div>

            {selectedGame && !selectedGame.result ? (
              <section className="card mt-4 grid gap-2 p-4">
                <p className="text-lg font-bold text-jade-deep">{selectedGame.title}</p>
                <p className="text-muted">
                  {selectedGame.gameDate} · {selectedGame.gameTime}
                </p>
                <p>
                  {selectedGame.locationName}
                  {selectedGame.address ? ` · ${selectedGame.address}` : ""}
                </p>
                {selectedGame.notes ? <p className="text-muted">{selectedGame.notes}</p> : null}
                <div className="rsvp-row mt-2">
                  {(["going", "maybe", "cant"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className="soft-btn"
                      onClick={async () => {
                        const updated = await browserApi.rsvp(token, selectedGame.id, status);
                        setSelectedGame(updated);
                        await refresh();
                      }}
                    >
                      {status === "cant" ? "Can't" : status}
                    </button>
                  ))}
                </div>
                {selectedGame.invites.map((invite) => (
                  <p key={invite.userId} className="text-muted">
                    {invite.displayName}: {invite.status}
                  </p>
                ))}
                {selectedGame.createdBy === user.id ? (
                  <form
                    className="mt-2 grid gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const winner =
                        selectedGame.invites.find((invite) => invite.userId === winnerId) ?? {
                          userId: user.id,
                          displayName: user.displayName,
                        };
                      await browserApi.saveResult(token, selectedGame.id, {
                        winnerKind: "individual",
                        winners: [{ friendId: winner.userId, name: winner.displayName }],
                        notes: "Logged from the test app.",
                      });
                      await refresh();
                      setSelectedGame(null);
                    }}
                  >
                    <label className="field">
                      <span>Winner</span>
                      <select value={winnerId} onChange={(event) => setWinnerId(event.target.value)}>
                        {selectedGame.invites.map((invite) => (
                          <option key={invite.userId} value={invite.userId}>
                            {invite.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="primary-btn" type="submit">
                      Log winner
                    </button>
                  </form>
                ) : null}
                <button className="ghost-btn" type="button" onClick={() => setSelectedGame(null)}>
                  Close
                </button>
              </section>
            ) : null}

            <h2 className="mt-6 text-xl font-bold text-jade-deep">History</h2>
            <div className="mt-3 grid gap-3">
              {history.map((game) => (
                <article key={game.id} className="card p-4">
                  <p className="text-lg font-bold text-jade-deep">{game.title}</p>
                  <p className="text-muted">{game.gameDate}</p>
                  <p>
                    {game.result?.winnerKind === "team"
                      ? `${game.result.teamName} won`
                      : `${game.result?.winners.map((winner) => winner.name).join(" & ")} won`}
                  </p>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {tab === "friends" ? (
          <section className="mt-5">
            <label className="field">
              <span>Search username</span>
              <input
                autoCapitalize="none"
                value={friendQuery}
                onChange={async (event) => {
                  const value = event.target.value;
                  setFriendQuery(value);
                  if (value.trim().length < 2) {
                    setSearchHits([]);
                    return;
                  }
                  try {
                    const result = await browserApi.searchUsers(token, value.trim());
                    setSearchHits(result.users);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Search failed.");
                  }
                }}
              />
            </label>
            <div className="mt-3 grid gap-2">
              {searchHits.map((hit) => (
                <div key={hit.id} className="flex min-h-14 items-center justify-between rounded-2xl border border-line bg-paper px-3">
                  <div>
                    <p className="font-extrabold">{hit.displayName}</p>
                    <p className="text-muted">@{hit.username}</p>
                  </div>
                  <button
                    className="soft-btn"
                    type="button"
                    onClick={async () => {
                      try {
                        await browserApi.requestFriend(token, hit.username);
                        setFriendQuery("");
                        setSearchHits([]);
                        await refresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not send request.");
                      }
                    }}
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>

            <h2 className="mt-6 text-xl font-bold text-jade-deep">Requests</h2>
            <div className="mt-3 grid gap-2">
              {requests.map((request) => (
                <div key={request.id} className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-line bg-paper px-3">
                  <div>
                    <p className="font-extrabold">{request.user.displayName}</p>
                    <p className="text-muted">
                      @{request.user.username} · {request.direction}
                    </p>
                  </div>
                  {request.direction === "incoming" ? (
                    <div className="flex gap-2">
                      <button
                        className="soft-btn"
                        type="button"
                        onClick={async () => {
                          await browserApi.respondFriend(token, request.id, "accept");
                          await refresh();
                        }}
                      >
                        Accept
                      </button>
                      <button
                        className="ghost-btn"
                        type="button"
                        onClick={async () => {
                          await browserApi.respondFriend(token, request.id, "decline");
                          await refresh();
                        }}
                      >
                        Decline
                      </button>
                    </div>
                  ) : (
                    <span className="text-muted">Pending</span>
                  )}
                </div>
              ))}
            </div>

            <h2 className="mt-6 text-xl font-bold text-jade-deep">Friends</h2>
            <div className="mt-3 grid gap-2">
              {friends.map((friend) => (
                <div key={friend.id} className="rounded-2xl border border-line bg-paper px-3 py-3">
                  <p className="font-extrabold">{friend.displayName}</p>
                  <p className="text-muted">@{friend.username}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {tab === "account" ? (
          <section className="card mt-5 p-4">
            <p className="text-lg font-bold text-jade-deep">{user.displayName}</p>
            <p className="text-muted">@{user.username}</p>
            <p className="mt-3 text-muted">
              Only you and the friends you invite can see a game you host. Sign out and create a second account on this
              phone to test invites and RSVPs.
            </p>
            <button className="primary-btn mt-4 w-full" type="button" onClick={signOut}>
              Sign out
            </button>
          </section>
        ) : null}

      </main>

      <nav className="bottom-nav" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {(["games", "friends", "account"] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={`nav-btn ${tab === item ? "active" : ""}`}
            onClick={() => setTab(item)}
          >
            {item === "games" ? "Games" : item === "friends" ? "Friends" : "Account"}
          </button>
        ))}
      </nav>
    </div>
  );
}

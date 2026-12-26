"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatLongDate,
  formatShortDate,
  formatTime,
  goingCount,
  isPastGame,
  mapsHref,
  monthLabel,
  todayIso,
} from "@/lib/format";
import type { AppState, Friend, Game, GameInput, ResultInput, RsvpStatus, WinnerKind } from "@/lib/types";

type Tab = "games" | "friends" | "history" | "more";
type GamesView = "list" | "calendar";

const ME_KEY = "majan-night-me";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function emptyGameForm(): GameInput {
  return {
    title: "Majan Night",
    gameDate: todayIso(),
    gameTime: "19:00",
    hostName: "",
    locationName: "",
    address: "",
    maxPlayers: 4,
    notes: "",
  };
}

export function AppShell() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("games");
  const [gamesView, setGamesView] = useState<GamesView>("list");
  const [meId, setMeId] = useState<string>("");
  const [sheet, setSheet] = useState<
    | { type: "game"; game?: Game }
    | { type: "detail"; gameId: string }
    | { type: "result"; gameId: string }
    | { type: "who" }
    | { type: "friend"; friend?: Friend }
    | null
  >(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const next = await api<AppState>("/api/state");
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    setMeId(localStorage.getItem(ME_KEY) ?? "");
    refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load Majan Night."));
  }, [refresh]);

  const me = state?.friends.find((friend) => friend.id === meId) ?? null;

  const upcoming = useMemo(() => {
    if (!state) return [];
    return state.games
      .filter((game) => !game.result)
      .sort((a, b) => `${a.gameDate}${a.gameTime}`.localeCompare(`${b.gameDate}${b.gameTime}`));
  }, [state]);

  const history = useMemo(() => {
    if (!state) return [];
    return state.games
      .filter((game) => game.result)
      .sort((a, b) => `${b.gameDate}${b.gameTime}`.localeCompare(`${a.gameDate}${a.gameTime}`));
  }, [state]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function chooseMe(id: string) {
    setMeId(id);
    localStorage.setItem(ME_KEY, id);
    setSheet(null);
  }

  if (!state) {
    return (
      <main className="app-main">
        <p className="text-lg font-bold text-jade">Setting the table…</p>
        {error ? <p className="mt-3 text-[var(--cant)]">{error}</p> : null}
      </main>
    );
  }

  const detailGame = sheet?.type === "detail" || sheet?.type === "result" ? state.games.find((g) => g.id === sheet.gameId) : null;

  return (
    <div className="app-shell">
      <nav className="bottom-nav" aria-label="Main">
        {(
          [
            ["games", "Games"],
            ["friends", "Friends"],
            ["history", "History"],
            ["more", "More"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`nav-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            <span aria-hidden>{id === "games" ? "🀄️" : id === "friends" ? "♡" : id === "history" ? "★" : "☰"}</span>
            {label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        <header className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold tracking-[0.16em] text-gold-deep uppercase">Game nights with friends</p>
            <h1 className="font-[family-name:var(--font-fraunces)] text-4xl text-jade-deep">Majan Night</h1>
            <p className="mt-1 text-muted">Plan the evening, see who is coming, and keep the winners.</p>
          </div>
          <button className="soft-btn shrink-0" onClick={() => setSheet({ type: "who" })}>
            {me ? me.name.split(" ")[0] : "Who are you?"}
          </button>
        </header>

        {state.hasSampleData ? (
          <div className="card mb-4 px-4 py-3 text-sm text-muted">
            Sample friends and game nights are here so you can look around. Clear them anytime in More.
          </div>
        ) : null}

        {error ? <div className="card mb-4 px-4 py-3 text-[var(--cant)]">{error}</div> : null}

        {tab === "games" ? (
          <GamesTab
            games={upcoming}
            allGames={state.games}
            view={gamesView}
            onView={setGamesView}
            me={me}
            onNeedMe={() => setSheet({ type: "who" })}
            onOpen={(game) => setSheet({ type: "detail", gameId: game.id })}
            onCreate={() => setSheet({ type: "game" })}
            onRsvp={(game, status) => {
              if (!me) {
                setSheet({ type: "who" });
                return;
              }
              void run(async () => {
                await api(`/api/games/${game.id}/rsvp`, {
                  method: "POST",
                  body: JSON.stringify({ friendId: me.id, status }),
                });
              });
            }}
          />
        ) : null}

        {tab === "friends" ? (
          <FriendsTab
            friends={state.friends}
            meId={meId}
            onAdd={() => setSheet({ type: "friend" })}
            onEdit={(friend) => setSheet({ type: "friend", friend })}
            onPick={chooseMe}
          />
        ) : null}

        {tab === "history" ? (
          <HistoryTab
            games={history}
            leaderboard={state.leaderboard}
            onOpen={(game) => setSheet({ type: "detail", gameId: game.id })}
          />
        ) : null}

        {tab === "more" ? (
          <MoreTab
            hasSampleData={state.hasSampleData}
            busy={busy}
            onClear={() => {
              if (!confirm("Clear the sample friends and game nights? Your own additions will stay.")) return;
              void run(async () => {
                await api("/api/sample", { method: "DELETE" });
              });
            }}
          />
        ) : null}
      </main>

      {sheet?.type === "who" ? (
        <Sheet title="Who are you?" onClose={() => setSheet(null)}>
          <p className="mb-3 text-muted">Pick your name so RSVPs take one tap.</p>
          <div className="grid gap-2">
            {state.friends.map((friend) => (
              <button key={friend.id} className="card flex items-center gap-3 px-3 py-3 text-left" onClick={() => chooseMe(friend.id)}>
                <span className="avatar" style={{ background: friend.accent }}>
                  {initials(friend.name)}
                </span>
                <span className="font-extrabold">{friend.name}</span>
              </button>
            ))}
          </div>
          <AddFriendInline
            busy={busy}
            onAdd={(name) =>
              run(async () => {
                const friend = await api<Friend>("/api/friends", { method: "POST", body: JSON.stringify({ name }) });
                chooseMe(friend.id);
              })
            }
          />
        </Sheet>
      ) : null}

      {sheet?.type === "game" ? (
        <GameFormSheet
          friends={state.friends}
          initial={sheet.game ? gameToInput(sheet.game) : emptyGameForm()}
          title={sheet.game ? "Edit game night" : "New game night"}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={(input) =>
            run(async () => {
              if (sheet.game) {
                await api(`/api/games/${sheet.game.id}`, { method: "PATCH", body: JSON.stringify(input) });
              } else {
                await api("/api/games", { method: "POST", body: JSON.stringify(input) });
              }
              setSheet(null);
            })
          }
        />
      ) : null}

      {sheet?.type === "friend" ? (
        <FriendFormSheet
          friend={sheet.friend}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={(name) =>
            run(async () => {
              if (sheet.friend) {
                await api(`/api/friends/${sheet.friend.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
              } else {
                await api("/api/friends", { method: "POST", body: JSON.stringify({ name }) });
              }
              setSheet(null);
            })
          }
          onDelete={
            sheet.friend
              ? () =>
                  run(async () => {
                    if (!confirm(`Remove ${sheet.friend?.name} from the roster?`)) return;
                    await api(`/api/friends/${sheet.friend!.id}`, { method: "DELETE" });
                    if (meId === sheet.friend?.id) {
                      localStorage.removeItem(ME_KEY);
                      setMeId("");
                    }
                    setSheet(null);
                  })
              : undefined
          }
        />
      ) : null}

      {sheet?.type === "detail" && detailGame ? (
        <GameDetailSheet
          game={detailGame}
          friends={state.friends}
          me={me}
          busy={busy}
          onClose={() => setSheet(null)}
          onNeedMe={() => setSheet({ type: "who" })}
          onEdit={() => setSheet({ type: "game", game: detailGame })}
          onLog={() => setSheet({ type: "result", gameId: detailGame.id })}
          onDelete={() =>
            run(async () => {
              if (!confirm("Delete this game night?")) return;
              await api(`/api/games/${detailGame.id}`, { method: "DELETE" });
              setSheet(null);
            })
          }
          onRsvp={(status) => {
            if (!me) {
              setSheet({ type: "who" });
              return;
            }
            void run(async () => {
              await api(`/api/games/${detailGame.id}/rsvp`, {
                method: "POST",
                body: JSON.stringify({ friendId: me.id, status }),
              });
            });
          }}
          onAddFriendAndRsvp={(name, status) =>
            run(async () => {
              const friend = await api<Friend>("/api/friends", { method: "POST", body: JSON.stringify({ name }) });
              chooseMe(friend.id);
              await api(`/api/games/${detailGame.id}/rsvp`, {
                method: "POST",
                body: JSON.stringify({ friendId: friend.id, status }),
              });
            })
          }
        />
      ) : null}

      {sheet?.type === "result" && detailGame ? (
        <ResultSheet
          game={detailGame}
          friends={state.friends}
          busy={busy}
          onClose={() => setSheet({ type: "detail", gameId: detailGame.id })}
          onSave={(input) =>
            run(async () => {
              await api(`/api/games/${detailGame.id}/result`, { method: "POST", body: JSON.stringify(input) });
              setSheet(null);
              setTab("history");
            })
          }
        />
      ) : null}
    </div>
  );
}

function gameToInput(game: Game): GameInput {
  return {
    title: game.title,
    gameDate: game.gameDate,
    gameTime: game.gameTime,
    hostName: game.hostName,
    locationName: game.locationName,
    address: game.address,
    maxPlayers: game.maxPlayers,
    notes: game.notes,
  };
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">{title}</h2>
          <button className="ghost-btn" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function GamesTab({
  games,
  allGames,
  view,
  onView,
  me,
  onNeedMe,
  onOpen,
  onCreate,
  onRsvp,
}: {
  games: Game[];
  allGames: Game[];
  view: GamesView;
  onView: (view: GamesView) => void;
  me: Friend | null;
  onNeedMe: () => void;
  onOpen: (game: Game) => void;
  onCreate: () => void;
  onRsvp: (game: Game, status: RsvpStatus) => void;
}) {
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-2xl bg-[#efe6d4] p-1">
          <button className={`min-h-11 rounded-xl px-4 font-extrabold ${view === "list" ? "bg-white text-jade-deep" : "text-muted"}`} onClick={() => onView("list")}>
            Upcoming
          </button>
          <button className={`min-h-11 rounded-xl px-4 font-extrabold ${view === "calendar" ? "bg-white text-jade-deep" : "text-muted"}`} onClick={() => onView("calendar")}>
            Calendar
          </button>
        </div>
        <button className="primary-btn" onClick={onCreate}>
          New game night
        </button>
      </div>

      {view === "list" ? (
        games.length ? (
          <div className="grid gap-3">
            {games.map((game) => (
              <GameCard key={game.id} game={game} me={me} onOpen={() => onOpen(game)} onNeedMe={onNeedMe} onRsvp={(status) => onRsvp(game, status)} />
            ))}
          </div>
        ) : (
          <div className="card px-5 py-8 text-center">
            <p className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">No upcoming nights yet</p>
            <p className="mt-2 text-muted">Add the next evening and invite the group.</p>
          </div>
        )
      ) : (
        <CalendarView games={allGames} onOpen={onOpen} />
      )}
    </section>
  );
}

function GameCard({
  game,
  me,
  onOpen,
  onNeedMe,
  onRsvp,
}: {
  game: Game;
  me: Friend | null;
  onOpen: () => void;
  onNeedMe: () => void;
  onRsvp: (status: RsvpStatus) => void;
}) {
  const going = game.rsvps.filter((r) => r.status === "going");
  const mine = me ? game.rsvps.find((r) => r.friendId === me.id)?.status : undefined;
  const maps = mapsHref(game.locationName, game.address);
  const past = isPastGame(game.gameDate, game.gameTime);
  const [, month, day] = game.gameDate.split("-");
  const monthName = new Date(Number(game.gameDate.slice(0, 4)), Number(month) - 1, 1).toLocaleDateString(undefined, { month: "short" });

  return (
    <article className="card p-4">
      <button className="flex w-full items-start gap-3 text-left" onClick={onOpen}>
        <div className="tile-date">
          <span className="text-xs font-extrabold uppercase tracking-wide">{monthName}</span>
          <span className="font-[family-name:var(--font-fraunces)] text-2xl leading-none">{Number(day)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-[family-name:var(--font-fraunces)] text-xl text-jade-deep">{game.title}</h3>
            {past ? <span className="chip">Needs a winner</span> : null}
          </div>
          <p className="text-sm font-bold text-muted">
            {formatLongDate(game.gameDate)} · {formatTime(game.gameTime)}
          </p>
          <p className="mt-1 text-sm">
            Hosted by {game.hostName} at {game.locationName}
          </p>
          <p className="mt-2 text-sm font-extrabold text-jade">
            {goingCount(game.rsvps)} going
            {game.maxPlayers ? ` · ${game.maxPlayers} seats` : ""}
            {going.length ? ` · ${going.map((r) => r.name.split(" ")[0]).join(", ")}` : ""}
          </p>
        </div>
      </button>
      {maps ? (
        <a className="mt-3 inline-flex min-h-11 items-center font-extrabold text-gold-deep" href={maps} target="_blank" rel="noreferrer">
          Open in Maps
        </a>
      ) : null}
      <div className="rsvp-row mt-3">
        {(["going", "maybe", "cant"] as const).map((status) => (
          <button
            key={status}
            className={`rsvp-btn ${status} ${mine === status ? "active" : ""}`}
            onClick={() => (me ? onRsvp(status) : onNeedMe())}
          >
            {status === "going" ? "Going" : status === "maybe" ? "Maybe" : "Can't"}
          </button>
        ))}
      </div>
    </article>
  );
}

function CalendarView({ games, onOpen }: { games: Game[]; onOpen: (game: Game) => void }) {
  const upcoming = games
    .filter((game) => !game.result)
    .sort((a, b) => `${a.gameDate}${a.gameTime}`.localeCompare(`${b.gameDate}${b.gameTime}`))[0];
  const focusDate = upcoming?.gameDate ?? todayIso();
  const [year, setYear] = useState(Number(focusDate.slice(0, 4)));
  const [month, setMonth] = useState(Number(focusDate.slice(5, 7)) - 1);
  const [selected, setSelected] = useState(focusDate);

  const first = new Date(year, month, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(startPad).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const gamesByDate = useMemo(() => {
    const map = new Map<string, Game[]>();
    for (const game of games) {
      const list = map.get(game.gameDate) ?? [];
      list.push(game);
      map.set(game.gameDate, list);
    }
    return map;
  }, [games]);
  const selectedGames = gamesByDate.get(selected) ?? [];

  function shift(delta: number) {
    const next = new Date(year, month + delta, 1);
    const nextYear = next.getFullYear();
    const nextMonth = next.getMonth();
    const daysInNext = new Date(nextYear, nextMonth + 1, 0).getDate();
    const day = Math.min(Number(selected.slice(8, 10)) || 1, daysInNext);
    setYear(nextYear);
    setMonth(nextMonth);
    setSelected(`${nextYear}-${String(nextMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <button className="ghost-btn" onClick={() => shift(-1)}>
          Prev
        </button>
        <h2 className="font-[family-name:var(--font-fraunces)] text-xl text-jade-deep">{monthLabel(year, month)}</h2>
        <button className="ghost-btn" onClick={() => shift(1)}>
          Next
        </button>
      </div>
      <div className="calendar-grid mb-2 text-center text-xs font-extrabold text-muted">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={`${d}${i}`}>{d}</div>
        ))}
      </div>
      <div className="calendar-grid">
        {cells.map((day, index) => {
          if (!day) return <div key={`pad-${index}`} />;
          const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const hasGame = gamesByDate.has(iso);
          return (
            <button
              key={iso}
              className={`cal-day ${hasGame ? "has-game" : ""} ${selected === iso ? "selected" : ""}`}
              onClick={() => setSelected(iso)}
            >
              {day}
            </button>
          );
        })}
      </div>
      <div className="mt-4 grid gap-2">
        {selectedGames.length ? (
          selectedGames.map((game) => (
            <button key={game.id} className="rounded-2xl bg-[#f3ecde] px-3 py-3 text-left" onClick={() => onOpen(game)}>
              <div className="font-extrabold text-jade-deep">{game.title}</div>
              <div className="text-sm text-muted">
                {formatTime(game.gameTime)} · {game.locationName}
                {game.result ? " · Winner logged" : ""}
              </div>
            </button>
          ))
        ) : (
          <p className="text-sm text-muted">No game night on {formatShortDate(selected)}.</p>
        )}
      </div>
    </div>
  );
}

function FriendsTab({
  friends,
  meId,
  onAdd,
  onEdit,
  onPick,
}: {
  friends: Friend[];
  meId: string;
  onAdd: () => void;
  onEdit: (friend: Friend) => void;
  onPick: (id: string) => void;
}) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">Roster</h2>
        <button className="primary-btn" onClick={onAdd}>
          Add friend
        </button>
      </div>
      <div className="grid gap-2">
        {friends.map((friend) => (
          <div key={friend.id} className="card flex items-center gap-3 px-3 py-3">
            <span className="avatar" style={{ background: friend.accent }}>
              {initials(friend.name)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-extrabold">{friend.name}</div>
              {friend.id === meId ? <div className="text-xs font-bold text-gold-deep">That&apos;s you</div> : null}
            </div>
            <button className="soft-btn" onClick={() => onPick(friend.id)}>
              This is me
            </button>
            <button className="ghost-btn" onClick={() => onEdit(friend)}>
              Edit
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function HistoryTab({
  games,
  leaderboard,
  onOpen,
}: {
  games: Game[];
  leaderboard: AppState["leaderboard"];
  onOpen: (game: Game) => void;
}) {
  return (
    <section className="grid gap-5">
      <div>
        <h2 className="mb-3 font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">Leaderboard</h2>
        <div className="card overflow-hidden">
          {leaderboard.map((row, index) => (
            <div key={row.friendId} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              <span className="w-6 font-extrabold text-gold-deep">{index + 1}</span>
              <span className="avatar" style={{ background: row.accent }}>
                {initials(row.name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold">{row.name}</div>
                <div className="text-sm text-muted">
                  {row.gamesAttended} attended · {row.gamesMaybe} maybe
                </div>
              </div>
              <div className="min-w-12 shrink-0 text-right">
                <div className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">{row.wins}</div>
                <div className="text-xs font-bold text-muted">wins</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className="mb-3 font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">Past nights</h2>
        {games.length ? (
          <div className="grid gap-3">
            {games.map((game) => (
              <button key={game.id} className="card p-4 text-left" onClick={() => onOpen(game)}>
                <div className="text-sm font-bold text-muted">{formatLongDate(game.gameDate)}</div>
                <div className="font-[family-name:var(--font-fraunces)] text-xl text-jade-deep">{game.title}</div>
                <div className="mt-1 text-sm">
                  {game.result?.winnerKind === "team"
                    ? `${game.result.teamName} won`
                    : `${game.result?.winners.map((w) => w.name).join(" & ")} won`}
                </div>
                {game.result?.notes ? <p className="mt-2 text-sm text-muted">{game.result.notes}</p> : null}
              </button>
            ))}
          </div>
        ) : (
          <div className="card px-5 py-8 text-center text-muted">Log a winner after the next game night and it will land here.</div>
        )}
      </div>
    </section>
  );
}

function MoreTab({ hasSampleData, busy, onClear }: { hasSampleData: boolean; busy: boolean; onClear: () => void }) {
  return (
    <section className="grid gap-4">
      <div className="card p-5">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">How this works</h2>
        <p className="mt-2 text-muted">
          Majan Night is a shared planner for real-life game nights. Everyone who opens the app sees the same schedule, RSVPs, and winners.
        </p>
        <p className="mt-2 text-muted">Add it to your home screen for a full-screen phone app. Later we can add house rules, scoring templates, or a rotating host.</p>
      </div>
      <div className="card p-5">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl text-jade-deep">Sample data</h2>
        <p className="mt-2 text-muted">Start with a clean roster and calendar whenever you are ready.</p>
        <button className="danger-btn mt-4" disabled={!hasSampleData || busy} onClick={onClear}>
          {hasSampleData ? "Clear sample data" : "Sample data already cleared"}
        </button>
      </div>
    </section>
  );
}

function AddFriendInline({ busy, onAdd }: { busy: boolean; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="mt-4 flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim());
        setName("");
      }}
    >
      <input
        className="min-h-12 flex-1 rounded-2xl border border-line bg-white px-3 text-base"
        placeholder="Add a new friend"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button className="primary-btn" disabled={busy}>
        Add
      </button>
    </form>
  );
}

function GameFormSheet({
  friends,
  initial,
  title,
  busy,
  onClose,
  onSave,
}: {
  friends: Friend[];
  initial: GameInput;
  title: string;
  busy: boolean;
  onClose: () => void;
  onSave: (input: GameInput) => void;
}) {
  const [form, setForm] = useState(initial);
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(form);
        }}
      >
        <label className="field">
          <span>Title</span>
          <input value={form.title ?? ""} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            <span>Date</span>
            <input type="date" required value={form.gameDate} onChange={(e) => setForm({ ...form, gameDate: e.target.value })} />
          </label>
          <label className="field">
            <span>Time</span>
            <input type="time" required value={form.gameTime} onChange={(e) => setForm({ ...form, gameTime: e.target.value })} />
          </label>
        </div>
        <label className="field">
          <span>Host</span>
          <input list="host-names" required value={form.hostName} onChange={(e) => setForm({ ...form, hostName: e.target.value })} />
          <datalist id="host-names">
            {friends.map((friend) => (
              <option key={friend.id} value={friend.name} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>Location</span>
          <input required value={form.locationName} onChange={(e) => setForm({ ...form, locationName: e.target.value })} />
        </label>
        <label className="field">
          <span>Address</span>
          <input value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, city" />
        </label>
        <label className="field">
          <span>Seats (optional)</span>
          <input
            type="number"
            min={2}
            max={16}
            value={form.maxPlayers ?? ""}
            onChange={(e) => setForm({ ...form, maxPlayers: e.target.value ? Number(e.target.value) : null })}
          />
        </label>
        <label className="field">
          <span>Notes</span>
          <textarea value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Snacks, parking, table setup" />
        </label>
        <button className="primary-btn" disabled={busy}>
          Save game night
        </button>
      </form>
    </Sheet>
  );
}

function FriendFormSheet({
  friend,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  friend?: Friend;
  busy: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(friend?.name ?? "");
  return (
    <Sheet title={friend ? "Edit friend" : "Add friend"} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name);
        }}
      >
        <label className="field">
          <span>Name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="primary-btn" disabled={busy}>
          Save
        </button>
        {onDelete ? (
          <button type="button" className="danger-btn" onClick={onDelete}>
            Remove from roster
          </button>
        ) : null}
      </form>
    </Sheet>
  );
}

function GameDetailSheet({
  game,
  friends,
  me,
  busy,
  onClose,
  onNeedMe,
  onEdit,
  onLog,
  onDelete,
  onRsvp,
  onAddFriendAndRsvp,
}: {
  game: Game;
  friends: Friend[];
  me: Friend | null;
  busy: boolean;
  onClose: () => void;
  onNeedMe: () => void;
  onEdit: () => void;
  onLog: () => void;
  onDelete: () => void;
  onRsvp: (status: RsvpStatus) => void;
  onAddFriendAndRsvp: (name: string, status: RsvpStatus) => void;
}) {
  const maps = mapsHref(game.locationName, game.address);
  const mine = me ? game.rsvps.find((r) => r.friendId === me.id)?.status : undefined;
  const groups: { status: RsvpStatus; label: string }[] = [
    { status: "going", label: "Going" },
    { status: "maybe", label: "Maybe" },
    { status: "cant", label: "Can't make it" },
  ];

  return (
    <Sheet title={game.title} onClose={onClose}>
      <p className="font-bold text-muted">
        {formatLongDate(game.gameDate)} · {formatTime(game.gameTime)}
      </p>
      <p className="mt-2">
        Hosted by {game.hostName} at {game.locationName}
      </p>
      {game.address ? <p className="text-muted">{game.address}</p> : null}
      {maps ? (
        <a className="mt-2 inline-flex min-h-11 items-center font-extrabold text-gold-deep" href={maps} target="_blank" rel="noreferrer">
          Open in Maps
        </a>
      ) : null}
      {game.notes ? <p className="mt-3 rounded-2xl bg-[#f3ecde] px-3 py-3 text-sm">{game.notes}</p> : null}
      <p className="mt-4 font-extrabold text-jade">
        {goingCount(game.rsvps)} going
        {game.maxPlayers ? ` of ${game.maxPlayers} seats` : ""}
      </p>
      <div className="rsvp-row mt-3">
        {(["going", "maybe", "cant"] as const).map((status) => (
          <button key={status} className={`rsvp-btn ${status} ${mine === status ? "active" : ""}`} onClick={() => (me ? onRsvp(status) : onNeedMe())}>
            {status === "going" ? "Going" : status === "maybe" ? "Maybe" : "Can't"}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3">
        {groups.map((group) => (
          <div key={group.status}>
            <div className="mb-1 text-sm font-extrabold text-muted">{group.label}</div>
            <div className="flex flex-wrap gap-2">
              {game.rsvps.filter((r) => r.status === group.status).length ? (
                game.rsvps
                  .filter((r) => r.status === group.status)
                  .map((r) => (
                    <span key={r.friendId} className="chip">
                      {r.name}
                    </span>
                  ))
              ) : (
                <span className="text-sm text-muted">Nobody yet</span>
              )}
            </div>
          </div>
        ))}
      </div>
      <AddFriendInline busy={busy} onAdd={(name) => onAddFriendAndRsvp(name, "going")} />
      {game.result ? (
        <div className="mt-4 rounded-2xl bg-jade-soft px-3 py-3">
          <div className="font-extrabold text-jade-deep">
            {game.result.winnerKind === "team" ? `${game.result.teamName} won` : `${game.result.winners.map((w) => w.name).join(" & ")} won`}
          </div>
          {game.result.notes ? <p className="mt-1 text-sm">{game.result.notes}</p> : null}
        </div>
      ) : null}
      <div className="mt-4 grid gap-2">
        <button className="primary-btn" onClick={onLog}>
          {game.result ? "Update winner" : "Log winner"}
        </button>
        <button className="soft-btn" onClick={onEdit}>
          Edit details
        </button>
        <button className="danger-btn" onClick={onDelete}>
          Delete game night
        </button>
      </div>
      <p className="sr-only">{friends.length} friends on the roster</p>
    </Sheet>
  );
}

function ResultSheet({
  game,
  friends,
  busy,
  onClose,
  onSave,
}: {
  game: Game;
  friends: Friend[];
  busy: boolean;
  onClose: () => void;
  onSave: (input: ResultInput) => void;
}) {
  const [kind, setKind] = useState<WinnerKind>(game.result?.winnerKind ?? "individual");
  const [teamName, setTeamName] = useState(game.result?.teamName ?? "");
  const [selected, setSelected] = useState<string[]>(
    (game.result?.winners ?? []).map((winner) => winner.friendId).filter((id): id is string => Boolean(id)),
  );
  const [notes, setNotes] = useState(game.result?.notes ?? "");
  const [scores, setScores] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const line of game.result?.scores ?? []) {
      if (line.friendId && line.points != null) initial[line.friendId] = String(line.points);
    }
    return initial;
  });

  const goingFriends = friends.filter((friend) => game.rsvps.some((r) => r.friendId === friend.id && r.status === "going"));
  const pool = goingFriends.length ? goingFriends : friends;

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  return (
    <Sheet title="Log the winner" onClose={onClose}>
      <div className="mb-3 flex rounded-2xl bg-[#efe6d4] p-1">
        <button className={`min-h-11 flex-1 rounded-xl font-extrabold ${kind === "individual" ? "bg-white" : ""}`} onClick={() => setKind("individual")}>
          Individual
        </button>
        <button className={`min-h-11 flex-1 rounded-xl font-extrabold ${kind === "team" ? "bg-white" : ""}`} onClick={() => setKind("team")}>
          Team
        </button>
      </div>
      {kind === "team" ? (
        <label className="field mb-3">
          <span>Team name</span>
          <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="East Wind" />
        </label>
      ) : null}
      <p className="mb-2 text-sm font-extrabold text-muted">{kind === "team" ? "Who was on the winning team?" : "Who won?"}</p>
      <div className="grid gap-2">
        {pool.map((friend) => (
          <button
            key={friend.id}
            className={`card flex items-center gap-3 px-3 py-3 text-left ${selected.includes(friend.id) ? "ring-2 ring-gold" : ""}`}
            onClick={() => toggle(friend.id)}
          >
            <span className="avatar" style={{ background: friend.accent }}>
              {initials(friend.name)}
            </span>
            <span className="flex-1 font-extrabold">{friend.name}</span>
            <input
              className="w-20 rounded-xl border border-line px-2 py-2 text-base"
              inputMode="numeric"
              placeholder="Score"
              value={scores[friend.id] ?? ""}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => setScores({ ...scores, [friend.id]: event.target.value })}
            />
          </button>
        ))}
      </div>
      <label className="field mt-3">
        <span>Session notes</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Highlights from the night" />
      </label>
      <button
        className="primary-btn mt-4 w-full"
        disabled={busy}
        onClick={() => {
          const winners = pool.filter((friend) => selected.includes(friend.id)).map((friend) => ({ friendId: friend.id, name: friend.name }));
          const scoreLines = pool
            .filter((friend) => scores[friend.id])
            .map((friend) => ({ friendId: friend.id, name: friend.name, points: Number(scores[friend.id]) }));
          onSave({
            winnerKind: kind,
            teamName,
            winners,
            scores: scoreLines.length ? scoreLines : null,
            notes,
          });
        }}
      >
        Save result
      </button>
    </Sheet>
  );
}

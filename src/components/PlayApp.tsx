"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  browserApi,
  type FriendRequest,
  type Game,
  type Invite,
  type PersonalStats,
  type AppNotification,
  type User,
  type FriendsLeaderboard,
  type FriendsLeaderboardEntry,
} from "@/lib/browser-api";
import { applyTheme, readStoredTheme, THEMES, type ThemeId } from "@/lib/theme";

type Tab = "games" | "history" | "friends" | "account";
type AuthMode = "login" | "register" | "forgot-username" | "forgot-password" | "reset";

const TOKEN_KEY = "majan-night-token";
const EMPTY_STATS: PersonalStats = {
  nightsAttended: 0,
  nightsLogged: 0,
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  ties: 0,
  winPercent: 0,
};

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function gameIsOver(game: Game): boolean {
  return Boolean(game.endedAt || game.result);
}

function namesFor(invites: Invite[], status: Invite["status"]): string {
  const names = invites.filter((invite) => invite.status === status).map((invite) => invite.displayName);
  return names.length ? names.join(", ") : "None";
}

function goingPreview(game: Game): string {
  const names = game.invites.filter((invite) => invite.status === "going").map((invite) => invite.displayName);
  return names.length ? names.join(", ") : "No one yet";
}

function attendedNames(game: Game): string {
  return goingPreview(game);
}

function winnerChoices(game: Game): Invite[] {
  const attended = game.invites.filter((invite) => invite.status === "going" || invite.status === "invited");
  return attended.length ? attended : game.invites;
}

function winnerLine(game: Game): string {
  if (!game.result) return "Winners not logged yet";
  if (game.result.winnerKind === "team") return `${game.result.teamName} won`;
  const names = game.result.winners.map((winner) => winner.name);
  if (names.length === 0) return "Winners not logged yet";
  if (names.length === 1) return `${names[0]} won`;
  return `Winners: ${names.join(", ")}`;
}

function nightGamesLogged(game: Game): number | null {
  if (!game.playerStats.length) return null;
  return Math.max(...game.playerStats.map((entry) => entry.gamesPlayed));
}

function nightRecapLines(game: Game): string[] {
  const gamesLogged = nightGamesLogged(game);
  const lines = [winnerLine(game), gamesLogged === null ? "No games logged yet" : `${gamesLogged} game${gamesLogged === 1 ? "" : "s"} logged`];
  for (const entry of game.playerStats) {
    lines.push(
      `${entry.displayName}: ${entry.gamesPlayed} played, ${entry.wins}W ${entry.losses}L ${entry.ties}T${
        entry.enteredByHost ? " · Recorded by host" : ""
      }`,
    );
  }
  return lines;
}

function goingCount(game: Game): number {
  return game.invites.filter((invite) => invite.status === "going").length;
}

function isFull(game: Game): boolean {
  return Boolean(game.maxPlayers && goingCount(game) >= game.maxPlayers);
}

function seatLine(game: Game): string {
  const going = goingCount(game);
  if (game.maxPlayers) {
    const available = Math.max(0, game.maxPlayers - going);
    if (available === 0) return `${going}/${game.maxPlayers} seats filled · 0 available (Full)`;
    return `${available} of ${game.maxPlayers} seats available`;
  }
  return tableStatus(game);
}

function tableStatus(game: Game): string {
  const going = goingCount(game);
  if (game.maxPlayers) {
    const tables = Math.floor(going / 4);
    const ready = tables > 0 ? ` · ${tables} table${tables === 1 ? "" : "s"} ready` : "";
    return `${going}/${game.maxPlayers} going${ready}${isFull(game) ? " · Full" : ""}`;
  }
  if (going === 0) return "0 going · need 4 more for a table of 4";
  const remainder = going % 4;
  if (remainder === 0) {
    const tables = going / 4;
    return `${going} going · ${tables} table${tables === 1 ? "" : "s"} ready`;
  }
  return `${going} going · need ${4 - remainder} more for a table of 4`;
}

function formatCardTime(gameTime: string): string {
  const [hourText, minuteText] = gameTime.split(":");
  const hour = Number(hourText);
  const minute = minuteText ?? "00";
  if (!Number.isFinite(hour)) return gameTime;
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minute} ${suffix}`;
}

function dateParts(gameDate: string): { month: string; day: string } {
  const [year, month, day] = gameDate.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  return {
    month: date.toLocaleDateString(undefined, { month: "short" }),
    day: String(day || 1),
  };
}

function seatCopy(game: Game): string {
  const going = goingCount(game);
  if (game.maxPlayers) {
    const open = Math.max(0, game.maxPlayers - going);
    if (open === 0) return `${going}/${game.maxPlayers} seats · Full`;
    return `${going}/${game.maxPlayers} seats · ${open} open`;
  }
  return tableStatus(game);
}

function seatStatusLabel(game: Game): { label: string; tone: "open" | "left" | "full" } {
  const going = goingCount(game);
  if (game.maxPlayers && going >= game.maxPlayers) return { label: "Full · Waitlist", tone: "full" };
  if (game.maxPlayers && game.maxPlayers - going === 1) return { label: "1 Seat Left", tone: "left" };
  return { label: "Open", tone: "open" };
}

function visibilityLabel(game: Game): { label: string; tone: "public" | "friends" | "invite" } {
  if (game.visibility === "public") return { label: "Public", tone: "public" };
  if (game.visibility === "open") return { label: "Friends", tone: "friends" };
  return { label: "Invite only", tone: "invite" };
}

function seatTables(game: Game): boolean[][] {
  const going = goingCount(game);
  const total = game.maxPlayers ?? Math.max(4, Math.ceil(Math.max(going, 1) / 4) * 4);
  const shown = Math.min(total, 16);
  const pips = Array.from({ length: shown }, (_, index) => index < going);
  const tables: boolean[][] = [];
  for (let index = 0; index < pips.length; index += 4) {
    tables.push(pips.slice(index, index + 4));
  }
  return tables;
}

function SeatPips({ game }: { game: Game }) {
  return (
    <div className="seat-block">
      <div className="seat-tables" aria-hidden>
        {seatTables(game).map((table, tableIndex) => (
          <div key={tableIndex} className="seat-table">
            {table.map((filled, seatIndex) => (
              <span key={seatIndex} className={`seat-pip ${filled ? "filled" : "open"}`} />
            ))}
          </div>
        ))}
      </div>
      <p className="seat-copy">{seatCopy(game)}</p>
    </div>
  );
}

function GamePills({ game }: { game: Game }) {
  const seats = seatStatusLabel(game);
  const visibility = visibilityLabel(game);
  return (
    <div className="pill-row">
      <span className={`pill pill-${seats.tone}`}>{seats.label}</span>
      <span className={`pill pill-${visibility.tone}`}>{visibility.label}</span>
    </div>
  );
}

function DateBadge({ game }: { game: Game }) {
  const parts = dateParts(game.gameDate);
  return (
    <div className="date-badge">
      <span className="month">{parts.month}</span>
      <span className="day">{parts.day}</span>
      <span className="time">{formatCardTime(game.gameTime)}</span>
    </div>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <div className="suits" aria-hidden>
        ♠ ♥ ♦ ♣
      </div>
      <p className="font-extrabold">{title}</p>
      <p>{detail}</p>
    </div>
  );
}

function GameNightCard({ game, onOpen }: { game: Game; onOpen: () => void }) {
  return (
    <button type="button" className="card game-card" onClick={onOpen}>
      <div className="game-card-top">
        <DateBadge game={game} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold text-jade-deep">{game.title}</p>
          <p className="text-muted">
            {game.gameDate} · {game.gameTime}
          </p>
          <p>
            {game.hostName} at {game.locationName}
          </p>
          <GamePills game={game} />
        </div>
      </div>
      <p className="mt-2 font-extrabold text-jade">Going: {goingPreview(game)}</p>
      <SeatPips game={game} />
      <p className="mt-1 text-sm font-extrabold text-jade">{seatLine(game)}</p>
    </button>
  );
}

function NavIcon({ tab }: { tab: Tab }) {
  if (tab === "games") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <rect x="4" y="3" width="16" height="18" rx="3" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (tab === "history") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <path d="M8 4h8v3a4 4 0 0 1-8 0V4Z" />
        <path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4" />
        <path d="M12 11v4M9 20h6M10 15h4v5h-4z" />
      </svg>
    );
  }
  if (tab === "friends") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="9" cy="8" r="3" />
        <circle cx="16" cy="9" r="2.4" />
        <path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5S14 16 14.5 19" />
        <path d="M14 14.6c1.8.2 3.4 1.3 4 3.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 19c.8-3.4 3.4-5 7-5s6.2 1.6 7 5" />
    </svg>
  );
}

function MedalIcon({ place }: { place: 1 | 2 | 3 }) {
  const fill = place === 1 ? "var(--medal-gold-line)" : place === 2 ? "var(--medal-silver-line)" : "var(--medal-bronze-line)";
  return (
    <svg className="medal" viewBox="0 0 24 24" aria-hidden>
      <path d="M8 3h3l1 4-3 2-1-6Zm5 0h3l-1 6-3-2 1-4Z" fill={fill} opacity="0.85" />
      <circle cx="12" cy="15" r="6" fill={fill} />
      <circle cx="12" cy="15" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M8 4h8v3a4 4 0 0 1-8 0V4Z" />
      <path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4" />
      <path d="M12 11v4M9 20h6M10 15h4v5h-4z" />
    </svg>
  );
}

function winRateLabel(entry: FriendsLeaderboardEntry): string {
  return entry.winRate === null ? "No games yet" : `${entry.winRate}% win rate`;
}

function LeaderboardPanel({ board }: { board: FriendsLeaderboard }) {
  if (board.friendCount === 0) {
    return (
      <EmptyState
        title="Add friends to start a leaderboard"
        detail="Your Friends Leaderboard ranks you with accepted friends after game nights."
      />
    );
  }
  if (!board.hasRecordedGames) {
    return (
      <EmptyState
        title="No recorded games yet"
        detail="Log stats after a game night and the medals will show up here."
      />
    );
  }

  const podium = board.entries.slice(0, 3);
  const rest = board.entries.slice(3);
  const podiumOrder = [podium[1], podium[0], podium[2]].filter(Boolean);

  return (
    <div className="grid gap-3">
      <div className="podium">
        {podiumOrder.map((entry) => {
          const place = entry.rank as 1 | 2 | 3;
          const tone = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
          return (
            <article key={entry.userId} className={`podium-card ${tone}`}>
              <MedalIcon place={place} />
              <div className="place">
                #{place} {place === 1 ? "Gold" : place === 2 ? "Silver" : "Bronze"}
              </div>
              <div className="name">
                {entry.displayName}
                {entry.isYou ? <span className="you-badge">You</span> : null}
              </div>
              <div className="meta">@{entry.username}</div>
              <div className="meta">
                {entry.wins}W {entry.losses}L {entry.ties}T
              </div>
              <div className="meta">{winRateLabel(entry)}</div>
              <div className="trophy-count meta">
                <TrophyIcon />
                {entry.nightsWon} night{entry.nightsWon === 1 ? "" : "s"} won
              </div>
            </article>
          );
        })}
      </div>
      {rest.length ? (
        <div className="rank-list">
          {rest.map((entry) => (
            <article key={entry.userId} className="rank-row">
              <div className="rank-num">#{entry.rank}</div>
              <div className="min-w-0">
                <div className="name">
                  {entry.displayName}
                  {entry.isYou ? <span className="you-badge">You</span> : null}
                </div>
                <div className="meta text-muted">@{entry.username}</div>
                <div className="meta text-muted">
                  {entry.gamesPlayed} played · {entry.wins}W {entry.losses}L {entry.ties}T
                </div>
                <div className="meta text-muted">{winRateLabel(entry)}</div>
              </div>
              <div className="trophy-count">
                <TrophyIcon />
                {entry.nightsWon}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThemePicker({ theme, onTheme }: { theme: ThemeId; onTheme: (theme: ThemeId) => void }) {
  return (
    <div className="theme-picker">
      <p className="font-extrabold text-jade-deep">Appearance / Table Theme</p>
      <p className="text-muted">Pick the table look for this phone. It stays after reload.</p>
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`theme-option ${theme === option.id ? "active" : ""}`}
          onClick={() => onTheme(option.id)}
        >
          <span className="theme-swatches" aria-hidden>
            {option.swatches.map((color) => (
              <span key={color} className="theme-swatch" style={{ background: color }} />
            ))}
          </span>
          <span>
            <span className="block font-extrabold">{option.name}</span>
            <span className="block text-sm text-muted">{option.detail}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function PlayApp() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("games");
  const [games, setGames] = useState<Game[]>([]);
  const [stats, setStats] = useState<PersonalStats>(EMPTY_STATS);
  const [alerts, setAlerts] = useState<AppNotification[]>([]);
  const [friends, setFriends] = useState<User[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [error, setError] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [recoveryAccount, setRecoveryAccount] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [notice, setNotice] = useState("");
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [friendQuery, setFriendQuery] = useState("");
  const [searchHits, setSearchHits] = useState<User[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("Majan Night");
  const [gameDate, setGameDate] = useState(todayIso);
  const [gameTime, setGameTime] = useState("19:00");
  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [visibility, setVisibility] = useState<"public" | "open" | "invite">("public");
  const [seatChoice, setSeatChoice] = useState<"4" | "8" | "12" | "none" | "custom">("4");
  const [customSeats, setCustomSeats] = useState("4");
  const [inviteIds, setInviteIds] = useState<string[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [winnerIds, setWinnerIds] = useState<string[]>([]);
  const [gamesPlayed, setGamesPlayed] = useState("0");
  const [wins, setWins] = useState("0");
  const [losses, setLosses] = useState("0");
  const [ties, setTies] = useState("0");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editVisibility, setEditVisibility] = useState<"public" | "open" | "invite">("public");
  const [editSeatChoice, setEditSeatChoice] = useState<"4" | "8" | "12" | "none" | "custom">("4");
  const [editCustomSeats, setEditCustomSeats] = useState("4");
  const [statsUserId, setStatsUserId] = useState("");
  const [pushStatus, setPushStatus] = useState("Not enabled");
  const [pushHint, setPushHint] = useState("");
  const [pushPrefs, setPushPrefs] = useState({
    pushNotificationsEnabled: true,
    pushWaitlistAlerts: true,
    pushInviteUpdates: true,
    pushFriendRequests: true,
  });
  const [theme, setTheme] = useState<ThemeId>("dark-tabletop");
  const [historyView, setHistoryView] = useState<"history" | "leaderboard">("history");
  const [leaderboard, setLeaderboard] = useState<FriendsLeaderboard>({
    entries: [],
    friendCount: 0,
    hasRecordedGames: false,
  });

  function selectedWinners(game: Game) {
    const choices = winnerChoices(game).filter((invite) => winnerIds.includes(invite.userId));
    if (choices.length) return choices.map((invite) => ({ friendId: invite.userId, name: invite.displayName }));
    return [{ friendId: user?.id ?? null, name: user?.displayName ?? "Host" }];
  }

  function toggleWinner(userId: string) {
    setWinnerIds((current) => (current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]));
  }

  function fillStatsForm(game: Game) {
    setGamesPlayed(String(game.myStats?.gamesPlayed ?? 0));
    setWins(String(game.myStats?.wins ?? 0));
    setLosses(String(game.myStats?.losses ?? 0));
    setTies(String(game.myStats?.ties ?? 0));
  }

  async function refresh(nextToken = token) {
    if (!nextToken) return;
    const [gameData, friendData, statsData, alertData, leaderboardData] = await Promise.all([
      browserApi.games(nextToken),
      browserApi.friends(nextToken),
      browserApi.stats(nextToken),
      browserApi.notifications(nextToken),
      browserApi.leaderboard(nextToken),
    ]);
    setGames(gameData.games);
    setFriends(friendData.friends);
    setRequests(friendData.requests);
    setStats(statsData.stats);
    setAlerts(alertData.notifications);
    setLeaderboard(leaderboardData.leaderboard);
    const status = await browserApi.emailStatus().catch(() => null);
    if (status) setEmailConfigured(status.emailConfigured);
    setSelectedGame((current) =>
      current ? (gameData.games.find((game) => game.id === current.id) ?? current) : null,
    );
  }

  useEffect(() => {
    const storedTheme = readStoredTheme();
    setTheme(storedTheme);
    applyTheme(storedTheme);
    (async () => {
      try {
        const stored = localStorage.getItem(TOKEN_KEY);
        if (!stored) return;
        const me = await browserApi.me(stored);
        setToken(stored);
        setUser(me.user);
        setAccountEmail(me.user.email ?? "");
        await refresh(stored);
        const prefs = await browserApi.pushPreferences(stored).catch(() => null);
        if (prefs) setPushPrefs(prefs);
        const gameId = new URLSearchParams(window.location.search).get("game");
        if (gameId) {
          const gameData = await browserApi.games(stored);
          const game = gameData.games.find((item) => item.id === gameId);
          if (game) {
            openGame(game);
            setTab(game.endedAt || game.result ? "history" : "games");
          }
        }
        if (new URLSearchParams(window.location.search).get("tab") === "friends") setTab("friends");
      } catch {
        localStorage.removeItem(TOKEN_KEY);
      } finally {
        setBooting(false);
      }
    })();
    const reset = new URLSearchParams(window.location.search).get("reset");
    if (reset) {
      setResetToken(reset);
      setAuthMode("reset");
    }
    browserApi
      .emailStatus()
      .then((status) => setEmailConfigured(status.emailConfigured))
      .catch(() => undefined);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (ios && !standalone) {
      setPushHint("On iPhone, tap Share, then Add to Home Screen, then open Majan Night from the Home Screen to enable push.");
    }
    if ("Notification" in window && Notification.permission === "denied") setPushStatus("Blocked");
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => {
          if (subscription) setPushStatus("Enabled");
        })
        .catch(() => undefined);
    }
    // Load the saved session once on first paint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upcoming = useMemo(() => games.filter((game) => !gameIsOver(game)), [games]);
  const billboard = useMemo(
    () =>
      upcoming.filter(
        (game) =>
          game.visibility === "public" &&
          game.createdBy !== user?.id &&
          !game.invites.some((invite) => invite.userId === user?.id),
      ),
    [upcoming, user],
  );
  const myUpcoming = useMemo(
    () => upcoming.filter((game) => !billboard.some((item) => item.id === game.id)),
    [upcoming, billboard],
  );
  const history = useMemo(() => games.filter((game) => gameIsOver(game)), [games]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      if (authMode === "forgot-username") {
        const result = await browserApi.forgotUsername(email);
        setNotice(result.message);
        setEmailConfigured(result.emailConfigured);
        return;
      }
      if (authMode === "forgot-password") {
        const result = await browserApi.forgotPassword(recoveryAccount);
        setNotice(result.message);
        setEmailConfigured(result.emailConfigured);
        setAuthMode("reset");
        return;
      }
      if (authMode === "reset") {
        const result = await browserApi.resetPassword(resetToken, password);
        setNotice(result.message);
        setAuthMode("login");
        setPassword("");
        setResetToken("");
        return;
      }
      const result =
        authMode === "register"
          ? await browserApi.register(username, displayName, password, email)
          : await browserApi.login(username, password);
      localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setUser(result.user);
      setAccountEmail(result.user.email ?? "");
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
    setStats(EMPTY_STATS);
    setLeaderboard({ entries: [], friendCount: 0, hasRecordedGames: false });
    setHistoryView("history");
    setAlerts([]);
    setFriends([]);
    setRequests([]);
    setSelectedGame(null);
    setTab("games");
    setUsername("");
    setDisplayName("");
    setPassword("");
    setEmail("");
    setAccountEmail("");
    setCurrentPassword("");
    setNextPassword("");
    setFriendQuery("");
    setSearchHits([]);
    setError("");
    setCreating(false);
  }

  function startEdit(game: Game) {
    setEditing(true);
    setEditTitle(game.title);
    setEditDate(game.gameDate);
    setEditTime(game.gameTime);
    setEditLocation(game.locationName);
    setEditAddress(game.address);
    setEditNotes(game.notes);
    setEditVisibility(game.visibility);
    if (!game.maxPlayers) setEditSeatChoice("none");
    else if (game.maxPlayers === 4 || game.maxPlayers === 8 || game.maxPlayers === 12) {
      setEditSeatChoice(String(game.maxPlayers) as "4" | "8" | "12");
    } else {
      setEditSeatChoice("custom");
      setEditCustomSeats(String(game.maxPlayers));
    }
  }

  function openGame(game: Game) {
    setSelectedGame(game);
    setEditing(false);
    setWinnerIds(
      game.result?.winners.map((winner) => winner.friendId).filter((id): id is string => Boolean(id)) ??
        winnerChoices(game)
          .filter((invite) => invite.status === "going")
          .slice(0, 1)
          .map((invite) => invite.userId),
    );
    fillStatsForm(game);
    const firstGoing = game.invites.find((invite) => invite.status === "going")?.userId ?? game.createdBy;
    setStatsUserId(game.createdBy === user?.id ? firstGoing : "");
    if (game.createdBy === user?.id) {
      const entry = game.playerStats.find((item) => item.userId === firstGoing);
      setGamesPlayed(String(entry?.gamesPlayed ?? 0));
      setWins(String(entry?.wins ?? 0));
      setLosses(String(entry?.losses ?? 0));
      setTies(String(entry?.ties ?? 0));
    }
  }

  if (booting) {
    return (
      <main className="app-main">
        <p className="page-muted">Loading Majan Night…</p>
      </main>
    );
  }

  if (!user || !token) {
    return (
      <main className="app-main">
        <p className="page-kicker text-sm font-extrabold tracking-[0.16em] uppercase">Your table, your friends</p>
        <h1 className="page-title font-[family-name:var(--font-fraunces)] text-4xl">Majan Night</h1>
        <p className="page-muted mt-3">Create an account, add friends, and invite them to the games you host.</p>
        <div className="auth-panel mt-5 p-4">
        {authMode === "login" || authMode === "register" ? (
          <div className="segment">
            <button
              type="button"
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                setError("");
                setNotice("");
                setEmail("");
                setRecoveryAccount("");
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={authMode === "register" ? "active" : ""}
              onClick={() => {
                setAuthMode("register");
                setError("");
                setNotice("");
                setEmail("");
                setRecoveryAccount("");
              }}
            >
              Create account
            </button>
          </div>
        ) : (
          <p className="text-lg font-bold text-jade-deep">
            {authMode === "forgot-username"
              ? "Forgot username"
              : authMode === "forgot-password"
                ? "Forgot password"
                : "Reset password"}
          </p>
        )}
        {emailConfigured === false ? (
          <p className="mt-3 text-muted">
            Live email sending is not set up yet. Sign-up and account settings still work. Recovery emails will start
            after a Resend key is added.
          </p>
        ) : null}
        <form className="mt-4 grid gap-3" onSubmit={submitAuth}>
          {authMode === "login" || authMode === "register" ? (
            <label className="field">
              <span>Username</span>
              <input autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
          ) : null}
          {authMode === "register" ? (
            <>
              <label className="field">
                <span>Name friends will see</span>
                <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  autoCapitalize="none"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            </>
          ) : null}
          {authMode === "forgot-username" ? (
            <label className="field">
              <span>Email</span>
              <input autoCapitalize="none" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
          ) : null}
          {authMode === "forgot-password" ? (
            <label className="field">
              <span>Email or username</span>
              <input
                autoCapitalize="none"
                value={recoveryAccount}
                onChange={(event) => setRecoveryAccount(event.target.value)}
              />
            </label>
          ) : null}
          {authMode === "reset" ? (
            <label className="field">
              <span>Reset code</span>
              <input
                autoCapitalize="none"
                value={resetToken}
                onChange={(event) => setResetToken(event.target.value)}
              />
            </label>
          ) : null}
          {authMode === "login" || authMode === "register" || authMode === "reset" ? (
            <label className="field">
              <span>{authMode === "reset" ? "New password" : "Password"}</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          ) : null}
          {error ? <p className="error-text">{error}</p> : null}
          {notice ? <p className="notice-text">{notice}</p> : null}
          <button className="primary-btn" type="submit">
            {authMode === "register"
              ? "Create account"
              : authMode === "forgot-username"
                ? "Email my username"
                : authMode === "forgot-password"
                  ? "Send reset code"
                  : authMode === "reset"
                    ? "Save new password"
                    : "Sign in"}
          </button>
        </form>
        {authMode === "login" ? (
          <div className="mt-3 grid gap-2">
            <button
              className="ghost-btn"
              type="button"
              onClick={() => {
                setAuthMode("forgot-username");
                setError("");
                setNotice("");
                setEmail("");
              }}
            >
              Forgot username?
            </button>
            <button
              className="ghost-btn"
              type="button"
              onClick={() => {
                setAuthMode("forgot-password");
                setError("");
                setNotice("");
                setRecoveryAccount("");
              }}
            >
              Forgot password?
            </button>
          </div>
        ) : null}
        {authMode !== "login" && authMode !== "register" ? (
          <button
            className="ghost-btn mt-3"
            type="button"
            onClick={() => {
              setAuthMode("login");
              setError("");
              setNotice("");
              setEmail("");
              setRecoveryAccount("");
              setResetToken("");
            }}
          >
            Back to sign in
          </button>
        ) : null}
        </div>
      </main>
    );
  }

  const canLogStats =
    selectedGame &&
    gameIsOver(selectedGame) &&
    (selectedGame.createdBy === user.id ||
      selectedGame.invites.some((invite) => invite.userId === user.id && invite.status === "going"));

  return (
    <div className="app-shell">
      <main className="app-main">
        <p className="page-kicker text-sm font-extrabold tracking-[0.16em] uppercase">Signed in as {user.displayName}</p>
        <h1 className="page-title font-[family-name:var(--font-fraunces)] text-4xl">Majan Night</h1>
        {error ? <p className="error-text mt-3">{error}</p> : null}
        {alerts.map((alert) => (
          <div key={alert.id} className="card mt-3 grid gap-2 p-3">
            <button
              type="button"
              className="text-left font-extrabold text-jade-deep"
              onClick={() => {
                const game = games.find((item) => item.id === alert.gameId);
                if (!game) return;
                setTab(gameIsOver(game) ? "history" : "games");
                openGame(game);
              }}
            >
              {alert.message}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={async () => {
                await browserApi.dismissNotification(token, alert.id);
                await refresh();
              }}
            >
              Dismiss
            </button>
          </div>
        ))}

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
                    const maxPlayers =
                      seatChoice === "none"
                        ? null
                        : seatChoice === "custom"
                          ? Number(customSeats)
                          : Number(seatChoice);
                    await browserApi.createGame(token, {
                      title,
                      gameDate,
                      gameTime,
                      hostName: user.displayName,
                      locationName,
                      address,
                      notes,
                      visibility,
                      maxPlayers,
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
                <p className="font-extrabold text-jade-deep">Who can see this night</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    className={visibility === "public" ? "soft-btn" : "ghost-btn"}
                    onClick={() => setVisibility("public")}
                  >
                    Public billboard
                  </button>
                  <button
                    type="button"
                    className={visibility === "open" ? "soft-btn" : "ghost-btn"}
                    onClick={() => setVisibility("open")}
                  >
                    Friends
                  </button>
                  <button
                    type="button"
                    className={visibility === "invite" ? "soft-btn" : "ghost-btn"}
                    onClick={() => setVisibility("invite")}
                  >
                    Invite only
                  </button>
                </div>
                <p className="font-extrabold text-jade-deep">Total seats</p>
                <div className="grid grid-cols-3 gap-2">
                  {(["4", "8", "12", "none", "custom"] as const).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className={seatChoice === choice ? "soft-btn" : "ghost-btn"}
                      onClick={() => setSeatChoice(choice)}
                    >
                      {choice === "none" ? "No limit" : choice === "custom" ? "Custom" : choice}
                    </button>
                  ))}
                </div>
                {seatChoice === "custom" ? (
                  <label className="field">
                    <span>Custom seats</span>
                    <input inputMode="numeric" value={customSeats} onChange={(event) => setCustomSeats(event.target.value)} />
                  </label>
                ) : null}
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

            <h2 className="page-heading mt-6 text-xl font-bold">Billboard</h2>
            {billboard.length === 0 ? (
              <EmptyState title="No public nights on the board" detail="Public billboard games will show up here." />
            ) : null}
            <div className="mt-3 grid gap-3">
              {billboard.map((game) => (
                <GameNightCard key={game.id} game={game} onOpen={() => openGame(game)} />
              ))}
            </div>

            <h2 className="page-heading mt-6 text-xl font-bold">Upcoming</h2>
            {myUpcoming.length === 0 ? (
              <EmptyState title="No upcoming games yet" detail="Host one and invite friends to fill the table." />
            ) : null}
            <div className="mt-3 grid gap-3">
              {myUpcoming.map((game) => (
                <GameNightCard key={game.id} game={game} onOpen={() => openGame(game)} />
              ))}
            </div>

            {selectedGame && !gameIsOver(selectedGame) ? (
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
                <p className="text-muted">
                  {selectedGame.visibility === "public"
                    ? "Public billboard"
                    : selectedGame.visibility === "open"
                      ? "Friends"
                      : "Invite only"}
                </p>
                <GamePills game={selectedGame} />
                <SeatPips game={selectedGame} />
                <p className="font-extrabold text-jade">{seatLine(selectedGame)}</p>
                {selectedGame.createdBy === user.id ? (
                  editing ? (
                    <form
                      className="mt-2 grid gap-3"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        setError("");
                        try {
                          const maxPlayers =
                            editSeatChoice === "none"
                              ? null
                              : editSeatChoice === "custom"
                                ? Number(editCustomSeats)
                                : Number(editSeatChoice);
                          const updated = await browserApi.updateGame(token, selectedGame.id, {
                            title: editTitle,
                            gameDate: editDate,
                            gameTime: editTime,
                            hostName: selectedGame.hostName,
                            locationName: editLocation,
                            address: editAddress,
                            notes: editNotes,
                            maxPlayers,
                            visibility: editVisibility,
                          });
                          setSelectedGame(updated);
                          setEditing(false);
                          await refresh();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Could not save those changes.");
                        }
                      }}
                    >
                      <label className="field">
                        <span>Title</span>
                        <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Date</span>
                        <input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Time</span>
                        <input type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Location</span>
                        <input value={editLocation} onChange={(event) => setEditLocation(event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Address</span>
                        <input value={editAddress} onChange={(event) => setEditAddress(event.target.value)} />
                      </label>
                      <label className="field">
                        <span>Notes</span>
                        <textarea value={editNotes} onChange={(event) => setEditNotes(event.target.value)} />
                      </label>
                      <p className="font-extrabold text-jade-deep">Who can see this night</p>
                      <div className="grid grid-cols-3 gap-2">
                        {(["public", "open", "invite"] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            className={editVisibility === choice ? "soft-btn" : "ghost-btn"}
                            onClick={() => setEditVisibility(choice)}
                          >
                            {choice === "public" ? "Public billboard" : choice === "open" ? "Friends" : "Invite only"}
                          </button>
                        ))}
                      </div>
                      <p className="font-extrabold text-jade-deep">Total seats</p>
                      <div className="grid grid-cols-3 gap-2">
                        {(["4", "8", "12", "none", "custom"] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            className={editSeatChoice === choice ? "soft-btn" : "ghost-btn"}
                            onClick={() => setEditSeatChoice(choice)}
                          >
                            {choice === "none" ? "No limit" : choice === "custom" ? "Custom" : choice}
                          </button>
                        ))}
                      </div>
                      {editSeatChoice === "custom" ? (
                        <label className="field">
                          <span>Custom seats</span>
                          <input
                            inputMode="numeric"
                            value={editCustomSeats}
                            onChange={(event) => setEditCustomSeats(event.target.value)}
                          />
                        </label>
                      ) : null}
                      {error ? <p className="error-text">{error}</p> : null}
                      <button className="primary-btn" type="submit">
                        Save changes
                      </button>
                      <button className="ghost-btn" type="button" onClick={() => setEditing(false)}>
                        Cancel edit
                      </button>
                    </form>
                  ) : (
                    <button className="soft-btn" type="button" onClick={() => startEdit(selectedGame)}>
                      Edit
                    </button>
                  )
                ) : null}
                <p>Going: {namesFor(selectedGame.invites, "going")}</p>
                {selectedGame.createdBy !== user.id &&
                !selectedGame.invites.some((invite) => invite.userId === user.id) ? (
                  selectedGame.myInviteRequest === "pending" ? (
                    <p className="font-extrabold text-jade">Invite requested</p>
                  ) : (
                  <button
                    className="primary-btn"
                    type="button"
                    onClick={async () => {
                      setError("");
                      try {
                        const updated = await browserApi.requestInvite(token, selectedGame.id);
                        setSelectedGame(updated);
                        await refresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not request an invite.");
                      }
                    }}
                  >
                    Request invite
                  </button>
                  )
                ) : (
                <>
                <div className="rsvp-row mt-2" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                  {(["going", "maybe", "waitlist", "cant"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className="soft-btn"
                      onClick={async () => {
                        setError("");
                        try {
                          const updated = await browserApi.rsvp(token, selectedGame.id, status);
                          setSelectedGame(updated);
                          await refresh();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Could not save that RSVP.");
                        }
                      }}
                    >
                      {status === "cant" ? "Can't" : status === "waitlist" ? "Waiting room" : status}
                    </button>
                  ))}
                </div>
                <p>Going: {namesFor(selectedGame.invites, "going")}</p>
                <p>Maybe: {namesFor(selectedGame.invites, "maybe")}</p>
                <p>Waiting room: {namesFor(selectedGame.invites, "waitlist")}</p>
                <p>Can&apos;t: {namesFor(selectedGame.invites, "cant")}</p>
                <p>Invited: {namesFor(selectedGame.invites, "invited")}</p>
                {selectedGame.invites.some((invite) => invite.userId === user.id && invite.status === "going") ? (
                  <button
                    className="ghost-btn"
                    type="button"
                    onClick={async () => {
                      setError("");
                      try {
                        const updated = await browserApi.rsvp(token, selectedGame.id, "cant");
                        setSelectedGame(updated);
                        await refresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not cancel attendance.");
                      }
                    }}
                  >
                    Cancel attendance
                  </button>
                ) : null}
                {selectedGame.createdBy === user.id ? (
                  <>
                    {selectedGame.inviteRequests.map((request) => (
                      <div key={request.userId} className="flex items-center justify-between gap-2">
                        <p>
                          {request.displayName} @{request.username}
                        </p>
                        <div className="flex gap-2">
                          <button
                            className="soft-btn"
                            type="button"
                            onClick={async () => {
                              const updated = await browserApi.respondInviteRequest(
                                token,
                                selectedGame.id,
                                request.userId,
                                "approve",
                              );
                              setSelectedGame(updated);
                              await refresh();
                            }}
                          >
                            Approve
                          </button>
                          <button
                            className="ghost-btn"
                            type="button"
                            onClick={async () => {
                              const updated = await browserApi.respondInviteRequest(
                                token,
                                selectedGame.id,
                                request.userId,
                                "decline",
                              );
                              setSelectedGame(updated);
                              await refresh();
                            }}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                    <form
                      className="mt-2 grid gap-2"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        if (!winnerIds.length) {
                          setError("Pick at least one winner.");
                          return;
                        }
                        await browserApi.saveResult(token, selectedGame.id, {
                          winnerKind: "individual",
                          winners: selectedWinners(selectedGame),
                          notes: "Logged from the test app.",
                        });
                        await refresh();
                        setSelectedGame(null);
                        setTab("history");
                      }}
                    >
                      <p className="font-extrabold text-jade-deep">Winners</p>
                      {winnerChoices(selectedGame).map((invite) => (
                        <label key={invite.userId} className="flex min-h-11 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={winnerIds.includes(invite.userId)}
                            onChange={() => toggleWinner(invite.userId)}
                          />
                          {invite.displayName}
                        </label>
                      ))}
                      <button className="primary-btn" type="submit">
                        Log winners
                      </button>
                    </form>
                    <button
                      className="ghost-btn"
                      type="button"
                      onClick={async () => {
                        await browserApi.endGame(token, selectedGame.id);
                        await refresh();
                        setTab("history");
                      }}
                    >
                      Mark night over
                    </button>
                  </>
                ) : null}
                </>
                )}
                <button
                  className="ghost-btn"
                  type="button"
                  onClick={() => {
                    setSelectedGame(null);
                    setEditing(false);
                  }}
                >
                  Close
                </button>
              </section>
            ) : null}
          </section>
        ) : null}

        {tab === "history" ? (
          <section className="mt-5">
            <div className="history-toggle">
              <button
                type="button"
                className={historyView === "history" ? "active" : ""}
                onClick={() => setHistoryView("history")}
              >
                Game History
              </button>
              <button
                type="button"
                className={historyView === "leaderboard" ? "active" : ""}
                onClick={() => setHistoryView("leaderboard")}
              >
                Leaderboard
              </button>
            </div>
            {historyView === "leaderboard" ? (
              <div className="mt-4">
                <LeaderboardPanel board={leaderboard} />
              </div>
            ) : (
              <>
            <div className="card mt-4 p-4">
              <p className="text-lg font-bold text-jade-deep">Your table record</p>
              <div className="stat-grid mt-3">
                <div className="stat-pill">
                  <span className="label">Nights attended</span>
                  <span className="value">{stats.nightsAttended}</span>
                </div>
                <div className="stat-pill">
                  <span className="label">Nights logged</span>
                  <span className="value">{stats.nightsLogged}</span>
                </div>
                <div className="stat-pill">
                  <span className="label">Games played</span>
                  <span className="value">{stats.gamesPlayed}</span>
                </div>
                <div className="stat-pill gold">
                  <span className="label">Wins</span>
                  <span className="value">{stats.wins}</span>
                </div>
                <div className="stat-pill">
                  <span className="label">Losses</span>
                  <span className="value">{stats.losses}</span>
                </div>
                <div className="stat-pill">
                  <span className="label">Ties</span>
                  <span className="value">{stats.ties}</span>
                </div>
              </div>
              <p className="mt-3 font-extrabold text-jade">Win percentage: {stats.winPercent}%</p>
            </div>
            {history.length === 0 ? (
              <EmptyState title="No finished game nights yet" detail="Log winners after a night and the recap will land here." />
            ) : null}
            <div className="mt-3 grid gap-3">
              {history.map((game) => {
                const gamesLogged = nightGamesLogged(game);
                return (
                  <button key={game.id} type="button" className="card game-card" onClick={() => openGame(game)}>
                    <div className="game-card-top">
                      <DateBadge game={game} />
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-bold text-jade-deep">{game.title}</p>
                        <p className="text-muted">{game.gameDate}</p>
                        <div className="winner-ribbon">🏆 {winnerLine(game)}</div>
                      </div>
                    </div>
                    <div className="pill-row">
                      <span className="pill pill-open">{gamesLogged === null ? "No games logged yet" : `${gamesLogged} game${gamesLogged === 1 ? "" : "s"} logged`}</span>
                      {game.playerStats.slice(0, 3).map((entry) => (
                        <span key={entry.userId} className="pill pill-friends">
                          {entry.displayName}: {entry.wins}W {entry.losses}L {entry.ties}T
                        </span>
                      ))}
                    </div>
                    {nightRecapLines(game).map((line) => (
                      <p key={line} className="mt-1 text-muted">
                        {line}
                      </p>
                    ))}
                    <p className="text-muted">Attended: {attendedNames(game)}</p>
                    <p className="font-extrabold text-jade">{seatLine(game)}</p>
                  </button>
                );
              })}
            </div>
            {selectedGame && gameIsOver(selectedGame) ? (
              <section className="card mt-4 grid gap-2 p-4">
                <p className="text-lg font-bold text-jade-deep">{selectedGame.title}</p>
                <p className="text-muted">{selectedGame.gameDate}</p>
                <div className="winner-ribbon">🏆 {winnerLine(selectedGame)}</div>
                {nightRecapLines(selectedGame).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p>Attended: {attendedNames(selectedGame)}</p>
                <p>Going: {namesFor(selectedGame.invites, "going")}</p>
                <p>Maybe: {namesFor(selectedGame.invites, "maybe")}</p>
                <p>Waiting room: {namesFor(selectedGame.invites, "waitlist")}</p>
                <p>Can&apos;t: {namesFor(selectedGame.invites, "cant")}</p>
                <p>Invited: {namesFor(selectedGame.invites, "invited")}</p>
                {selectedGame.createdBy === user.id && !selectedGame.result ? (
                  <form
                    className="mt-2 grid gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (!winnerIds.length) {
                        setError("Pick at least one winner.");
                        return;
                      }
                      await browserApi.saveResult(token, selectedGame.id, {
                        winnerKind: "individual",
                        winners: selectedWinners(selectedGame),
                        notes: "Logged from the test app.",
                      });
                      await refresh();
                    }}
                  >
                    <p className="font-extrabold text-jade-deep">Winners</p>
                    {winnerChoices(selectedGame).map((invite) => (
                      <label key={invite.userId} className="flex min-h-11 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={winnerIds.includes(invite.userId)}
                          onChange={() => toggleWinner(invite.userId)}
                        />
                        {invite.displayName}
                      </label>
                    ))}
                    <button className="primary-btn" type="submit">
                      Log winners
                    </button>
                  </form>
                ) : null}
                {selectedGame.myStats?.enteredByHost && selectedGame.createdBy !== user.id ? (
                  <p className="font-extrabold text-jade-deep">Recorded by host</p>
                ) : null}
                {canLogStats && (selectedGame.createdBy === user.id || !selectedGame.myStats?.enteredByHost) ? (
                  <form
                    className="mt-2 grid gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      setError("");
                      try {
                        const recorded = Number(wins) + Number(losses) + Number(ties);
                        const played = gamesPlayed === "" ? recorded : Number(gamesPlayed);
                        const updated = await browserApi.saveStats(token, selectedGame.id, {
                          gamesPlayed: played,
                          wins: Number(wins),
                          losses: Number(losses),
                          ties: Number(ties),
                          ...(selectedGame.createdBy === user.id && statsUserId ? { userId: statsUserId } : {}),
                        });
                        setSelectedGame(updated);
                        fillStatsForm(updated);
                        await refresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not save those stats.");
                      }
                    }}
                  >
                    <p className="font-extrabold text-jade-deep">
                      {selectedGame.createdBy === user.id ? "Stats for this night" : "Your stats for this night"}
                    </p>
                    {selectedGame.createdBy === user.id ? (
                      <label className="field">
                        <span>Player</span>
                        <select
                          value={statsUserId}
                          onChange={(event) => {
                            const nextId = event.target.value;
                            setStatsUserId(nextId);
                            const entry = selectedGame.playerStats.find((item) => item.userId === nextId);
                            setGamesPlayed(String(entry?.gamesPlayed ?? 0));
                            setWins(String(entry?.wins ?? 0));
                            setLosses(String(entry?.losses ?? 0));
                            setTies(String(entry?.ties ?? 0));
                          }}
                        >
                          {selectedGame.invites
                            .filter((invite) => invite.status === "going")
                            .map((invite) => (
                              <option key={invite.userId} value={invite.userId}>
                                {invite.displayName}
                              </option>
                            ))}
                        </select>
                      </label>
                    ) : null}
                    <label className="field">
                      <span>Games played</span>
                      <input inputMode="numeric" value={gamesPlayed} onChange={(event) => setGamesPlayed(event.target.value)} />
                    </label>
                    <label className="field">
                      <span>Wins</span>
                      <input inputMode="numeric" value={wins} onChange={(event) => setWins(event.target.value)} />
                    </label>
                    <label className="field">
                      <span>Losses</span>
                      <input inputMode="numeric" value={losses} onChange={(event) => setLosses(event.target.value)} />
                    </label>
                    <label className="field">
                      <span>Ties</span>
                      <input inputMode="numeric" value={ties} onChange={(event) => setTies(event.target.value)} />
                    </label>
                    <button className="primary-btn" type="submit">
                      {selectedGame.createdBy === user.id ? "Save player stats" : selectedGame.myStats ? "Update my stats" : "Save my stats"}
                    </button>
                    {selectedGame.createdBy === user.id && statsUserId ? (
                      <button
                        className="ghost-btn"
                        type="button"
                        onClick={async () => {
                          setError("");
                          try {
                            const updated = await browserApi.saveStats(token, selectedGame.id, {
                              userId: statsUserId,
                              clear: true,
                            });
                            setSelectedGame(updated);
                            setGamesPlayed("0");
                            setWins("0");
                            setLosses("0");
                            setTies("0");
                            await refresh();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not clear those stats.");
                          }
                        }}
                      >
                        Clear player stats
                      </button>
                    ) : null}
                  </form>
                ) : null}
                <button className="ghost-btn" type="button" onClick={() => setSelectedGame(null)}>
                  Close
                </button>
              </section>
            ) : null}
              </>
            )}
          </section>
        ) : null}

        {tab === "friends" ? (
          <section className="mt-5">
            <div className="card p-4">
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
            </div>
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

            <h2 className="page-heading mt-6 text-xl font-bold">Requests</h2>
            {requests.length === 0 ? <EmptyState title="No friend requests" detail="Incoming and outgoing requests will show here." /> : null}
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

            <h2 className="page-heading mt-6 text-xl font-bold">Friends</h2>
            {friends.length === 0 ? <EmptyState title="No friends yet" detail="Search a username above and send a request." /> : null}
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
            <ThemePicker
              theme={theme}
              onTheme={(next) => {
                setTheme(next);
                applyTheme(next);
              }}
            />
            <p className="mt-5 text-lg font-bold text-jade-deep">{user.displayName}</p>
            <p className="text-muted">@{user.username}</p>
            <p className="mt-2 text-muted">{user.email ? `Email: ${user.email}` : "No email on this account yet."}</p>
            {emailConfigured === false ? (
              <p className="mt-2 text-muted">
                Live email sending is not set up yet. You can still save an email and notification choices.
              </p>
            ) : null}
            <form
              className="mt-4 grid gap-3"
              onSubmit={async (event) => {
                event.preventDefault();
                setError("");
                setNotice("");
                try {
                  const result = await browserApi.saveEmail(token, accountEmail);
                  setUser(result.user);
                  setAccountEmail(result.user.email ?? "");
                  setNotice("Email saved.");
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not save that email.");
                }
              }}
            >
              <label className="field">
                <span>{user.email ? "Update email" : "Add email"}</span>
                <input
                  autoCapitalize="none"
                  type="email"
                  value={accountEmail}
                  onChange={(event) => setAccountEmail(event.target.value)}
                />
              </label>
              <button className="soft-btn" type="submit">
                Save email
              </button>
            </form>
            <form
              className="mt-4 grid gap-3"
              onSubmit={async (event) => {
                event.preventDefault();
                setError("");
                setNotice("");
                try {
                  await browserApi.changePassword(token, currentPassword, nextPassword);
                  setCurrentPassword("");
                  setNextPassword("");
                  setNotice("Password updated.");
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not change that password.");
                }
              }}
            >
              <label className="field">
                <span>Current password</span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </label>
              <label className="field">
                <span>New password</span>
                <input type="password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} />
              </label>
              <button className="soft-btn" type="submit">
                Change password
              </button>
            </form>
            <div className="mt-4 grid gap-2">
              <p className="font-extrabold text-jade-deep">Email notifications</p>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={user.emailNotificationsEnabled !== false}
                  onChange={async (event) => {
                    try {
                      const result = await browserApi.saveEmailPreferences(token, {
                        emailNotificationsEnabled: event.target.checked,
                      });
                      setUser(result.user);
                      setEmailConfigured(result.emailConfigured);
                      setNotice(event.target.checked ? "Email notifications on." : "None at all. Recovery emails still work if you ask.");
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not save email settings.");
                    }
                  }}
                />
                {user.emailNotificationsEnabled === false ? "None at all" : "Email notifications on"}
              </label>
              <p className="text-muted">
                Turn this off for no notification emails. Forgot username and forgot password emails still send when you
                ask for them.
              </p>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={user.emailWaitlistAlerts !== false}
                  disabled={user.emailNotificationsEnabled === false}
                  onChange={async (event) => {
                    try {
                      const result = await browserApi.saveEmailPreferences(token, {
                        emailWaitlistAlerts: event.target.checked,
                      });
                      setUser(result.user);
                      setEmailConfigured(result.emailConfigured);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not save email settings.");
                    }
                  }}
                />
                Waiting room open-spot alerts
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={user.emailInviteUpdates !== false}
                  disabled={user.emailNotificationsEnabled === false}
                  onChange={async (event) => {
                    try {
                      const result = await browserApi.saveEmailPreferences(token, {
                        emailInviteUpdates: event.target.checked,
                      });
                      setUser(result.user);
                      setEmailConfigured(result.emailConfigured);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not save email settings.");
                    }
                  }}
                />
                Game invites and invite requests
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={user.emailFriendRequests !== false}
                  disabled={user.emailNotificationsEnabled === false}
                  onChange={async (event) => {
                    try {
                      const result = await browserApi.saveEmailPreferences(token, {
                        emailFriendRequests: event.target.checked,
                      });
                      setUser(result.user);
                      setEmailConfigured(result.emailConfigured);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not save email settings.");
                    }
                  }}
                />
                Friend requests
              </label>
            </div>
            <div className="mt-4 grid gap-2">
              <p className="font-extrabold text-jade-deep">Push notifications</p>
              <p className="text-muted">This device: {pushStatus}</p>
              {pushHint ? <p className="text-muted">{pushHint}</p> : null}
              <button
                className="soft-btn"
                type="button"
                onClick={async () => {
                  setError("");
                  setNotice("");
                  try {
                    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
                      setPushStatus("Not enabled");
                      setError("This browser cannot receive push notifications.");
                      return;
                    }
                    const registration = await navigator.serviceWorker.ready;
                    const existing = await registration.pushManager.getSubscription();
                    if (existing) {
                      await browserApi.unsubscribePush(token, existing.endpoint);
                      await existing.unsubscribe();
                      setPushStatus("Not enabled");
                      setNotice("Push turned off on this device.");
                      return;
                    }
                    const permission = await Notification.requestPermission();
                    if (permission !== "granted") {
                      setPushStatus(permission === "denied" ? "Blocked" : "Not enabled");
                      return;
                    }
                    const { publicKey } = await browserApi.vapidKey();
                    const padding = "=".repeat((4 - (publicKey.length % 4)) % 4);
                    const raw = atob((publicKey + padding).replace(/-/g, "+").replace(/_/g, "/"));
                    const key = Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
                    const subscription = await registration.pushManager.subscribe({
                      userVisibleOnly: true,
                      applicationServerKey: key,
                    });
                    await browserApi.subscribePush(token, subscription.toJSON() as Record<string, unknown>);
                    setPushStatus("Enabled");
                    setNotice("Push enabled on this device.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not update push on this device.");
                  }
                }}
              >
                {pushStatus === "Enabled" ? "Disable push on this device" : "Enable push on this device"}
              </button>
              {pushStatus === "Enabled" ? (
                <button
                  className="ghost-btn"
                  type="button"
                  onClick={async () => {
                    setError("");
                    try {
                      await browserApi.testPush(token);
                      setNotice("Test push sent.");
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not send a test push.");
                    }
                  }}
                >
                  Send test push
                </button>
              ) : null}
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={pushPrefs.pushNotificationsEnabled}
                  onChange={async (event) => {
                    const prefs = await browserApi.savePushPreferences(token, {
                      pushNotificationsEnabled: event.target.checked,
                    });
                    setPushPrefs(prefs);
                  }}
                />
                {pushPrefs.pushNotificationsEnabled ? "Push notifications on" : "None at all"}
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={pushPrefs.pushWaitlistAlerts}
                  disabled={!pushPrefs.pushNotificationsEnabled}
                  onChange={async (event) => {
                    const prefs = await browserApi.savePushPreferences(token, { pushWaitlistAlerts: event.target.checked });
                    setPushPrefs(prefs);
                  }}
                />
                Waiting room open-spot alerts
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={pushPrefs.pushInviteUpdates}
                  disabled={!pushPrefs.pushNotificationsEnabled}
                  onChange={async (event) => {
                    const prefs = await browserApi.savePushPreferences(token, { pushInviteUpdates: event.target.checked });
                    setPushPrefs(prefs);
                  }}
                />
                Game invites and invite requests
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={pushPrefs.pushFriendRequests}
                  disabled={!pushPrefs.pushNotificationsEnabled}
                  onChange={async (event) => {
                    const prefs = await browserApi.savePushPreferences(token, { pushFriendRequests: event.target.checked });
                    setPushPrefs(prefs);
                  }}
                />
                Friend requests
              </label>
            </div>
            {error ? <p className="error-text mt-3">{error}</p> : null}
            {notice ? <p className="notice-text mt-3">{notice}</p> : null}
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

      <nav className="bottom-nav">
        {(["games", "history", "friends", "account"] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={`nav-btn ${tab === item ? "active" : ""}`}
            aria-current={tab === item ? "page" : undefined}
            onClick={() => {
              setTab(item);
              setSelectedGame(null);
            }}
          >
            <NavIcon tab={item} />
            {item === "games" ? "Games" : item === "history" ? "History" : item === "friends" ? "Friends" : "Account"}
          </button>
        ))}
      </nav>
    </div>
  );
}

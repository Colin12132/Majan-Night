import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "./src/api";
import { clearToken, loadToken, saveToken } from "./src/storage";
import type { FriendRequest, Game, User } from "./src/types";

type Tab = "games" | "friends" | "account";
type AuthMode = "login" | "register";

const colors = {
  ivory: "#F6F0E4",
  paper: "#FFFAF1",
  ink: "#24312B",
  muted: "#5D6B64",
  jade: "#1B4D3E",
  gold: "#8A6A2F",
  line: "#E4D8C4",
};

export default function App() {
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
  const [gameDate, setGameDate] = useState("");
  const [gameTime, setGameTime] = useState("19:00");
  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [inviteIds, setInviteIds] = useState<string[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);

  async function refresh(nextToken = token) {
    if (!nextToken) return;
    const [gameData, friendData] = await Promise.all([api.games(nextToken), api.friends(nextToken)]);
    setGames(gameData.games);
    setFriends(friendData.friends);
    setRequests(friendData.requests);
  }

  useEffect(() => {
    (async () => {
      try {
        const stored = await loadToken();
        if (!stored) return;
        const me = await api.me(stored);
        setToken(stored);
        setUser(me.user);
        await refresh(stored);
      } catch {
        await clearToken();
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const upcoming = useMemo(() => games.filter((game) => !game.result), [games]);
  const history = useMemo(() => games.filter((game) => game.result), [games]);

  async function submitAuth() {
    setError("");
    try {
      const result =
        authMode === "register"
          ? await api.register(username, displayName, password)
          : await api.login(username, password);
      await saveToken(result.token);
      setToken(result.token);
      setUser(result.user);
      setPassword("");
      await refresh(result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    }
  }

  async function signOut() {
    if (token) await api.logout(token).catch(() => undefined);
    await clearToken();
    setToken(null);
    setUser(null);
    setGames([]);
    setFriends([]);
    setRequests([]);
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.screen}>
        <ActivityIndicator color={colors.jade} />
      </SafeAreaView>
    );
  }

  if (!user || !token) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.kicker}>Your table, your friends</Text>
          <Text style={styles.title}>Majan Night</Text>
          <Text style={styles.subtitle}>Create an account, add friends, and invite them to the games you host.</Text>
          <View style={styles.switchRow}>
            <Pressable style={[styles.switchBtn, authMode === "login" && styles.switchActive]} onPress={() => setAuthMode("login")}>
              <Text style={styles.switchText}>Sign in</Text>
            </Pressable>
            <Pressable style={[styles.switchBtn, authMode === "register" && styles.switchActive]} onPress={() => setAuthMode("register")}>
              <Text style={styles.switchText}>Create account</Text>
            </Pressable>
          </View>
          <TextInput style={styles.input} autoCapitalize="none" placeholder="Username" value={username} onChangeText={setUsername} />
          {authMode === "register" ? (
            <TextInput style={styles.input} placeholder="Name friends will see" value={displayName} onChangeText={setDisplayName} />
          ) : null}
          <TextInput style={styles.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable style={styles.primary} onPress={submitAuth}>
            <Text style={styles.primaryText}>{authMode === "register" ? "Create account" : "Sign in"}</Text>
          </Pressable>
        </ScrollView>
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>Signed in as {user.displayName}</Text>
        <Text style={styles.title}>Majan Night</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {tab === "games" ? (
          <View>
            <Pressable style={styles.primary} onPress={() => setCreating((value) => !value)}>
              <Text style={styles.primaryText}>{creating ? "Close" : "Host a game night"}</Text>
            </Pressable>
            {creating ? (
              <View style={styles.card}>
                <TextInput style={styles.input} placeholder="Title" value={title} onChangeText={setTitle} />
                <TextInput style={styles.input} placeholder="Date YYYY-MM-DD" value={gameDate} onChangeText={setGameDate} />
                <TextInput style={styles.input} placeholder="Time HH:MM" value={gameTime} onChangeText={setGameTime} />
                <TextInput style={styles.input} placeholder="Location" value={locationName} onChangeText={setLocationName} />
                <TextInput style={styles.input} placeholder="Address" value={address} onChangeText={setAddress} />
                <TextInput style={styles.input} placeholder="Notes" value={notes} onChangeText={setNotes} />
                <Text style={styles.section}>Invite friends</Text>
                {friends.map((friend) => {
                  const selected = inviteIds.includes(friend.id);
                  return (
                    <Pressable
                      key={friend.id}
                      style={[styles.friendRow, selected && styles.friendSelected]}
                      onPress={() =>
                        setInviteIds((current) =>
                          current.includes(friend.id) ? current.filter((id) => id !== friend.id) : [...current, friend.id],
                        )
                      }
                    >
                      <Text style={styles.friendName}>{friend.displayName}</Text>
                      <Text style={styles.muted}>@{friend.username}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={styles.primary}
                  onPress={async () => {
                    setError("");
                    try {
                      await api.createGame(token, {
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
                      await refresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not save that game.");
                    }
                  }}
                >
                  <Text style={styles.primaryText}>Save and send invites</Text>
                </Pressable>
              </View>
            ) : null}

            <Text style={styles.section}>Upcoming</Text>
            {upcoming.length === 0 ? <Text style={styles.muted}>No upcoming games yet. Host one and invite friends.</Text> : null}
            {upcoming.map((game) => (
              <Pressable key={game.id} style={styles.card} onPress={() => setSelectedGame(game)}>
                <Text style={styles.cardTitle}>{game.title}</Text>
                <Text style={styles.muted}>
                  {game.gameDate} · {game.gameTime}
                </Text>
                <Text>
                  {game.hostName} at {game.locationName}
                </Text>
                <Text style={styles.going}>
                  {game.invites.filter((invite) => invite.status === "going").length} going · {game.invites.length} invited
                </Text>
              </Pressable>
            ))}

            <Text style={styles.section}>History</Text>
            {history.map((game) => (
              <View key={game.id} style={styles.card}>
                <Text style={styles.cardTitle}>{game.title}</Text>
                <Text style={styles.muted}>{game.gameDate}</Text>
                <Text>
                  {game.result?.winnerKind === "team"
                    ? `${game.result.teamName} won`
                    : `${game.result?.winners.map((winner) => winner.name).join(" & ")} won`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {tab === "friends" ? (
          <View>
            <TextInput
              style={styles.input}
              autoCapitalize="none"
              placeholder="Search username"
              value={friendQuery}
              onChangeText={async (value) => {
                setFriendQuery(value);
                if (value.trim().length < 2) {
                  setSearchHits([]);
                  return;
                }
                try {
                  const result = await api.searchUsers(token, value.trim());
                  setSearchHits(result.users);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Search failed.");
                }
              }}
            />
            {searchHits.map((hit) => (
              <View key={hit.id} style={styles.friendRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.friendName}>{hit.displayName}</Text>
                  <Text style={styles.muted}>@{hit.username}</Text>
                </View>
                <Pressable
                  style={styles.smallBtn}
                  onPress={async () => {
                    try {
                      await api.requestFriend(token, hit.username);
                      setFriendQuery("");
                      setSearchHits([]);
                      await refresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not send request.");
                    }
                  }}
                >
                  <Text style={styles.smallBtnText}>Add</Text>
                </Pressable>
              </View>
            ))}

            <Text style={styles.section}>Requests</Text>
            {requests.map((request) => (
              <View key={request.id} style={styles.friendRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.friendName}>{request.user.displayName}</Text>
                  <Text style={styles.muted}>
                    @{request.user.username} · {request.direction}
                  </Text>
                </View>
                {request.direction === "incoming" ? (
                  <Pressable
                    style={styles.smallBtn}
                    onPress={async () => {
                      await api.respondFriend(token, request.id, "accept");
                      await refresh();
                    }}
                  >
                    <Text style={styles.smallBtnText}>Accept</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.muted}>Pending</Text>
                )}
              </View>
            ))}

            <Text style={styles.section}>Friends</Text>
            {friends.map((friend) => (
              <View key={friend.id} style={styles.friendRow}>
                <View>
                  <Text style={styles.friendName}>{friend.displayName}</Text>
                  <Text style={styles.muted}>@{friend.username}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {tab === "account" ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{user.displayName}</Text>
            <Text style={styles.muted}>@{user.username}</Text>
            <Text style={[styles.muted, { marginTop: 12 }]}>
              Only you and the friends you invite can see a game you host. A website link is not enough to change someone
              else&apos;s schedule.
            </Text>
            <Pressable style={styles.primary} onPress={signOut}>
              <Text style={styles.primaryText}>Sign out</Text>
            </Pressable>
          </View>
        ) : null}

        {selectedGame ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{selectedGame.title}</Text>
            <Text style={styles.muted}>
              {selectedGame.gameDate} · {selectedGame.gameTime}
            </Text>
            <Text>
              {selectedGame.locationName}
              {selectedGame.address ? ` · ${selectedGame.address}` : ""}
            </Text>
            {selectedGame.notes ? <Text style={styles.muted}>{selectedGame.notes}</Text> : null}
            <View style={styles.rsvpRow}>
              {(["going", "maybe", "cant"] as const).map((status) => (
                <Pressable
                  key={status}
                  style={styles.smallBtn}
                  onPress={async () => {
                    const updated = await api.rsvp(token, selectedGame.id, status);
                    setSelectedGame(updated);
                    await refresh();
                  }}
                >
                  <Text style={styles.smallBtnText}>{status === "cant" ? "Can't" : status}</Text>
                </Pressable>
              ))}
            </View>
            {selectedGame.invites.map((invite) => (
              <Text key={invite.userId} style={styles.muted}>
                {invite.displayName}: {invite.status}
              </Text>
            ))}
            {selectedGame.createdBy === user.id ? (
              <Pressable
                style={styles.primary}
                onPress={async () => {
                  const winner = selectedGame.invites.find((invite) => invite.status === "going") ?? {
                    userId: user.id,
                    displayName: user.displayName,
                  };
                  const updated = await api.saveResult(token, selectedGame.id, {
                    winnerKind: "individual",
                    winners: [{ friendId: winner.userId, name: winner.displayName }],
                    notes: "Logged from the app.",
                  });
                  setSelectedGame(updated);
                  await refresh();
                }}
              >
                <Text style={styles.primaryText}>Log first going player as winner</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.secondary} onPress={() => setSelectedGame(null)}>
              <Text>Close</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.tabs}>
        {(["games", "friends", "account"] as const).map((item) => (
          <Pressable key={item} style={[styles.tab, tab === item && styles.tabActive]} onPress={() => setTab(item)}>
            <Text style={styles.tabText}>{item === "games" ? "Games" : item === "friends" ? "Friends" : "Account"}</Text>
          </Pressable>
        ))}
      </View>
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 20, paddingBottom: 120 },
  kicker: { color: colors.gold, fontWeight: "800", letterSpacing: 1.2, textTransform: "uppercase" },
  title: { fontSize: 36, color: colors.jade, fontWeight: "700", marginTop: 4 },
  subtitle: { color: colors.muted, marginTop: 8, marginBottom: 16, fontSize: 16 },
  section: { marginTop: 20, marginBottom: 8, fontSize: 20, color: colors.jade, fontWeight: "700" },
  card: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
    gap: 6,
  },
  cardTitle: { fontSize: 20, color: colors.jade, fontWeight: "700" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: "white",
    paddingHorizontal: 12,
    marginTop: 10,
    fontSize: 16,
  },
  primary: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.jade,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  primaryText: { color: "white", fontWeight: "800" },
  secondary: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  error: { color: "#8A4B3A", marginTop: 10, fontWeight: "700" },
  muted: { color: colors.muted },
  going: { color: colors.jade, fontWeight: "800" },
  switchRow: { flexDirection: "row", backgroundColor: "#EFE6D4", borderRadius: 16, padding: 4, marginTop: 8 },
  switchBtn: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  switchActive: { backgroundColor: "white" },
  switchText: { fontWeight: "800", color: colors.ink },
  friendRow: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  friendSelected: { borderColor: colors.jade, backgroundColor: "#DCE8E1" },
  friendName: { fontWeight: "800", color: colors.ink },
  smallBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#DCE8E1",
    alignItems: "center",
    justifyContent: "center",
  },
  smallBtnText: { color: colors.jade, fontWeight: "800" },
  rsvpRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  tabs: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    padding: 10,
    gap: 8,
  },
  tab: { flex: 1, minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: "#DCE8E1" },
  tabText: { fontWeight: "800", color: colors.jade },
});

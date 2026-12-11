"use client";

import type { FriendRequestSource, GameId, ProfileAvatar } from "@zandar/shared-types";

import { getAuthInstance } from "@/lib/auth";
import { getGuestId } from "@/lib/guestId";
import { analyticsPlatform } from "@/lib/platform";
import { authed, fetchMe, peekMe } from "@/lib/profile";

/** Odnos iz ugla gledaoca (apps/server/src/profile/friends.ts). */
export type Relation = "self" | "blocked" | "friends" | "outgoing" | "incoming" | "none";

export type FriendEntry = { profileId: string; nickname: string; avatar: ProfileAvatar | null };
export type SearchResult = FriendEntry & { relation: Relation };

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`friends_${res.status}`);
  return (await res.json()) as T;
}

/** R14 „Nedavno za stolom": igra i kad, uz odnos (`none` = Dodaj, `outgoing` = Poslato). */
export type RecentEntry = FriendEntry & { game: GameId; at: number; relation: "none" | "outgoing" };

/** `recent` od SPEC_PRIJATELJI_SA_STOLA; stariji server ga ne šalje. */
export type FriendsData = { friends: FriendEntry[]; incoming: FriendEntry[]; recent?: RecentEntry[] };

/**
 * Zadnja lista u ovoj sesiji, vezana za `uid` — povratak na tab je pokaže
 * odmah, a svjež odgovor je zamijeni. Drugi nalog (prijava/odjava mijenja
 * `peekMe`) nikad ne vidi tuđu listu.
 */
let cachedFriends: { uid: string; data: FriendsData } | null = null;

/** R8: poslije brisanja profila gosta lista više ne važi. */
export function forgetFriends(): void {
  cachedFriends = null;
}

export function peekFriends(): FriendsData | null {
  const me = peekMe();
  return cachedFriends && me && cachedFriends.uid === me.uid ? cachedFriends.data : null;
}

/** §6.6: prijatelji po abecedi i dolazni zahtjevi (D4). */
export async function fetchFriends(): Promise<FriendsData> {
  const data = await json<FriendsData>(await authed("/api/friends"));
  const me = peekMe();
  if (me) cachedFriends = { uid: me.uid, data };
  return data;
}

let prefetched = false;

/**
 * Tiho učitavanje profila i liste prijatelja (jednom po sesiji), da prvi
 * ulazak u Prijatelji ne čeka mrežu. Samo za POSTOJEĆEG igrača sa nadimkom
 * (nalog ili gost, SPEC_PRIJATELJI_SA_STOLA R2): nikad ne pravi gosta
 * (`authed` bi ga napravio).
 */
export async function prefetchFriends(): Promise<void> {
  if (prefetched) return;
  prefetched = true;
  try {
    const auth = await getAuthInstance();
    if (!auth) return;
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return;
    const me = await fetchMe();
    if (!me.nickname) return;
    await fetchFriends();
  } catch {
    // Samo ubrzanje: ekran ionako učitava sam.
  }
}

/** D2: prefiks nadimka, najmanje 3 znaka. */
export async function searchPlayers(q: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const res = await authed(`/api/players/search?q=${encodeURIComponent(q)}`, signal ? { signal } : {});
  return (await json<{ results: SearchResult[] }>(res)).results;
}

const id = (profileId: string) => encodeURIComponent(profileId);

/** Ko šalje (analitika, R0) — server ga ne čuva, samo pripisuje događaj. */
function identity() {
  return { guestId: getGuestId(), platform: analyticsPlatform };
}

/** `source`/`game` (R0): odakle je zahtjev poslat; server ih čuva na zahtjevu. */
export async function sendFriendRequest(
  profileId: string,
  from: { source: FriendRequestSource; game?: GameId },
): Promise<Relation> {
  const res = await authed("/api/friend-requests", {
    method: "POST",
    body: JSON.stringify({ profileId, ...from, ...identity() }),
  });
  return (await json<{ relation: Relation }>(res)).relation;
}

export async function acceptFriendRequest(profileId: string): Promise<Relation> {
  return (
    await json<{ relation: Relation }>(
      await authed(`/api/friend-requests/${id(profileId)}/accept`, { method: "POST", body: JSON.stringify(identity()) }),
    )
  ).relation;
}

/** R3: odnos prema igračima sa kraja partije, jednim pozivom (najviše 8). */
export async function fetchRelations(profileIds: readonly string[]): Promise<Record<string, Relation>> {
  if (profileIds.length === 0) return {};
  const res = await authed(`/api/relations?ids=${profileIds.slice(0, 8).map(encodeURIComponent).join(",")}`);
  return (await json<{ relations: Record<string, Relation> }>(res)).relations;
}

export async function declineFriendRequest(profileId: string): Promise<Relation> {
  return (await json<{ relation: Relation }>(await authed(`/api/friend-requests/${id(profileId)}/decline`, { method: "POST" }))).relation;
}

export async function cancelFriendRequest(profileId: string): Promise<Relation> {
  return (await json<{ relation: Relation }>(await authed(`/api/friend-requests/${id(profileId)}`, { method: "DELETE" }))).relation;
}

export async function removeFriend(profileId: string): Promise<Relation> {
  return (await json<{ relation: Relation }>(await authed(`/api/friends/${id(profileId)}`, { method: "DELETE" }))).relation;
}

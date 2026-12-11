import type { PublicPlayer } from "@zandar/shared-types";

import type { Relation } from "@/lib/friends";

/**
 * SPEC_PRIJATELJI_SA_STOLA R3 — radnja uz igrača u rezultatu na kraju partije.
 * Čista logika; prikaz je `components/friends/FriendOffer.tsx`.
 */
export type OfferAction = "add" | "sent" | "accept" | "friend" | "none";

/**
 * Odnos → radnja. Dok odnos ne stigne (`undefined`), dugme kaže „Dodaj":
 * server ionako odbija duplikat, a red se ne smije pomjerati kad odgovor
 * stigne (tabla, „Redoslijed i stanja").
 */
export function offerAction(relation: Relation | undefined): OfferAction {
  switch (relation) {
    case undefined:
    case "none":
      return "add";
    case "outgoing":
      return "sent";
    case "incoming":
      return "accept";
    case "friends":
      return "friend";
    default:
      // "blocked" i "self": bez dugmeta.
      return "none";
  }
}

/**
 * Ko u rezultatu dobija radnju: svaki DRUGI igrač sa `profileId`. Odluka je
 * SAMO po `profileId` (kao `usePlayerInfo`) — gost bez nadimka i bot su isti
 * `null`, pa ih ova lista ne razlikuje (HARD RULE 3 i 5). Redoslijed kao u
 * listi igrača, bez duplikata; server prima najviše 8.
 */
export function offerTargets(
  players: ReadonlyArray<Pick<PublicPlayer, "id" | "profileId"> | undefined>,
  myPlayerId: string,
): string[] {
  const out: string[] = [];
  for (const p of players) {
    const id = p?.profileId;
    if (!p || !id || p.id === myPlayerId || out.includes(id)) continue;
    out.push(id);
  }
  return out.slice(0, 8);
}

/** `quick` = brza igra; `host`/`guest` = privatni sto (analitika, `MatchMode`). */
export function matchModeOf(mode: "quick" | "host" | "guest"): "quick_play" | "private_room" {
  return mode === "quick" ? "quick_play" : "private_room";
}

/**
 * Bela, Tablić i Žandar u parovima (V4): strana sa bodovima, a ispod nje
 * njeni igrači. Strana sa jednim igračem je običan red.
 */
export type OfferSide = { key: string; place: number | null; score: number | null; playerIds: string[] };

/** Tvoja strana prva kad je mjesto isto; inače po mjestu (1. gore). */
export function orderSides(sides: readonly OfferSide[], myPlayerId: string): OfferSide[] {
  return [...sides].sort((a, b) => {
    const pa = a.place ?? 99;
    const pb = b.place ?? 99;
    if (pa !== pb) return pa - pb;
    const ma = a.playerIds.includes(myPlayerId) ? 0 : 1;
    const mb = b.playerIds.includes(myPlayerId) ? 0 : 1;
    return ma - mb;
  });
}

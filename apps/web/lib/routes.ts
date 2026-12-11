/**
 * Rute — jedan izvor istine za navigaciju.
 *
 * Query oblik (`/room?id=…`) je KANONSKI za in-app navigaciju: radi i u
 * WebView-u (Capacitor / `output: export` nema path routing na disku), pa web i
 * mobilni dijele jedan kod-put. Path oblik (`/room/:id`) ostaje samo na webu za
 * invite linkove (vidi `page.web.tsx` rute) i za deep link iz native shell-a.
 */

/** Javni web origin (kartaonica.com). Prazan lokalno → fallback na origin. */
const WEB_BASE = process.env.NEXT_PUBLIC_WEB_URL || "";

/** Oblik id-ja sobe. Sve što stiže izvana (link, push, referrer) prolazi kroz ovo. */
export const ROOM_ID = /^[a-z0-9]{1,32}$/i;

export function roomPath(roomId: string): string {
  return `/room?id=${encodeURIComponent(roomId)}`;
}

/**
 * Invite link koji se dijeli van aplikacije. MORA biti web origin — u WebView-u
 * je `window.location.origin` `https://localhost`, što daje mrtav link.
 */
export function inviteLink(roomId: string): string {
  return `${publicWebBase()}/room/${encodeURIComponent(roomId)}`;
}

/** Javni web origin za linkove koji idu van aplikacije (pozivnica, izazov). */
export function publicWebBase(): string {
  return WEB_BASE || (typeof window !== "undefined" ? window.location.origin : "");
}

/**
 * Id sobe iz linka koji je stigao IZVANA (App Link koji je otvorio aplikaciju,
 * adresna traka na webu). Prima oba oblika: invite `/room/:id` (i stari
 * `/zandar/room/:id`) i in-app `/room?id=`. Host se ne provjerava ovdje — koje
 * domene aplikacija uopšte prima određuje intent-filter u AndroidManifest-u.
 */
export function roomIdFromLink(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const match = /^\/(?:zandar\/)?room\/([^/]+)\/?$/.exec(parsed.pathname);
  const id = match
    ? match[1]
    : /^\/room\/?$/.test(parsed.pathname)
      ? parsed.searchParams.get("id")
      : null;
  return id && ROOM_ID.test(id) ? id : null;
}

/**
 * Korak sa imenom — izmjena iz postavki: sačuva ime i vrati se. Brza igra ime
 * traži u listu na početnoj (samo prvi put), pa `next=quickplay` više ne postoji.
 */
export type NameNext = "home";
export const namePath = (next: NameNext) => `/ime?next=${next}`;

/**
 * Profil → list igre → „Igraj" (SPEC_PROFIL_POSTAVKE §5): početna sa
 * `?igra=<slug>&kreni=1` kreće pravo za sto sa zapamćenim izborom te igre.
 */
export const PROFILE_START_PARAM = "kreni";
export const profileStartPath = (game: string) => `/?igra=${game}&${PROFILE_START_PARAM}=1`;

/** Public guides use web quick-play defaults while preserving the common entry flow. */
export const GUIDE_START_PARAM = "vodic";
export const gameGuidePlayPath = (game: string) => `${profileStartPath(game)}&${GUIDE_START_PARAM}=1`;

/** Opšti link na Kartaonicu za prazan tab (lični poziv je SPEC_POZIV_LINKOM). */
export function friendsInviteLink(base: string): string {
  const q = new URLSearchParams({ utm_source: "share", utm_medium: "friends", utm_campaign: "friends_invite" });
  return `${base}/?${q.toString()}`;
}

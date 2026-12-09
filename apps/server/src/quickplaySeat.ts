import type { Player } from "@zandar/shared-types";

/**
 * Isti igrač dva puta za istim stolom brze igre (prijava 20261209-182515).
 *
 * Kraj partije → „Novi sto" dva puta (aplikacija 1.6.1 otključa dugme čim
 * server odgovori, a završni ekran je još tu) šalje dva `/api/quickplay`.
 * Drugi zahtjev je stizao dok prvi sto još čeka prave igrače (prozor 2 s), pa
 * ga je spajanje sjelo za taj isti sto: igrač je imao dva mjesta, drugo niko
 * nije igrao i sto je stajao na njegovom potezu. PostHog, 14 dana do
 * 9.12.2026: ~155 takvih startova, najviše Bela na webu.
 *
 * Ovdje su samo odluke; `index.ts` ih koristi u `seatGameQuickPlay`.
 */

type Requester = Pick<Player, "uid" | "guestId">;

/**
 * Sjedište koje za ovim stolom već drži isti igrač: isti nalog (`uid`) ili
 * isti uređaj (`guestId`). Botovi nemaju ni jedno; stari klijent bez
 * `guestId`-a i bez naloga se ne prepoznaje (ponašanje kao ranije).
 */
export function seatOfSameRequester(players: readonly Player[], who: Requester): Player | undefined {
  if (!who.uid && !who.guestId) return undefined;
  return players.find(
    (p) => !p.isBot && !p.left && ((!!who.uid && p.uid === who.uid) || (!!who.guestId && p.guestId === who.guestId)),
  );
}

/**
 * Tokeni sesije izdati za sto koji još čeka igrače, samo u memoriji i samo
 * dok traje prozor spajanja. Ponovljen zahtjev istog igrača dobija ISTI token:
 * klijent sesiju čita jednom po sobi, pa bi novi token (pregažen u
 * `localStorage`-u) srušio ponovnu pretplatu ekrana koji već drži stari.
 * Soba čuva samo hash, pa bez ovoga token ne može da se vrati.
 */
export class PendingSeatTokens {
  private readonly tokens = new Map<string, { token: string; until: number }>();

  remember(roomId: string, playerId: string, token: string, until: number, now = Date.now()): void {
    for (const [key, entry] of this.tokens) if (entry.until <= now) this.tokens.delete(key);
    this.tokens.set(`${roomId}:${playerId}`, { token, until });
  }

  /** Token tog sjedišta ako prozor još traje; inače `null` (poziv tada izdaje novi). */
  get(roomId: string, playerId: string, now = Date.now()): string | null {
    const entry = this.tokens.get(`${roomId}:${playerId}`);
    if (!entry || entry.until <= now) return null;
    return entry.token;
  }

  get size(): number {
    return this.tokens.size;
  }
}

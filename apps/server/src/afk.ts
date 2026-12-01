import type { MatchEndReason } from "@zandar/shared-types";

/**
 * Da li je čovjek stvarno igrao partiju (odluka vlasnika 27.11.2026).
 *
 * Kad igraču istekne sat poteza, server igra umjesto njega (Žandar
 * `handleTurnTimeout`, poker/Raub/Bela `autoAct`). Ko ostane za stolom a ne
 * igra, tako „završi" partiju do kraja. Ovdje se broje ručni i automatski
 * potezi po igraču; partija se računa kao odigrana samo ako je igrač sam
 * odigrao bar `minManualShare` svojih poteza — inače je za njega napuštena
 * (`end_reason: abandoned`, `afk: true`).
 *
 * Brojači žive na sobi (`LobbyRoom.moveCounts`), ne na `Player`-u: ne idu
 * klijentu i preživljavaju restart kroz isti snapshot. Soba hidrirana iz
 * starog snapshota nema brojače — tada se ne zna, i ništa se ne mijenja.
 */

export type MoveCount = { manual: number; auto: number };

export type MoveCounts = {
  matchId: string;
  byPlayer: Record<string, MoveCount>;
};

export type AfkConfig = {
  /** Najmanji udio ručnih poteza da se partija računa kao odigrana. */
  minManualShare: number;
  /** Rok za „Sljedeća ruka" — poslije toga je partija napuštena (`stalled`). */
  nextHandIdleMs: number;
  /**
   * Sto sa bar dva čovjeka: sljedeća ruka kreće sama poslije ovoliko, host je
   * može pokrenuti ranije (odluka vlasnika 29.11.2026, prijava 20261129-162559).
   */
  nextHandAutoMs: number;
  /**
   * Sam čovjek sa botovima: kad mu usred ruke pukne veza, sto stoji ovoliko i
   * čeka ga (odluka vlasnika 1.12.2026).
   */
  soloPauseMs: number;
};

function envMs(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

export const AFK_CONFIG: AfkConfig = {
  minManualShare: 0.5,
  nextHandIdleMs: envMs("NEXT_HAND_IDLE_MS", 10 * 60_000),
  nextHandAutoMs: envMs("NEXT_HAND_AUTO_MS", 30_000),
  soloPauseMs: envMs("SOLO_PAUSE_MS", 10 * 60_000),
};

/**
 * Tačno jedan čovjek, a svi ostali su botovi. Broje se SJEDIŠTA, ne veza: sto
 * sa dva čovjeka od kojih je jedan otišao ili pao ostaje sto sa dva čovjeka.
 */
export function soloWithBots(players: readonly { isBot?: boolean | undefined }[]): boolean {
  return players.length > 1 && players.filter((p) => !p.isBot).length === 1;
}

/**
 * Rok za „Sljedeća ruka" važi samo kad čovjek igra sam protiv botova
 * (odluka vlasnika 27.11.2026). Čim za stolom sjede dva čovjeka, sljedeća
 * ruka kreće sama (`nextHandAt`), jer host koji ode ne smije zaglaviti ostale.
 */
export function stallApplies(players: readonly { isBot?: boolean | undefined }[]): boolean {
  return soloWithBots(players);
}

/** Bar dva čovjeka za stolom: sljedeću ruku pokreće i server, ne samo host. */
export function autoNextHandApplies(players: readonly { isBot?: boolean | undefined }[]): boolean {
  return players.filter((p) => !p.isBot).length >= 2;
}

/**
 * Kad sljedeća ruka kreće sama (epoch ms), ili `undefined` kad je ne pokreće
 * server (jedan čovjek protiv botova — tada samo host, uz rok `nextHandIdleMs`).
 * Računa se od `handEndedAt` na sobi, pa rok preživi restart.
 */
export function nextHandAt(
  room: { handEndedAt?: number | undefined },
  players: readonly { isBot?: boolean | undefined }[],
  cfg: AfkConfig = AFK_CONFIG,
): number | undefined {
  if (room.handEndedAt === undefined || !autoNextHandApplies(players)) return undefined;
  return room.handEndedAt + cfg.nextHandAutoMs;
}

type RoomWithCounts ={ moveCounts?: MoveCounts | undefined };

/** Upiši jedan potez čovjeka. Novi `matchId` (revanš, nova partija) briše stare brojače. */
export function countMove(
  room: RoomWithCounts,
  matchId: string,
  playerId: string,
  kind: "manual" | "auto",
): void {
  if (!room.moveCounts || room.moveCounts.matchId !== matchId) {
    room.moveCounts = { matchId, byPlayer: {} };
  }
  const c = (room.moveCounts.byPlayer[playerId] ??= { manual: 0, auto: 0 });
  c[kind] += 1;
}

/** Brojači za dati meč, ili `undefined` (stari snapshot, drugi meč). */
export function countsFor(
  room: RoomWithCounts,
  matchId: string,
): Record<string, MoveCount> | undefined {
  return room.moveCounts?.matchId === matchId ? room.moveCounts.byPlayer : undefined;
}

/** Igrač je većinu svojih poteza prepustio serveru. Bez brojača: ne zna se → `false`. */
export function isAfk(count: MoveCount | undefined, cfg: AfkConfig = AFK_CONFIG): boolean {
  if (!count) return false;
  const total = count.manual + count.auto;
  if (total < 1) return false;
  return count.manual / total < cfg.minManualShare;
}

/**
 * Razlog kraja za jednog igrača. Meč koji se završio je za igrača koji je
 * sam izašao ili nije igrao (AFK) napušten; prekinut meč ostaje prekinut.
 */
export function ownEndReason(
  reason: MatchEndReason,
  p: { left?: boolean | undefined },
  count: MoveCount | undefined,
  cfg: AfkConfig = AFK_CONFIG,
): { reason: MatchEndReason; left: boolean; afk: boolean } {
  const left = p.left === true;
  if (reason !== "completed") return { reason, left, afk: false };
  if (left) return { reason: "abandoned", left, afk: false };
  const afk = isAfk(count, cfg);
  return { reason: afk ? "abandoned" : "completed", left, afk };
}

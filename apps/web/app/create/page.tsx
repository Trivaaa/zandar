"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { parseTableTheme, type GameId, type TableTheme } from "@zandar/shared-types";
import { roomPath } from "@/lib/routes";
import { createRoom } from "@/lib/api";
import { saveSession } from "@/lib/session";
import { savePlayerName, usePlayerName } from "@/lib/playerName";
import { readTableThemeRaw, saveTableTheme } from "@/lib/tableTheme";
import { CreateRoomScreen } from "@/components/lobby/CreateRoomScreen";
import { RemiHouseFields } from "@/components/remi/RemiHouseFields";
import { saveRemiHouse, useRemiHouse } from "@/lib/remiHouse";
import { useBelaBetaGate } from "@/components/bela/BelaBetaGate";
import {
  BELA_DEFAULT_TARGET,
  BELA_TARGETS,
  RAUB_DEFAULT_TARGET,
  RAUB_TARGETS,
  TABLIC_DEFAULT_TARGET,
  TABLIC_TARGETS,
  TABLE_GAMES,
  pickTableGame,
} from "@/lib/liveGames";
import { useQueryParam } from "@/lib/useQuery";
import { isNative } from "@/lib/platform";
import { webCreateCounts } from "@/lib/webHome";

const subscribeToNothing = () => () => {};

export default function CreatePage() {
  const router = useRouter();
  // Bela beta: prozor prije pravljenja stola (sto kreće sam kad se popuni).
  const belaBeta = useBelaBetaGate();
  const savedName = usePlayerName();
  // `null` = igrač još nije kucao → polje nosi sačuvano ime.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const displayName = nameDraft ?? savedName ?? "";
  // `null` = igrač nije dirao broj → podrazumijevani za igru (Tablić 2 na 2, odluka 15).
  const [countDraft, setPlayerCount] = useState<2 | 3 | 4 | null>(null);
  // `?game=poker` sa početne; bez prekidača izdanja poker se ne nudi ni ovdje.
  const gameParam = useQueryParam("game");
  const [gameDraft, setGameDraft] = useState<GameId | null>(null);
  // Samo igre iza uključenog prekidača izdanja (`lib/liveGames.ts`).
  const game: GameId = gameDraft ?? pickTableGame(gameParam);
  const playerCount: 2 | 3 | 4 = countDraft ?? (game === "tablic" ? 4 : 2);
  // Web (tabla „Početna za web", W4): igra je već izabrana na početnoj, pa se
  // izbor igre ne nudi kad stigne u adresi; Žandar samo 2 ili 4 (odluka
  // 15.11.2026). Aplikacija ostaje kakva jeste.
  // Bela: samo 4 igrača, i u aplikaciji (odluka 1).
  const counts = isNative && game !== "bela" && game !== "tablic" ? undefined : webCreateCounts(game);
  const gamePicked = !isNative && gameParam !== null;
  // Broj iz druge igre koji ova ne nudi (3 → Žandar na webu) pada na 2.
  const seats: 2 | 3 | 4 =
    counts && !counts.includes(playerCount) ? (counts.includes(2) ? 2 : 4) : playerCount;
  // `null` = igrač nije dirao cilj → podrazumijevani za igru.
  const [targetDraft, setTargetScore] = useState<number | null>(null);
  // Cilj iz druge igre koji ova ne nudi (21 → Bela) pada na podrazumijevani.
  // Raub (odluka 34): na webu bira 11 / 21, prvi izbor je 11; aplikacija nema
  // izbor i šalje 21 kao do sada.
  const targetScore =
    game === "bela"
      ? targetDraft !== null && (BELA_TARGETS as readonly number[]).includes(targetDraft)
        ? targetDraft
        : BELA_DEFAULT_TARGET
      : game === "tablic"
        ? targetDraft !== null && (TABLIC_TARGETS as readonly number[]).includes(targetDraft)
          ? targetDraft
          : TABLIC_DEFAULT_TARGET
      : game === "raub"
        ? isNative
          ? 21
          : targetDraft !== null && (RAUB_TARGETS as readonly number[]).includes(targetDraft)
            ? targetDraft
            : RAUB_DEFAULT_TARGET
        : targetDraft === 11 || targetDraft === 21
          ? targetDraft
          : 21; // npr. 501 iz Bele — server bi Žandaru vratio 400
  // Zadnja izabrana podloga, zajednička sa brzom igrom; `null` = nije dirano.
  const savedTheme = useSyncExternalStore(subscribeToNothing, readTableThemeRaw, () => null);
  const [themeDraft, setThemeDraft] = useState<TableTheme | null>(null);
  const tableTheme = themeDraft ?? parseTableTheme(savedTheme);
  const remiHouse = useRemiHouse("table");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    setError(null);
    setLoading(true);
    try {
      // Pamti se PRIJE zahtjeva, kao kod brze igre: mrežna greška ne briše izbor.
      saveTableTheme(tableTheme);
      const res = await createRoom({
        displayName,
        playerCount: seats,
        targetScore,
        tableTheme,
        ...(game !== "zandar" ? { game } : {}),
        ...(game === "remi" ? { remiHouse } : {}),
      });
      savePlayerName(displayName);
      saveSession({
        roomId: res.roomId,
        playerId: res.playerId,
        sessionToken: res.playerSessionToken,
      });
      router.push(roomPath(res.roomId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nepoznata greška");
      setLoading(false);
    }
  }

  return (
    <>
    <CreateRoomScreen
      displayName={displayName}
      onDisplayName={setNameDraft}
      playerCount={seats}
      onPlayerCount={setPlayerCount}
      {...(counts ? { counts } : {})}
      targetScore={targetScore}
      onTargetScore={setTargetScore}
      tableTheme={tableTheme}
      onTableTheme={setThemeDraft}
      game={game}
      {...(TABLE_GAMES.length > 1 && !gamePicked ? { onGame: setGameDraft } : {})}
      extra={game === "remi" ? <RemiHouseFields house={remiHouse} onChange={(h) => saveRemiHouse("table", h)} /> : null}
      onCreate={() => belaBeta.gate(game, () => void handleCreate())}
      onBack={() => router.push("/")}
      loading={loading}
      {...(error ? { error } : {})}
    />
    {belaBeta.element}
    </>
  );
}

"use client";

import { LeagueScreen } from "@/components/league/LeagueScreen";

/**
 * `/liga` — Sedmična Raub liga (PRD v0.4, discovery §3.4). Statička ruta:
 * konačna tabela ide kroz `?id=r1` (APK nema dinamičkih ruta), pa push i
 * linkovi iz newslettera rade i u aplikaciji.
 */
export default function LeaguePage() {
  return <LeagueScreen />;
}

"use client";

import Link from "next/link";

import { TrophyIcon } from "@/components/icons";
import { useLeagueSettled } from "@/lib/league";
import { endRow } from "@/lib/leagueView";

/**
 * Red lige na kraju Raub partije (F3): pojavi se tek kad server obračuna
 * priliku (`league:update`). Bez lige ili za partiju koja se ne broji — nema
 * ga, bez praznog mjesta. Dodir vodi na tabelu.
 */
export function LeagueEndRow() {
  const update = useLeagueSettled();
  if (!update) return null;
  const row = endRow(update);
  return (
    <Link href="/liga" className="lg-endrow" data-tone={row.tone} role="status">
      <TrophyIcon className="lg-endrow__icon" />
      <span>{row.text}</span>
      <span className="lg-endrow__go" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}

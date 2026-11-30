import { IOS_WAITLIST_TOPIC, type IosWaitlistPlace, type SignupListItem } from "@zandar/shared-types";

export type SignupOverviewRow = {
  email: string;
  games: string[];
  firstAt: number;
  /** Mjesto prijave na iOS listu, kad je ima. */
  source?: IosWaitlistPlace;
};

export type SignupFilter = "all" | "games" | "ios";

/** Filter PRIJE grupisanja: adresa prijavljena za oboje stoji u oba pogleda. */
export function filterSignups(signups: readonly SignupListItem[], filter: SignupFilter): SignupListItem[] {
  if (filter === "all") return [...signups];
  return signups.filter((s) => (s.game === IOS_WAITLIST_TOPIC) === (filter === "ios"));
}

/**
 * Jedan red po adresi, najnovije prvo. Prijava sa početne upisuje po red za svaku
 * najavljenu igru, pa bi spisak redova isti broj ljudi pokazao višestruko.
 */
export function groupSignups(signups: readonly SignupListItem[]): SignupOverviewRow[] {
  const rows = new Map<string, SignupOverviewRow>();
  for (const { email, game, createdAt, source } of signups) {
    const row = rows.get(email);
    if (!row) {
      rows.set(email, { email, games: [game], firstAt: createdAt, ...(source ? { source } : {}) });
      continue;
    }
    if (!row.games.includes(game)) row.games.push(game);
    row.firstAt = Math.min(row.firstAt, createdAt);
    if (source) row.source = source;
  }
  return [...rows.values()].sort((a, b) => b.firstAt - a.firstAt);
}

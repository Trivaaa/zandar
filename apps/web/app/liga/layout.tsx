import type { Metadata } from "next";

import { NO_INDEX_METADATA } from "@/lib/seo";

// Tabela nosi nadimke igrača: dostupna linkom, ali ne u pretraživačima.
export const metadata: Metadata = {
  ...NO_INDEX_METADATA,
  title: "Sedmična Raub liga · Kartaonica",
  description: "7 dana, 20 partija Rauba, najviše bodova pobjeđuje.",
};

export default function LeagueLayout({ children }: { children: React.ReactNode }) {
  return children;
}

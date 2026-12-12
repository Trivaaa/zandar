import type { Metadata } from "next";
import { LeagueAdmin } from "@/components/admin/LeagueAdmin";
export const metadata: Metadata = { title: "Raub liga · Kartaonica", robots: { index: false, follow: false } };
export default function LeagueAdminPage() { return <LeagueAdmin />; }

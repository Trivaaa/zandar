import type { Metadata } from "next";
import { AdsAdmin } from "@/components/admin/AdsAdmin";
export const metadata: Metadata = { title: "Android oglasi · Kartaonica", robots: { index: false, follow: false } };
export default function AdsAdminPage() { return <AdsAdmin />; }

import Home from "@/components/HomePage";
import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata(
  "Kartaonica — kartaške igre online sa prijateljima",
  "Klasične kartaške igre online. Sjedi za sto ili pozovi prijatelje linkom — besplatno, u pregledaču ili aplikaciji.",
  "/",
);

export default function HomePage() { return <Home />; }

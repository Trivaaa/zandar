import Link from "next/link";
import { GAMES } from "@/lib/games";
import { GAME_GUIDES, hasGameGuide, publicMetadata } from "@/lib/seo";
import { sr } from "@/lib/sr";

export const metadata = publicMetadata("Kartaške igre online i pravila | Kartaonica", "Izaberi dostupnu kartašku igru, pročitaj pravila ili napravi sto za prijatelje. Pogledaj i koje igre pripremamo.", "/igre");

export default function GamesPage() {
  return <main className="min-h-screen bg-felt text-white px-5 py-8 font-sans">
    <div className="mx-auto max-w-4xl space-y-8">
      <Link href="/" className="text-muted underline">← Kartaonica</Link>
      <header className="space-y-4"><h1 className="text-3xl sm:text-4xl font-bold">Kartaške igre online</h1>
        <p className="text-lg text-muted">Izaberi igru, upoznaj pravila i sjedni za sto. Igraj u pregledaču ili pozovi društvo linkom.</p></header>
      <section aria-labelledby="available"><h2 id="available" className="text-2xl font-bold mb-5">Dostupne igre</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {GAMES.filter(g => g.status === "live").map(game => {
            if (!hasGameGuide(game.slug)) return null;
            const guide = GAME_GUIDES[game.slug];
            return <article key={game.slug} className="rounded-token-lg border border-white/20 p-6 space-y-4">
              <h3 className="text-2xl font-bold"><Link href={`/igre/${game.slug}`} className="text-accent underline">{guide.name} online</Link></h3>
              <p className="text-muted">{guide.players}{game.beta ? " · Beta" : ""}</p><p>{guide.summary}</p>
              <Link href={game.slug === "remi" ? "/igre/remi/pravila" : `/pravila/${game.slug}`} className="inline-block underline">{guide.rulesTitle}</Link>
            </article>;
          })}
        </div>
      </section>
      <section className="space-y-4"><h2 className="text-2xl font-bold">U pripremi</h2>
        <p className="text-muted">Ove igre još ne možeš igrati. Na stranici najave možeš ostaviti e-adresu za obavještenje.</p>
        <ul className="flex flex-wrap gap-5">{GAMES.filter(g => g.status !== "live").map(g => <li key={g.slug}><Link className="underline" href={`/igre/${g.slug}`}>{sr.games[g.slug].name} — u pripremi</Link></li>)}</ul>
      </section>
    </div>
  </main>;
}

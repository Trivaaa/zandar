import Link from "next/link";
import type { ReactNode } from "react";
import type { GameId } from "@zandar/shared-types";
import { breadcrumbJsonLd, GAME_GUIDES, gameIsLive, gamePath, guideCrumbs, guidePagesFor, rulesPath } from "@/lib/seo";
import { JsonLd } from "./JsonLd";
import { SeoActions, SeoPageView } from "./SeoActions";

export function GuideHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-xl font-bold text-accent mb-3">{children}</h2>;
}

export function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3"><GuideHeading>{title}</GuideHeading>{children}</section>;
}

export function GameLinks() {
  return (
    <nav aria-label="Igre i pravila" className="flex flex-wrap gap-x-6 gap-y-3 text-base">
      <Link href="/igre" className="underline underline-offset-4">Sve igre</Link>
      {Object.entries(GAME_GUIDES).filter(([slug]) => gameIsLive(slug)).map(([slug, guide]) => (
        <Link key={slug} href={`/igre/${slug}`} className="underline underline-offset-4">{guide.name} online</Link>
      ))}
    </nav>
  );
}

export function GameGuide({ game, title, intro, path, children }: {
  game: GameId; title: string; intro: string; path: string; children: ReactNode;
}) {
  const guide = GAME_GUIDES[game];
  const live = gameIsLive(game);
  return (
    <main className="min-h-screen bg-felt text-white px-5 py-8 font-sans pb-safe-bottom">
      <div className="mx-auto max-w-4xl space-y-9">
        <nav aria-label="Putanja" className="flex flex-wrap gap-2 text-base text-muted">
          <Link href="/" className="underline">Kartaonica</Link><span aria-hidden="true">/</span>
          <Link href="/igre" className="underline">Igre</Link><span aria-hidden="true">/</span>
          {path === gamePath(game) ? <span aria-current="page">{guide.name}</span> : <>
            <Link href={gamePath(game)} className="underline">{guide.name}</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{title}</span>
          </>}
        </nav>
        <header className="space-y-5">
          <p className="text-accent font-bold tracking-wide">{guide.players}{game === "bela" || game === "remi" ? " · Beta" : ""}</p>
          <h1 className="text-3xl sm:text-5xl font-bold leading-tight">{title}</h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted">{intro}</p>
          {live ? <SeoActions game={game} path={path} /> : <p className="rounded-token-md border border-white/20 p-4">Ova igra još nije dostupna u ovom izdanju. <Link href={`/igre/${game}`} className="underline">Pogledaj najavu.</Link></p>}
          {path === gamePath(game) && <Link href={rulesPath(game)} className="inline-block text-accent underline underline-offset-4">Prvo pročitaj pravila →</Link>}
        </header>
        <article className="space-y-8 text-base sm:text-lg leading-relaxed">{children}</article>
        <aside className="border-t border-white/15 pt-7 space-y-5" aria-label="Nastavi igrati i učiti">
          <nav aria-label={`Vodiči za igru ${guide.name}`} className="space-y-3">
            <h2 className="text-lg font-bold">Vodiči za {game === "bela" ? "Belu" : guide.name}</h2>
            <ul className="flex flex-wrap gap-x-5 gap-y-3">
              {[{ path: gamePath(game), label: `${guide.name} online` }, { path: rulesPath(game), label: guide.rulesTitle }, ...guidePagesFor(game)]
                .map((page) => <li key={page.path}>{page.path === path
                  ? <span aria-current="page" className="font-bold">{page.label}</span>
                  : <Link href={page.path} className="text-accent underline">{page.label}</Link>}</li>)}
            </ul>
          </nav>
          {live && <SeoActions game={game} path={path} />}
        </aside>
        <footer className="border-t border-white/15 pt-6 space-y-5 text-muted">
          <GameLinks />
          <nav aria-label="O Kartaonici" className="flex flex-wrap gap-5 text-sm">
            <Link href="/o-nama">O nama i kontakt</Link><Link href="/privatnost">Privatnost</Link><Link href="/uslovi">Uslovi korištenja</Link>
          </nav>
        </footer>
      </div>
      <SeoPageView game={game} path={path} />
      <JsonLd data={breadcrumbJsonLd(guideCrumbs(game, title, path))} />
    </main>
  );
}

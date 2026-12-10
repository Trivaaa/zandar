import type { Metadata } from "next";
import type { GameId } from "@zandar/shared-types";
import { GAMES, type GameConfig } from "./games";

export const SITE_URL = "https://kartaonica.com";
export const NO_INDEX_METADATA: Metadata = { robots: { index: false, follow: true } };

/** Preview URLs must never compete with the public site. */
export function canIndexSite(env = {
  app: process.env.NEXT_PUBLIC_APP_ENV,
  vercel: process.env.VERCEL_ENV,
  platform: process.env.NEXT_PUBLIC_PLATFORM,
}): boolean {
  return env.app === "production" && env.vercel !== "preview" && env.vercel !== "development" && env.platform !== "native";
}

export const DEFAULT_OG_IMAGE = "/og-share.jpg";

export function publicMetadata(title: string, description: string, path: string, available = true, image = DEFAULT_OG_IMAGE): Metadata {
  const imageUrl = `${SITE_URL}${image}`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}${path}` },
    robots: { index: available && canIndexSite(), follow: true },
    openGraph: {
      title, description, url: `${SITE_URL}${path}`, type: "website", locale: "bs_BA",
      siteName: "Kartaonica",
      images: [{ url: imageUrl, width: 1200, height: 630, alt: "Kartaonica — kartaške igre online" }],
    },
    twitter: { card: "summary_large_image", title, description, images: [imageUrl] },
  };
}

export type GameGuideInfo = {
  /** Name in the page title when people search under another name too (Bela → „Bela (belot)"). */
  titleName?: string;
  name: string; players: string; rulesTitle: string; description: string; intro: string; summary: string;
  rulesDescription: string; screenshot: string | null;
  /** Share image (1200×630) from scripts/capture-guide-shots.mjs; null → /og-share.jpg. */
  ogImage: string | null;
};

export const GAME_GUIDES = {
  // Tablić: stranica postoji, ali je `noindex` dok igra nije `live` (gameIsLive).
  tablic: {
    name: "Tablić", players: "2 ili 4 igrača", rulesTitle: "Pravila Tablića",
    description: "Tablić online na Kartaonici. Nosi karte zbirom, čisti sto i upisuj table — jedan na jedan ili dvoje na dvoje.",
    intro: "Nosi karte sa stola zbirom, očisti sto i upiši tablu. Igraj Tablić jedan na jedan ili dvoje na dvoje, u brzoj partiji ili sa društvom.",
    summary: "U Tabliću kartom iz ruke nosiš karte sa stola iste vrijednosti ili istog zbira, i više grupa odjednom. Bodove nose asovi, slike, desetke, Velika i Mala, najviše karata i table. Ovdje su pravila varijante koja se igra na Kartaonici.",
    rulesDescription: "Pravila Tablića na Kartaonici: vrijednosti karata, as 1 ili 11, nošenje zbirom i više grupa, tabla, ostatak stola i bodovanje.",
    screenshot: null,
    ogImage: null,
  },
  remi: {
    name: "Remi", players: "2–4 igrača", rulesTitle: "Pravila Remija",
    description: "Remi online na Kartaonici. Slaži nizove i grupe, pročitaj pravila i napravi privatni sto za društvo.",
    intro: "Složi nizove i grupe, otvori se i ostani bez karata prije ostalih. Igraj Remi u pregledaču ili pozovi prijatelje.",
    summary: "U Remiju svako igra za sebe. Kombinacije se polažu na sto, a karte koje ostanu u ruci donose kaznene bodove. Na privatnom stolu možete odabrati kućna pravila; vodič prikazuje podrazumijevanu varijantu Kartaonice.",
    rulesDescription: "Pravila Remija na Kartaonici: nizovi, grupe, otvaranje, džokeri, prilaganje karata i bodovanje. Provjeri i kućna pravila svog stola.",
    screenshot: null,
    ogImage: "/games/remi/og.jpg",
  },
  raub: {
    name: "Raub", players: "2–4 igrača", rulesTitle: "Pravila Rauba",
    description: "Igraj Raub online besplatno. Uđi u brzu partiju ili napravi privatni sto za 2–4 igrača. Nauči pravila, adut, štihove i bodovanje.",
    intro: "Četiri karte u ruci, odluka da li ideš i trka do nule. Igraj Raub u pregledaču, bez instalacije, ili pozovi društvo za svoj sto.",
    summary: "U Raubu svako igra za sebe. Kreće se od 11 ili 21 boda, a uzeti štihovi smanjuju rezultat. Nosilac aduta preuzima obavezu: ako ne uzme dovoljno štihova, dobija kaznene bodove.",
    rulesDescription: "Pravila Rauba s primjerima: Raub, Moja, Štih, zamjena karata, obavezno nadjačavanje, refa i računanje bodova.",
    screenshot: "/games/raub.webp",
    ogImage: "/games/raub/og.jpg",
  },
  zandar: {
    name: "Žandar", players: "2 ili 4 igrača", rulesTitle: "Pravila Žandara",
    description: "Igraj Žandar online besplatno, u dvoje ili u timovima. Skupljaj karte sa stola, nauči pravila i pozovi prijatelje linkom.",
    intro: "Pokupi dobru kombinaciju, sačuvaj žandara za pravi trenutak i osvoji malu, veliku i mak. Zaigraj odmah ili napravi sto za prijatelje.",
    summary: "Žandar se igra standardnim špilom od 52 karte. Karte sa stola kupiš istim rangom ili odgovarajućim zbirom, a žandar kupi cijeli sto. U četvoro partneri skupljaju zajedničke bodove.",
    rulesDescription: "Kako se igra Žandar: vrijednosti karata, skupljanje istim rangom i zbirom, obavezno skupljanje, kraj ruke i bodovanje s primjerima.",
    screenshot: "/games/zandar.webp",
    ogImage: null,
  },
  bela: {
    name: "Bela", titleName: "Bela (belot)", players: "4 igrača · dva tima", rulesTitle: "Pravila Bele (belota)",
    description: "Igraj Belu (belot) online u četvoro, dva na dva, besplatno. Brza partija ili privatni sto za prijatelje, uz pravila aduta, zvanja i bodovanja.",
    intro: "Partner preko puta, adut u ruci i još jedna partija. Zaigraj Belu online ili okupi četvoro prijatelja za privatnim stolom.",
    summary: "Bela, poznata i kao belot, igra se sa 32 karte u dva tima. Zovete adut, prijavljujete zvanja i skupljate bodove kroz osam štihova. Ovdje su opisana pravila varijante koja se igra na Kartaonici.",
    rulesDescription: "Pravila Bele i belota na Kartaonici: jačina karata, izbor aduta, zvanja, bela, obavezno nadjačavanje, pad i bodovanje.",
    screenshot: "/games/bela.webp",
    ogImage: "/games/bela/og.jpg",
  },
  poker: {
    name: "Poker", players: "2–4 igrača", rulesTitle: "Pravila Pokera",
    description: "Poker na Kartaonici: Texas Hold’em sa virtuelnim žetonima, bez igre za pravi novac. Pročitaj pravila ili pozovi prijatelje.",
    intro: "Dvije karte u ruci, pet zajedničkih na stolu. Igraj Texas Hold’em sa virtuelnim žetonima i prijateljima, bez igre za pravi novac.",
    summary: "Od svojih i zajedničkih karata sastavljaš najbolju kombinaciju od pet karata. Između otkrivanja zajedničkih karata igrači prate ulog, podižu ga ili odustaju.",
    rulesDescription: "Pravila Texas Hold’em pokera na Kartaonici: tok ruke, ulozi, zajedničke karte i jačina kombinacija. Igra sa virtuelnim žetonima.",
    screenshot: "/games/poker.webp",
    ogImage: null,
  },
} satisfies Record<GameId, GameGuideInfo>;

export function hasGameGuide(slug: string): slug is GameId {
  return Object.prototype.hasOwnProperty.call(GAME_GUIDES, slug);
}

export function gameIsLive(slug: string, games: readonly GameConfig[] = GAMES): boolean {
  return games.some((game) => game.slug === slug && game.status === "live");
}

/** Remi came after the `/pravila/<igra>` pages already existed, so its rules live under `/igre`. */
export function rulesPath(game: GameId): string {
  return game === "remi" ? "/igre/remi/pravila" : `/pravila/${game}`;
}

export function gamePath(game: GameId): string {
  return `/igre/${game}`;
}

/**
 * Guides beyond the game page and its rules. One list drives the sitemap,
 * the "Vodiči" block on every guide page and the tests.
 */
export type GuidePage = { game: GameId; path: string; label: string };
export const GUIDE_PAGES: readonly GuidePage[] = [
  { game: "raub", path: "/igre/raub/bodovanje", label: "Bodovanje u Raubu" },
  { game: "remi", path: "/igre/remi/otvaranje-51", label: "Otvaranje 51" },
  { game: "remi", path: "/igre/remi/dzoker", label: "Džoker u Remiju" },
  { game: "remi", path: "/igre/remi/bodovanje", label: "Bodovanje u Remiju" },
  { game: "zandar", path: "/igre/zandar/bodovanje", label: "Bodovanje u Žandaru" },
  { game: "bela", path: "/igre/bela/zvanja", label: "Zvanja u Beli" },
  { game: "bela", path: "/igre/bela/bodovanje", label: "Bodovanje u Beli" },
  { game: "bela", path: "/igre/bela/sa-prijateljima", label: "Bela s prijateljima" },
];

export function guidePagesFor(game: GameId, pages: readonly GuidePage[] = GUIDE_PAGES): GuidePage[] {
  return pages.filter((page) => page.game === game);
}

export function indexablePaths(games: readonly GameConfig[] = GAMES, pages: readonly GuidePage[] = GUIDE_PAGES): string[] {
  const paths = ["/", "/igre", "/pravila", "/o-nama", "/privatnost", "/uslovi", "/delete-account"];
  for (const game of games) {
    if (game.status !== "live" || !hasGameGuide(game.slug)) continue;
    paths.push(gamePath(game.slug), rulesPath(game.slug), ...guidePagesFor(game.slug, pages).map((page) => page.path));
  }
  return paths;
}

export type Crumb = { name: string; path: string };

/** Same trail as the visible „Putanja" on guide pages. */
export function guideCrumbs(game: GameId, title: string, path: string): Crumb[] {
  const crumbs: Crumb[] = [{ name: "Kartaonica", path: "/" }, { name: "Igre", path: "/igre" }, { name: GAME_GUIDES[game].name, path: gamePath(game) }];
  if (path !== gamePath(game)) crumbs.push({ name: title, path });
  return crumbs;
}

export function breadcrumbJsonLd(crumbs: readonly Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem", position: index + 1, name: crumb.name, item: `${SITE_URL}${crumb.path === "/" ? "" : crumb.path}`,
    })),
  };
}

export function videoGameJsonLd(game: GameId) {
  const guide = GAME_GUIDES[game];
  return {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: guide.name,
    url: `${SITE_URL}${gamePath(game)}`,
    description: guide.description,
    genre: "Kartaška igra",
    gamePlatform: ["Web pregledač", "Android"],
    applicationCategory: "GameApplication",
    operatingSystem: "Web, Android",
    inLanguage: ["bs", "hr", "sr"],
    ...((guide.screenshot ?? guide.ogImage) ? { image: `${SITE_URL}${guide.screenshot ?? guide.ogImage}` } : {}),
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    publisher: { "@type": "Organization", name: "Kartaonica", url: SITE_URL },
  };
}

/** `</script>` inside a string must not close the tag. */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

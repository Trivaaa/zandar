import { notFound } from "next/navigation";
import { isUpcomingGameSlug } from "@zandar/shared-types";
import { TeaserScreen } from "@/components/teaser/TeaserScreen";
import type { ReactNode } from "react";
import type { GameId } from "@zandar/shared-types";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { RaubGuide } from "@/components/seo/guides/RaubGuide";
import { RemiGuide } from "@/components/seo/guides/RemiGuide";
import { BelaGuide } from "@/components/seo/guides/BelaGuide";
import { JsonLd } from "@/components/seo/JsonLd";
import { GAMES } from "@/lib/games";
import { GAME_GUIDES, gameIsLive, hasGameGuide, publicMetadata, videoGameJsonLd, type GameGuideInfo } from "@/lib/seo";
import { sr } from "@/lib/sr";

export const dynamicParams = false;
// Include available games and announcements in the static APK export.
export function generateStaticParams() { return GAMES.map(({ slug }) => ({ slug })); }
type Props = { params: Promise<{ slug: string }> };

/** Games with a full guide; the rest keep the short generic sections below. */
const GUIDE_BODY: Partial<Record<GameId, () => ReactNode>> = { raub: RaubGuide, remi: RemiGuide, bela: BelaGuide };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (hasGameGuide(slug) && gameIsLive(slug)) {
    const guide: GameGuideInfo = GAME_GUIDES[slug];
    return publicMetadata(`${guide.titleName ?? guide.name} online — igraj s prijateljima | Kartaonica`, guide.description, `/igre/${slug}`, true, guide.ogImage ?? undefined);
  }
  if (!isUpcomingGameSlug(slug)) return {};
  return publicMetadata(`${sr.games[slug].name} — u pripremi | Kartaonica`, `${sr.games[slug].status} ${sr.games[slug].body}`, `/igre/${slug}`, false);
}

export default async function GamePage({ params }: Props) {
  const { slug } = await params;
  if (!hasGameGuide(slug) || !gameIsLive(slug)) {
    if (!isUpcomingGameSlug(slug)) notFound();
    return <TeaserScreen slug={slug} />;
  }
  const guide = GAME_GUIDES[slug];
  return <GameGuide game={slug} title={`${guide.name} online`} intro={guide.intro} path={`/igre/${slug}`}>
    {guide.screenshot && <figure className="overflow-hidden rounded-token-lg border border-white/20 bg-black/20">
      {/* Static, compressed screenshot also works in the Capacitor export. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={guide.screenshot} width={960} height={640} fetchPriority="high"
        alt={`${guide.name}: prikaz karata i stola u Kartaonici`} className="w-full h-auto" />
      <figcaption className="px-4 py-3 text-sm text-muted">Prikaz igre {guide.name} na Kartaonici.</figcaption>
    </figure>}
    <JsonLd data={videoGameJsonLd(slug)} />
    {GUIDE_BODY[slug]?.() ?? <>
    <GuideSection title={`Kako se igra ${guide.name}?`}><p>{guide.summary}</p></GuideSection>
    <GuideSection title="Brza partija ili sto za društvo">
      <p><strong>Brza igra:</strong> odaberi „Igraj {guide.name}”, unesi nadimak ako se traži i uđi za javni sto. Za brzu partiju ne moraš unaprijed okupiti cijelu ekipu.</p>
      <p><strong>Privatni sto:</strong> odaberi „Napravi privatni sto”, podesi partiju i podijeli pozivnicu. Prijatelji otvaraju link, a domaćin odobrava ulazak.</p>
      <p>{guide.players}. {slug === "bela" ? "Partneri sjede jedan nasuprot drugom. Bela je trenutno u beta fazi." : slug === "raub" ? "Za privatni sto biraš dvoje, troje ili četvoro; brza igra okuplja četvoro." : slug === "zandar" ? "U dvoje svako igra za sebe, a u četvoro se igra dva na dva." : slug === "remi" ? "Prije početka provjeri kućna pravila odabrana za sto." : "Igra se virtuelnim žetonima koji nisu pravi novac."}</p>
    </GuideSection>
    <GuideSection title="Česta pitanja">
      <h3 className="font-bold">Moram li instalirati aplikaciju?</h3>
      <p>Ne. Možeš igrati direktno u pregledaču na telefonu ili računaru.</p>
      <h3 className="font-bold">Treba li mi nalog za prvu partiju?</h3>
      <p>Možeš početi kao gost. Ako nemaš sačuvan nadimak, odabereš ga pri ulasku u igru.</p>
      <h3 className="font-bold">Mogu li prvo pročitati pravila?</h3>
      <p>Da. Pravila ispod objašnjavaju varijantu koja se igra na Kartaonici. I za stolom možeš otvoriti pravila iz menija.</p>
    </GuideSection>
    </>}
  </GameGuide>;
}

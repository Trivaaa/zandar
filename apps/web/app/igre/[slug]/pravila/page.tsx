import Link from "next/link";
import { RULES_COPY } from "@/lib/rulesPages";
import { notFound } from "next/navigation";
import { GameGuide, GuideHeading, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { ZandarRulesBody } from "@/components/ZandarRules";
import { RaubRulesBody } from "@/components/raub/RaubRules";
import { BelaRulesBody } from "@/components/bela/BelaRules";
import { RemiRulesBody } from "@/components/remi/RemiRules";
import { PokerRulesBody } from "@/components/poker/PokerRules";
import { TablicRulesBody } from "@/components/tablic/TablicRules";
import { GAME_GUIDES, gameIsLive, hasGameGuide, publicMetadata, rulesPath } from "@/lib/seo";

export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(GAME_GUIDES).map(slug => ({ slug })); }
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (!hasGameGuide(slug)) return {};
  const guide = GAME_GUIDES[slug];
  return publicMetadata(`${guide.rulesTitle} — kako se igra | Kartaonica`, guide.rulesDescription, rulesPath(slug), gameIsLive(slug), guide.ogImage ?? undefined);
}

export default async function RulesPage({ params }: Props) {
  const { slug } = await params;
  if (!hasGameGuide(slug)) notFound();
  const guide = GAME_GUIDES[slug];
  const Body = { remi: RemiRulesBody, zandar: ZandarRulesBody, raub: RaubRulesBody, bela: BelaRulesBody, poker: PokerRulesBody, tablic: TablicRulesBody }[slug];
  return <GameGuide game={slug} title={guide.rulesTitle} intro={`Pravila varijante koja se igra na Kartaonici. ${guide.summary}`} path={rulesPath(slug)}>
    <Body SectionTitle={GuideHeading} />
    <GuideSection title="Česta pitanja">{RULES_COPY[slug].faq.map(({q,a}) => <div key={q}><h3 className="font-bold">{q}</h3><p>{a}</p></div>)}</GuideSection>
    {slug === "raub" && <GuideSection title="Kako to izgleda za stolom">
      <GuideFigure src="/games/raub/licitacija.webp" alt="Raub licitacija: djelilac na prvoj karti bira Refa, Dalje ili Raub prije nego vidi svoje karte" caption="Djelilac na prvoj karti bira prije nego vidi svoje karte." />
      <GuideFigure src="/games/raub/stih.webp" alt="Štih u Raubu: karte koje igrač ne smije baciti su zatamnjene" caption="Obavezno nadjačavanje: karte koje ne smiješ baciti su zatamnjene." />
    </GuideSection>}
    {slug === "raub" && <GuideSection title="Primjeri bodovanja Rauba">
      <p><strong>Uspješan Raub:</strong> imaš 11 bodova, nosiš adut i uzmeš dva štiha. Rezultat se smanjuje za 2 i ostaje ti 9.</p>
      <p><strong>Neispunjena obaveza:</strong> imaš 11 bodova, kažeš „Moja”, ali uzmeš samo jedan štih. Umjesto smanjenja dobijaš kaznu +3, pa ideš na 14.</p>
      <p><strong>Poslije refe:</strong> u ruci s Raubom ili Mojom dva štiha skidaju 4 boda. I kazna se udvostručuje: +3 postaje +6. Ruka sa „Štihom” ne troši refu.</p>
      <p>Svi slučajevi sa primjerima su u <Link href="/igre/raub/bodovanje" className="text-accent underline">bodovanju Rauba</Link>.</p>
    </GuideSection>}
    {slug === "zandar" && <GuideSection title="Primjeri skupljanja karata">
      <p>Na stolu su 7, 3 i kralj. Desetkom možeš pokupiti 7 i 3, jer daju zbir 10. Kralj ostaje na stolu.</p>
      <p>Ako su na stolu 7, 3 i 10, svojom desetkom biraš jednu kombinaciju: samu desetku ili 7 + 3. Ne uzimaš obje kombinacije istim potezom.</p>
      <p>Žandar kupi sve karte sa stola. Samo čišćenje stola ne nosi poseban bod; bodovi se računaju iz skupljenih karata na kraju ruke.</p>
    </GuideSection>}
    {slug === "remi" && <GuideSection title="Kako to izgleda za stolom">
      <GuideFigure src="/games/remi/sto.webp" alt="Remi sto sa kombinacijama, ruka od petnaest karata i brojač otvaranja" caption="Brojač iznad ruke sabira kombinacije do 51 za otvaranje." />
      <p>Detaljnije: <Link href="/igre/remi/otvaranje-51" className="text-accent underline">otvaranje 51</Link>, <Link href="/igre/remi/dzoker" className="text-accent underline">džoker u Remiju</Link> i <Link href="/igre/remi/bodovanje" className="text-accent underline">bodovanje</Link>.</p>
    </GuideSection>}
    {slug === "bela" && <GuideSection title="Kako to izgleda za stolom">
      <GuideFigure src="/games/bela/zvanje-aduta.webp" alt="Zvanje aduta u Beli: igrač bira srce, list, tikvu, žir ili Dalje, sa šest karata u ruci" caption="Zvanje aduta: šest karata vidiš, dvije su još zatvorene." />
      <GuideFigure src="/games/bela/stih.webp" alt="Štih u Beli: tražena je tikva, a igraču je dozvoljena samo jedna karta" caption="Karte koje ne smiješ baciti su zatamnjene, a iznad ruke piše zašto." />
    </GuideSection>}
    {slug === "bela" && <GuideSection title="Primjeri bodovanja Bele">
      <p>Bez zvanja i štiglje u ruci su 162 boda, uključujući 10 za zadnji štih. Tim koji je zvao i osvoji 90 bodova upisuje 90, a protivnički tim 72.</p>
      <p>Ako tim koji je zvao osvoji samo 70, pada: protivnički tim upisuje svih 162 boda.</p>
      <p>Kod rezultata 81 : 81 bodovi tima koji je zvao vise. Tih 81 bod čeka pobjednika sljedeće ruke; protivnik odmah upisuje svojih 81.</p>
      <p>Svi slučajevi sa stvarnim rukama su u <Link href="/igre/bela/bodovanje" className="text-accent underline">bodovanju Bele</Link>, a sva zvanja sa primjerima u vodiču <Link href="/igre/bela/zvanja" className="text-accent underline">zvanja u Beli</Link>.</p>
    </GuideSection>}
  </GameGuide>;
}

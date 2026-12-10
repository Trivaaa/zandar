import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/bela/zvanja";
export const metadata = publicMetadata("Zvanja u Beli (belotu) — terca, kvarta, četiri dečka i bela | Kartaonica", "Sva zvanja u Beli i belotu: terca 20, kvarta 50, pet u nizu 100, četiri dečka 200, četiri devetke 150 i bela 20. Koje je zvanje jače i ko ga upisuje, sa primjerima.", path, gameIsLive("bela"), "/games/bela/og.jpg");

/** Svaki primjer provjerava lib/seo.test.ts kroz findBelaDeclarations, compareBelaDeclarations i resolveBelaDeclarations. */
export default function BelaDeclarationsPage() {
  return <GameGuide game="bela" title="Zvanja u Beli" intro="Zvanja su bodovi za karte koje imaš u ruci: nizovi iste boje, četiri iste karte i bela. Ovdje je koliko koje vrijedi, koje je jače i koji tim ih upisuje." path={path}>
    <GuideSection title="Tabela zvanja">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Zvanja u Beli i njihovi bodovi</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Zvanje</th><th scope="col" className="p-3">Bodovi</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Terca: tri u nizu iste boje</th><td className="p-3">20</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Kvarta: četiri u nizu</th><td className="p-3">50</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Pet ili više u nizu</th><td className="p-3">100</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Četiri dečka (U)</th><td className="p-3">200</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Četiri devetke (IX)</th><td className="p-3">150</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Četiri asa, desetke, kralja ili babe</th><td className="p-3">100</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Bela: kralj i baba aduta</th><td className="p-3">20</td></tr>
        </tbody>
      </table></div>
      <p>Četiri osmice i četiri sedmice ne vrijede ništa.</p>
    </GuideSection>

    <GuideSection title="Kako se slaže niz">
      <p>Niz ide prirodnim redom: VII, VIII, IX, X, U, O, K, A. Zato su U, O i K iste boje terca, iako je u adutu dečko najjači, a baba slabija od kralja.</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>IX X U srce:</strong> terca, 20.</li>
        <li><strong>O K A žir:</strong> terca, 20.</li>
        <li><strong>VII VIII IX X list:</strong> kvarta, 50.</li>
        <li><strong>IX X U O K tikva:</strong> pet u nizu, 100.</li>
        <li><strong>X U K srce:</strong> nije niz, jer fali baba.</li>
      </ul>
      <p>Ista karta smije biti u dva zvanja. Ako imaš četiri dečka i uz to U O K srce, upisuješ 200 i 20.</p>
    </GuideSection>

    <GuideSection title="Kad se zvanja vide">
      <p>Čim je adut zvan, igra sama pronađe zvanja svakog igrača u punoj ruci od osam karata. Prije prve karte svi vide broj: „Zove 20”, „Zove 50” ili „Bez zvanja”. Tako se odmah zna koji tim upisuje zvanja. Karte zvanja tog tima svi vide odmah, sve do kraja prvog štiha. Drugi tim ne pokazuje ništa.</p>
      <GuideFigure src="/games/bela/zvanja.webp" alt="Zvanja u Beli: prije prve karte na stolu se vidi Ivan zove terca u žiru 20, sa kartama baba, kralj i as žir" caption="Prije prve karte: Ivan je zvao tercu u žiru (O K A) i svi vide njegove karte." />
    </GuideSection>

    <GuideSection title="Koje zvanje je jače">
      <p>Zvanja upisuje samo <strong>tim sa najjačim pojedinačnim zvanjem</strong>, ali onda sva svoja, i od oba igrača. Drugi tim ne upisuje nijedno. Zvanja se porede ovim redom:</p>
      <ol className="list-decimal pl-6 space-y-2">
        <li><strong>Bodovi.</strong> Kvarta (50) je jača od terce (20).</li>
        <li><strong>Dužina niza.</strong> Šest u nizu je jače od pet, iako oba vrijede 100.</li>
        <li><strong>Viša karta.</strong> Terca do asa je jača od terce do kralja.</li>
        <li><strong>Adut.</strong> Kod potpuno istih nizova jači je onaj u adutu.</li>
        <li><strong>Redoslijed.</strong> Ako je i to isto, jači je igrač koji je bliži onome ko otvara prvi štih.</li>
      </ol>
    </GuideSection>

    <GuideSection title="Primjeri">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>Ti imaš dvije terce, Ivan kvartu.</strong> Kvarta je najjače pojedinačno zvanje, pa Ivanov tim upisuje 50, a tvoj ništa, iako dvije terce zajedno daju 40.</li>
        <li><strong>Ti imaš kvartu, partnerka tercu, Mirza tercu do asa.</strong> Najjača je tvoja kvarta, pa vaš tim upisuje 50 i 20, ukupno 70. Mirzina terca se ne broji.</li>
        <li><strong>Ti imaš tercu do kralja, Ivan tercu do asa.</strong> Bodovi su isti, ali Ivanov niz ima višu kartu, pa njegov tim upisuje 20.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Bela">
      <p>Bela je kralj i baba aduta kod istog igrača. Vrijedi 20 i <strong>uvijek se upisuje</strong>, bez poređenja sa zvanjima drugog tima. Ne prijavljuje se na početku: igra je javi kad baciš drugu od te dvije karte.</p>
      <p>Bela i zvanja ulaze u zbir ruke. Tim koji je zvao adut mora imati više od protivnika zajedno sa zvanjima, pa jako zvanje protivnika može tvoj tim oboriti u pad. Kako se to računa, vidi u vodiču <Link href="/igre/bela/bodovanje" className="text-accent underline">bodovanje u Beli</Link>.</p>
    </GuideSection>

    <GuideSection title="Zvanje bez štiha ne važi">
      <p>Tim koji ne odnese nijedan štih nema potvrđeno zvanje ni belu. Ako drugi tim odnese svih osam štihova (štiglja), on upisuje i zvanja i belu tima bez štiha.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja o zvanjima">
      <h3 className="font-bold">Moram li sam prijaviti zvanje?</h3>
      <p>Ne. Igra pronađe zvanja čim je adut zvan i pokaže ih svima.</p>
      <h3 className="font-bold">Vrijedi li belot (svih osam u nizu) cijelu partiju?</h3>
      <p>Na Kartaonici ne. Osam u nizu vrijedi kao pet i više u nizu, 100 bodova.</p>
      <h3 className="font-bold">Upisuje li se bela i kad drugi tim ima jače zvanje?</h3>
      <p>Da. Izuzeci su pad, kad sve bodove ruke, i belu tima koji je zvao, dobija protivnik, i štiglja, kad belu tima bez štiha upisuje drugi tim.</p>
      <h3 className="font-bold">Gdje su ostala pravila?</h3>
      <p>U vodiču <Link href="/pravila/bela" className="text-accent underline">pravila Bele</Link>.</p>
    </GuideSection>
  </GameGuide>;
}

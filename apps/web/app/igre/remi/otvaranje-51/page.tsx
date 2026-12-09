import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/remi/otvaranje-51";
export const metadata = publicMetadata("Remi otvaranje 51 — kako se broji, sa primjerima | Kartaonica", "Kako se otvara u Remiju: koliko vrijede karte, as 1 ili 10, džoker u otvaranju, karta sa gomile i doložavanje. Primjeri do 51 i otvaranje od 41.", path, gameIsLive("remi"), "/games/remi/og.jpg");

/** Svaki primjer provjerava lib/seo.test.ts kroz classifyRemiMeld, remiMeldValue i validateRemiCommit. */
export default function RemiOpeningPage() {
  return <GameGuide game="remi" title="Otvaranje 51 u Remiju" intro="Prvo spuštanje karata u ruci mora vrijediti bar 51 bod. Ovdje je kako se broji, šta se računa, a šta ne, i primjeri koji prolaze i koji ne prolaze." path={path}>
    <GuideSection title="Pravilo u jednoj rečenici">
      <p>U potezu u kojem se prvi put otvaraš, kombinacije koje spustiš moraju zajedno vrijediti <strong>najmanje 51 bod</strong>. Tek poslije toga smiješ dodavati karte na tuđe kombinacije i mijenjati džokere.</p>
      <GuideFigure src="/games/remi/sto.webp" alt="Remi sto sa brojačem Otvaranje 0 od 51 iznad ruke igrača" caption="Brojač „Otvaranje” iznad ruke sabira kombinacije koje slažeš, pa odmah vidiš koliko ti fali do 51." />
    </GuideSection>

    <GuideSection title="Koliko vrijedi koja karta">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Vrijednost karata pri otvaranju</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Karta</th><th scope="col" className="p-3">Vrijedi</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">2 do 9</th><td className="p-3">Koliko piše na karti</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">10, dečko, dama, kralj</th><td className="p-3">10</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">As u kenti A-2-3</th><td className="p-3">1</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">As u kenti Q-K-A i u grupi asova</th><td className="p-3">10</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Džoker</th><td className="p-3">Kao karta koju mijenja</td></tr>
        </tbody>
      </table></div>
    </GuideSection>

    <GuideSection title="Primjeri koji prolaze">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>K♠ K♥ K♦ i 7♣ 8♣ 9♣:</strong> 30 + 24 = <strong>54</strong>. Dvije kombinacije, dovoljno za otvaranje.</li>
        <li><strong>10♠ J♠ Q♠ K♠ i 6♥ 6♣ 6♦:</strong> 40 + 18 = <strong>58</strong>.</li>
        <li><strong>Q♥ K♥ A♥ i 9♠ 9♥ 9♣ 9♦:</strong> as iznad kralja vrijedi 10, pa je kenta 30, a grupa 36. Ukupno <strong>66</strong>.</li>
        <li><strong>10♦ džoker Q♦ i 8♠ 8♥ 8♣:</strong> džoker stoji na mjestu dečka i vrijedi 10. Kenta je 30, grupa 24, ukupno <strong>54</strong>.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Primjeri koji ne prolaze">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>Q♠ Q♥ Q♦ i 4♣ 5♣ 6♣:</strong> 30 + 15 = 45. Fali šest bodova. Na stolu sa otvaranjem od 41 ovo prolazi.</li>
        <li><strong>A♥ 2♥ 3♥ i J♠ J♥ J♣:</strong> as ispod dvojke vrijedi samo 1, pa je kenta 6, a sa grupom ukupno 36.</li>
        <li><strong>K♣ A♣ 2♣:</strong> nije kombinacija, jer kenta ne ide preko kralja.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Džoker u otvaranju">
      <p>Džoker se računa kao karta koju mijenja, a igrač ne bira koja je to karta: džoker popunjava rupu u kenti, a ako rupe nema, ide na donji kraj. Zato <strong>7♥ 8♥ džoker</strong> znači 6-7-8 i vrijedi 21, a ne 7-8-9 (24). Kad donjeg kraja nema, kao kod <strong>A♥ 2♥ džoker</strong>, džoker ide gore i to je A-2-3.</p>
      <p>U jednoj kombinaciji može biti najviše jedan džoker, i uz njega bar dvije prave karte. Više o tome u vodiču <Link href="/igre/remi/dzoker" className="text-accent underline">džoker u Remiju</Link>.</p>
    </GuideSection>

    <GuideSection title="Šta se ne računa u 51">
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Doložene karte.</strong> U 51 ulaze samo nove kombinacije koje spustiš u tom potezu. Kad pređeš 51, u istom potezu smiješ i doložiti na sto, ali to ne povećava zbir.</li>
        <li><strong>Karta koju baciš.</strong> Potez se uvijek završava bacanjem, pa jedna karta mora ostati za gomilu.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Karta sa gomile i otvaranje">
      <p>Dok nisi otvoren, gornju kartu sa gomile smiješ uzeti samo ako njome otvaraš u istom potezu: ona mora ući u kombinacije, ne smije ostati u ruci. Ako otvaranje sa njom ne dostiže 51, potez ne prolazi. Kad si već otvoren, karta sa gomile smije ostati u ruci, ali je ne smiješ baciti u istom potezu.</p>
    </GuideSection>

    <GuideSection title="Otvaranje i zatvaranje u istom potezu">
      <p>Ako se otvoriš i istim potezom ostaneš bez karata (zadnju baciš na gomilu), zatvorio si <strong>iz ruke</strong>. To donosi −100, a ostalima se bodovi u toj ruci dupliraju. Kako se računa, vidi u vodiču <Link href="/igre/remi/bodovanje" className="text-accent underline">bodovanje u Remiju</Link>.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja o otvaranju">
      <h3 className="font-bold">Mogu li se otvoriti jednom kombinacijom?</h3>
      <p>Da, ako vrijedi 51 ili više. Na primjer kenta 9♠ 10♠ J♠ Q♠ K♠ A♠ vrijedi 59.</p>
      <h3 className="font-bold">Mogu li doložiti na tuđu kombinaciju prije otvaranja?</h3>
      <p>Ne. Doložavanje i zamjena džokera dolaze tek kad si otvoren, ili u istom potezu, pošto si već položio 51.</p>
      <h3 className="font-bold">Koliko pišem ako se ne otvorim do kraja ruke?</h3>
      <p>100 bodova, bez obzira na karte u ruci. Ako je neko zatvorio iz ruke, 200.</p>
    </GuideSection>
  </GameGuide>;
}

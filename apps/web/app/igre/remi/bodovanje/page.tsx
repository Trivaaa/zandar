import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/remi/bodovanje";
export const metadata = publicMetadata("Remi bodovanje — kazne, zatvaranje i iz ruke | Kartaonica", "Kako se boduje Remi: −40 za zatvaranje, kazne za karte u ruci, 100 za neotvorenog, zatvaranje iz ruke −100 i dupli bodovi. Primjeri ruke i kraj partije.", path, gameIsLive("remi"), "/games/remi/og.jpg");

/** Svaki broj na stranici provjerava lib/seo.test.ts kroz remiHandPoints i remiPlacements. */
export default function RemiScoringPage() {
  return <GameGuide game="remi" title="Bodovanje u Remiju" intro="U Remiju se bodovi skupljaju kao kazna: ko zatvori dobija minus, ostali pišu karte koje su im ostale. Pobjeđuje onaj sa najmanje bodova." path={path}>
    <GuideSection title="Bodovi u jednoj ruci">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Bodovi u ruci Remija</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Šta</th><th scope="col" className="p-3">Bodovi</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Zatvorio si</th><td className="p-3">−40</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Zatvorio si iz ruke</th><td className="p-3">−100</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Otvoren si, a neko drugi je zatvorio</th><td className="p-3">Zbir karata u ruci</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Nisi se otvorio</th><td className="p-3">100</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">Neko je zatvorio iz ruke</th><td className="p-3">Sve gore puta dva</td></tr>
        </tbody>
      </table></div>
    </GuideSection>

    <GuideSection title="Koliko košta karta u ruci">
      <ul className="list-disc pl-6 space-y-2">
        <li>2 do 9: koliko piše na karti.</li>
        <li>10, dečko, dama i kralj: 10.</li>
        <li>As: 10.</li>
        <li>Džoker: 20.</li>
      </ul>
      <p>Na primjer, ruka K♠ 7♦ džoker košta 10 + 7 + 20 = 37 bodova.</p>
    </GuideSection>

    <GuideSection title="Primjer ruke">
      <GuideFigure src="/games/remi/kraj-ruke.webp" width={720} height={510} narrow={false} alt="Rezultat ruke u Remiju: Ana zatvara −40, Marko 2, Jelena 7, igrač bez otvaranja 100" caption="Kraj ruke: Ana je zatvorila, ostali pišu ono što im je ostalo u ruci." />
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Ana</strong> je bacila zadnju kartu i piše <strong>−40</strong>.</li>
        <li><strong>Marko</strong> je otvoren, ostala mu je 2♦: piše <strong>2</strong>.</li>
        <li><strong>Jelena</strong> je otvorena, ostala joj je 7♣: piše <strong>7</strong>.</li>
        <li><strong>Ti</strong> se nisi otvorio: pišeš <strong>100</strong>, bez obzira na karte u ruci.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Zatvaranje iz ruke">
      <p>Iz ruke zatvara igrač koji se otvori i u istom potezu ostane bez karata: spusti sve kombinacije i baci zadnju kartu. On piše <strong>−100</strong>, a svima ostalima se bodovi te ruke dupliraju.</p>
      <p>Da je Ana u primjeru iznad zatvorila iz ruke, pisala bi −100. Marko bi pisao 4, Jelena 14, a ti 200.</p>
      <p>Na privatnom stolu zatvaranje iz ruke može biti i −80 ili −140. Kako se otvara, vidi u vodiču <Link href="/igre/remi/otvaranje-51" className="text-accent underline">otvaranje 51</Link>.</p>
    </GuideSection>

    <GuideSection title="Kad se špil potroši">
      <p>Kad u špilu nestane karata, gomila se jednom promiješa i igra ide dalje. Ako se špil potroši i drugi put, ruka se završava bez pobjednika: niko ne dobija minus, a svi pišu karte iz ruke, odnosno 100 ako se nisu otvorili.</p>
    </GuideSection>

    <GuideSection title="Kraj partije">
      <p>Partija na Kartaonici ima <strong>5 ruku</strong>. Na privatnom stolu može ih biti 3 ili 7. Bodovi iz svih ruku se sabiraju, a pobjeđuje onaj sa <strong>najmanje</strong> bodova. Minus je dobar rezultat.</p>
      <p>Na primjer, poslije pet ruku Ana ima −20, Marko 45, Jelena 45, a ti 130. Ana je prva, Marko i Jelena dijele drugo mjesto, a ti si četvrti.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja o bodovanju">
      <h3 className="font-bold">Da li se broje karte na stolu?</h3>
      <p>Ne. Karte koje si spustio na sto se ne broje, ni u plus ni u minus. Broje se samo karte koje ti ostanu u ruci.</p>
      <h3 className="font-bold">Zašto je džoker 20?</h3>
      <p>Da se ne bi čuvao do kraja. Više u vodiču <Link href="/igre/remi/dzoker" className="text-accent underline">džoker u Remiju</Link>.</p>
      <h3 className="font-bold">Koliko piše neotvoren igrač kad neko zatvori iz ruke?</h3>
      <p>200: kazna od 100 puta dva.</p>
    </GuideSection>
  </GameGuide>;
}

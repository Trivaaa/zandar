import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/remi/dzoker";
export const metadata = publicMetadata("Džoker u Remiju — pravila, zamjena i bacanje | Kartaonica", "Pravila za džokera u Remiju: koliko ih smije biti u kombinaciji, koju kartu mijenja, kako se uzima sa stola, smije li se baciti i koliko vrijedi u ruci.", path, gameIsLive("remi"), "/games/remi/og.jpg");

/** Svako pravilo provjerava lib/seo.test.ts kroz classifyRemiMeld, swapRemiJoker i remiDiscardError. */
export default function RemiJokerPage() {
  return <GameGuide game="remi" title="Džoker u Remiju" intro="U špilu su četiri džokera. Svaki mijenja bilo koju kartu, ali uz nekoliko pravila: koliko ih smije biti, koju kartu mijenja, kad se uzima sa stola i kad se smije baciti." path={path}>
    <GuideSection title="Džoker u kombinaciji">
      <ul className="list-disc pl-6 space-y-2">
        <li>U jednoj kombinaciji smije biti <strong>najviše jedan džoker</strong>.</li>
        <li>Uz džokera moraju biti <strong>bar dvije prave karte</strong>. Zato je najmanja kombinacija sa džokerom od tri karte, na primjer 8♥ 8♣ džoker.</li>
        <li>Džoker vrijedi kao karta koju mijenja: u <strong>8♥ 8♣ džoker</strong> on je osmica, pa grupa vrijedi 24.</li>
      </ul>
      <GuideFigure src="/games/remi/dzokeri.webp" alt="Remi sto sa dvije grupe na stolu: dvije petice sa džokerom i dva asa sa džokerom" caption="Dvije grupe sa džokerom na stolu: petice i asovi. Svaka ima dvije prave karte i jednog džokera." />
    </GuideSection>

    <GuideSection title="Koju kartu džoker mijenja">
      <p>Igrač ne bira šta je džoker. U grupi je džoker karta istog broja. U kenti džoker najprije popunjava rupu:</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>10♠ džoker Q♠:</strong> džoker je dečko, kenta vrijedi 30.</li>
        <li><strong>7♥ 8♥ džoker:</strong> rupe nema, pa džoker ide na donji kraj. To je 6-7-8, a ne 7-8-9.</li>
        <li><strong>A♥ 2♥ džoker:</strong> ispod asa nema mjesta, pa džoker ide gore. To je A-2-3.</li>
      </ul>
      <p>Džoker na stolu ostaje na svom mjestu i kad neko doloži kartu na kentu.</p>
    </GuideSection>

    <GuideSection title="Kako se džoker uzima sa stola">
      <p>Kad si otvoren, džokera sa stola možeš uzeti tako što na njegovo mjesto staviš pravu kartu. Svejedno je čija je kombinacija.</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Iz kente:</strong> treba ti tačno karta koju džoker mijenja. Iz 10♠ džoker Q♠ džokera uzima samo J♠.</li>
        <li><strong>Iz grupe:</strong> džoker ostaje dok grupa ima samo dvije prave karte, a i kad joj neko doda treću. Uzima se tek četvrtom pravom kartom, one boje koja u grupi fali. Kad je na stolu 5♠ 5♥ 5♦ džoker, džokera uzima 5♣.</li>
      </ul>
      <p>Uzeti džoker ide u ruku i možeš ga odmah upotrijebiti u novoj kombinaciji ili ga čuvati. Na privatnom stolu može se izabrati pravilo da uzeti džoker mora na sto u istom potezu.</p>
      <p>Prije otvaranja džokera ne možeš uzimati. U potezu u kojem se otvaraš možeš, ali tek kad su spuštene kombinacije dostigle 51. Kako se broji otvaranje, vidi u vodiču <Link href="/igre/remi/otvaranje-51" className="text-accent underline">otvaranje 51</Link>.</p>
    </GuideSection>

    <GuideSection title="Smije li se džoker baciti">
      <p>Sam džoker se ne baca na gomilu. Smije samo zajedno sa pravom kartom, i to tako da džoker ide <strong>ispod</strong>, a prava karta ostaje na vrhu gomile. Izuzetak: ako su ti u ruci ostali samo džokeri, jedan smiješ baciti sam.</p>
      <p>Na privatnom stolu može se izabrati da se džoker ne baca ni uz pravu kartu.</p>
    </GuideSection>

    <GuideSection title="Džoker koji ostane u ruci">
      <p>Kad neko zatvori, džoker u tvojoj ruci košta <strong>20 bodova</strong>, dvostruko više od kralja ili asa. Ako je neko zatvorio iz ruke, svi bodovi se dupliraju, pa džoker košta 40. Zato džoker ne čuvaj predugo: bolje ga je spustiti u kombinaciju nego ostati sa njim kad neko zatvori.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja o džokeru">
      <h3 className="font-bold">Mogu li u jednu kombinaciju staviti dva džokera?</h3>
      <p>Ne. Najviše jedan po kombinaciji, i uz njega bar dvije prave karte.</p>
      <h3 className="font-bold">Mogu li doložiti džokera na tuđu kombinaciju?</h3>
      <p>Da, ako si otvoren i ako u toj kombinaciji već nema džokera.</p>
      <h3 className="font-bold">Koliko vrijedi džoker u otvaranju?</h3>
      <p>Koliko i karta koju mijenja. Džoker na mjestu dečka vrijedi 10, na mjestu četvorke 4.</p>
      <h3 className="font-bold">Koliko ima džokera?</h3>
      <p>Četiri, uz dva špila od 52 karte. Bodovi za karte u ruci su u vodiču <Link href="/igre/remi/bodovanje" className="text-accent underline">bodovanje u Remiju</Link>.</p>
    </GuideSection>
  </GameGuide>;
}

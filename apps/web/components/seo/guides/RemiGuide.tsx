import Link from "next/link";
import { GuideSection } from "../GameGuide";
import { GuideFigure } from "../GuideFigure";

/**
 * Tijelo stranice /igre/remi. Izvor istine je DEFAULT_REMI_RULES i
 * REMI_HOUSE_OPTIONS (docs/remi-spec.md je mjestimično stariji: odluke 13 i 15).
 * Brojke iz teksta provjerava lib/seo.test.ts protiv motora.
 */
export function RemiGuide() {
  return <>
    <GuideFigure eager src="/games/remi/sto.webp" alt="Remi na Kartaonici: kombinacije na stolu, džoker u nizu, ruka od petnaest karata i brojač otvaranja 0 od 51" caption="Remi za stolom: kombinacije na stolu, ruka dolje i brojač do 51 za otvaranje." />

    <GuideSection title="Šta je Remi?">
      <p>Remi (kod nas često i „remi 51”) je igra slaganja karata. Igra se u dvoje, troje ili četvoro, svako za sebe, sa dva špila i četiri džokera: ukupno 108 karata. Cilj je da se riješiš karata slažući ih u kombinacije na stolu. Ko ostane sa kartama u ruci kad neko zatvori, piše kaznene bodove, a na kraju partije pobjeđuje onaj sa najmanje bodova.</p>
      <p>Na Kartaonici partija traje pet ruku. Na privatnom stolu možeš izabrati tri, pet ili sedam ruku i još nekoliko kućnih pravila.</p>
    </GuideSection>

    <GuideSection title="Kako se igra Remi u pet koraka">
      <ol className="list-decimal pl-6 space-y-4">
        <li><strong>Dijeljenje.</strong> Svako dobija 14 karata. Prvi igrač dobija 15 i u prvom potezu ne vuče, nego odmah slaže ili baca.</li>
        <li><strong>Vučenje.</strong> Na potezu vučeš jednu kartu iz špila ili uzimaš gornju kartu sa gomile odbačenih.</li>
        <li><strong>Otvaranje.</strong> Prvi put spuštaš kombinacije kad vrijede bar 51 bod zajedno. Dok se ne otvoriš, ne možeš dodavati karte na tuđe kombinacije. Detalji su u vodiču <Link href="/igre/remi/otvaranje-51" className="text-accent underline">otvaranje 51</Link>.</li>
        <li><strong>Doložavanje.</strong> Kad si otvoren, svoje karte dodaješ na bilo koju kombinaciju na stolu, svoju ili tuđu, i džokera možeš zamijeniti pravom kartom.</li>
        <li><strong>Bacanje i zatvaranje.</strong> Svaki potez završava bacanjem jedne karte na gomilu. Ko baci zadnju kartu, zatvara ruku i dobija −40. Ostali pišu karte koje su im ostale u ruci.</li>
      </ol>
    </GuideSection>

    <GuideSection title="Kombinacije: kenta i grupa">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Kombinacije u Remiju</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Kombinacija</th><th scope="col" className="p-3">Pravilo</th><th scope="col" className="p-3">Primjer</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3">Kenta (niz)</th><td className="p-3">Tri ili više karata iste boje zaredom. As ide ispod dvojke (A-2-3) ili iznad kralja (Q-K-A), nikad preko kralja (K-A-2 ne važi).</td><td className="p-3">7♥ 8♥ 9♥ 10♥</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3">Grupa</th><td className="p-3">Tri ili četiri karte iste vrijednosti, svaka druge boje.</td><td className="p-3">K♠ K♥ K♦</td></tr>
        </tbody>
      </table></div>
      <p>Džoker mijenja bilo koju kartu, ali u jednoj kombinaciji smije biti najviše jedan, i uz njega bar dvije prave karte. Sva pravila o džokeru su u vodiču <Link href="/igre/remi/dzoker" className="text-accent underline">džoker u Remiju</Link>.</p>
    </GuideSection>

    <GuideSection title="Koliko vrijede karte">
      <ul className="list-disc pl-6 space-y-2">
        <li>Karte od dvojke do devetke vrijede koliko piše na njima.</li>
        <li>Desetka, dečko, dama i kralj vrijede po 10.</li>
        <li>As vrijedi 10, osim u kenti A-2-3, gdje vrijedi 1.</li>
        <li>Džoker u kombinaciji vrijedi kao karta koju mijenja. Ako ti ostane u ruci na kraju ruke, kazna je 20.</li>
      </ul>
      <p>Iste vrijednosti važe za otvaranje i za kaznu na kraju ruke. Primjere računanja vidi u vodiču <Link href="/igre/remi/bodovanje" className="text-accent underline">bodovanje u Remiju</Link>.</p>
    </GuideSection>

    <GuideSection title="Savjeti za početnike">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>Dok nisi otvoren, kazna je uvijek 100.</strong> Svejedno je da li ti u ruci ostanu slike ili sitne karte. Zato je otvaranje važnije od svega.</li>
        <li><strong>Kad se otvoriš, prvo se riješi krupnih karata.</strong> Tada se broji svaka karta u ruci: kralj i as po 10, džoker 20.</li>
        <li><strong>Gomila nije uvijek besplatna.</strong> Dok nisi otvoren, kartu sa gomile smiješ uzeti samo ako njome u istom potezu otvoriš.</li>
        <li><strong>Uvijek ostavi kartu za bacanje.</strong> Potez se završava bacanjem, pa ne možeš sve karte spustiti na sto. Zatvara se bacanjem zadnje karte.</li>
        <li><strong>Iz ruke se isplati samo kad si blizu.</strong> Otvoriti i zatvoriti u istom potezu donosi −100, a ostalima duple bodove. Ali ako neko drugi zatvori prije tebe, a ti se nisi otvorio, pišeš 100.</li>
        <li><strong>Džoker ne bacaj uzalud.</strong> Smije na gomilu samo zajedno sa još jednom kartom, ispod nje. Bolje ga je potrošiti u kombinaciji.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Remi se ne igra svugdje isto">
      <p>Remi ima mnogo kućnih pravila. Ovo su razlike na koje ćeš najčešće naići i šta je na Kartaonici:</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Zatvaranje iz ruke:</strong> negdje −80, negdje −140; na Kartaonici −100, a na privatnom stolu biraš.</li>
        <li><strong>Džoker koji ostane u ruci:</strong> negdje 25 ili 50; na Kartaonici 20.</li>
        <li><strong>Bacanje džokera:</strong> negdje se džoker nikad ne baca; na Kartaonici ide samo uz drugu kartu, a na privatnom stolu možeš izabrati „nikad”.</li>
        <li><strong>Kraj partije:</strong> negdje se igra do 301, 501 ili 1001 boda; na Kartaonici se igra zadati broj ruku (3, 5 ili 7).</li>
        <li><strong>Otvaranje:</strong> negdje 41 umjesto 51; na privatnom stolu biraš.</li>
        <li><strong>Karta sa gomile poslije otvaranja:</strong> negdje mora odmah na sto; na Kartaonici smije ostati u ruci, osim ako sto izabere strožije pravilo.</li>
        <li><strong>Grupa iste boje:</strong> neka društva dozvoljavaju dvije karte iste boje u grupi; na Kartaonici je svaka karta grupe druge boje.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Brza partija ili sto za društvo">
      <p><strong>Brza igra:</strong> klikni „Igraj Remi”, unesi nadimak ako se traži i odmah sjedaš za sto.</p>
      <p><strong>Privatni sto:</strong> klikni „Napravi privatni sto”, izaberi kućna pravila (broj ruku, otvaranje 51 ili 41, zatvaranje iz ruke, džoker i gomila) i pošalji pozivnicu prijateljima.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja">
      <h3 className="font-bold">Koliko igrača može igrati Remi?</h3>
      <p>Dvoje, troje ili četvoro, svako za sebe.</p>
      <h3 className="font-bold">Koliko ima karata i džokera?</h3>
      <p>Dva špila od 52 karte i četiri džokera, ukupno 108. Svako dobija 14 karata, a prvi igrač 15.</p>
      <h3 className="font-bold">Koliko treba za otvaranje?</h3>
      <p>Bar 51 bod u kombinacijama spuštenim u istom potezu. Doložene karte se ne računaju. Primjeri su u vodiču <Link href="/igre/remi/otvaranje-51" className="text-accent underline">otvaranje 51</Link>.</p>
      <h3 className="font-bold">Šta znači „iz ruke”?</h3>
      <p>Otvoriš se i zatvoriš u istom potezu. Dobijaš −100, a svima ostalima se bodovi dupliraju.</p>
      <h3 className="font-bold">Šta je ako se špil potroši?</h3>
      <p>Gomila odbačenih karata se jednom promiješa i postaje novi špil. Ako se potroši i taj, ruka se završava bez zatvaranja i svi pišu karte iz ruke.</p>
      <h3 className="font-bold">Igra li se Remi za novac?</h3>
      <p>Ne. Na Kartaonici se igra samo za bodove, bez uloga i bez pravog novca.</p>
      <h3 className="font-bold">Moram li instalirati aplikaciju?</h3>
      <p>Ne. Remi igraš u pregledaču na telefonu ili računaru. Za Android postoji i aplikacija Kartaonica.</p>
      <h3 className="font-bold">Zašto piše „beta”?</h3>
      <p>Remi je najnovija igra na Kartaonici. Igra radi, ali ako primijetiš nešto čudno, javi nam preko dugmeta za grešku za stolom. Sva pravila su na stranici <Link href="/igre/remi/pravila" className="text-accent underline">Pravila Remija</Link>.</p>
    </GuideSection>
  </>;
}

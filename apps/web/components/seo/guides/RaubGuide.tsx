import Link from "next/link";
import { GuideSection } from "../GameGuide";
import { GuideFigure } from "../GuideFigure";

/**
 * Tijelo stranice /igre/raub. Opisuje varijantu Kartaonice (docs/raub-spec.md,
 * DEFAULT_RAUB_RULES). Brojke iz teksta provjerava lib/seo.test.ts protiv motora.
 */
export function RaubGuide() {
  return <>
    <GuideSection title="Šta je Raub?">
      <p>Raub je kafanska igra na štihove sa mađarskim kartama. Igra se u dvoje, troje ili četvoro, i svako igra za sebe. Svi kreću od 21 boda (ili od 11, za kraću partiju) i odbrojavaju prema nuli: svaki uzet štih skida jedan bod, a ko preuzme obavezu pa je ne ispuni, dobija kaznu. Pobjeđuje ko prvi stigne do nule ili ispod nje.</p>
      <p>U ruci su samo četiri karte, pa je jedna ruka gotova za minut-dva. Partija od 21 boda u četvoro traje obično dvadesetak minuta, a od 11 otprilike upola kraće.</p>
    </GuideSection>

    <GuideSection title="Kako se igra Raub u pet koraka">
      <ol className="list-decimal pl-6 space-y-4">
        <li><strong>Dijeljenje.</strong> Svako dobija četiri karte, a jedna se okreće na sredinu stola. Ta karta nudi boju aduta.</li>
        <li><strong>Ko nosi adut.</strong> Na okrenutu kartu igrači redom kažu „Raub”, „Moja”, „Štih” ili „Dalje”. Ko preuzme adut postaje nosilac i mora uzeti propisan broj štihova. Ako svi kažu „Dalje”, okreće se nova karta, najviše tri puta.</li>
        <li><strong>Idem ili ne idem.</strong> Kad je adut poznat, ostali biraju da li igraju ruku. Ko kaže „Ne idem”, odlaže karte i ta ruka mu ne donosi ni bodove ni kaznu.</li>
        <li><strong>Zamjena.</strong> Svako ko igra smije zamijeniti do četiri karte iz špila i dobija isto toliko novih.</li>
        <li><strong>Štihovi.</strong> Igraju se četiri štiha. Moraš odgovoriti na boju i nadjačati kartu na stolu ako možeš; ako nemaš boju, moraš baciti adut. Na kraju ruke se broje štihovi i upisuju bodovi.</li>
      </ol>
      <GuideFigure src="/games/raub/licitacija.webp" alt="Raub licitacija: na stolu okrenut srce kralj, djelilac bira Refa, Dalje ili Raub prije nego vidi svoje karte" caption="Djelilac na prvoj karti bira Raub, Dalje ili Refa, a svoje karte još ne vidi." />
    </GuideSection>

    <GuideSection title="Raub, Moja i Štih: koja je razlika?">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Načini preuzimanja aduta u Raubu</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Izjava</th><th scope="col" className="p-3">Ko smije</th><th scope="col" className="p-3">Na koju kartu</th><th scope="col" className="p-3">Mora štihova</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3">Raub</th><td className="p-3">Samo djelilac</td><td className="p-3">Prva okrenuta, ako je as, kralj, iber ili dečko</td><td className="p-3">2</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3">Moja</th><td className="p-3">Svako, redom od djelioca</td><td className="p-3">Svaka okrenuta karta</td><td className="p-3">2</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3">Štih</th><td className="p-3">Samo djelilac</td><td className="p-3">Prva okrenuta, ako je sedmica</td><td className="p-3">1</td></tr>
        </tbody>
      </table></div>
      <p>Kod Rauba i Štiha nosilac prvo mijenja karte i odbacuje jednu, pa tek onda uzima kartu sa stola. Kod „Moja” karta ostaje na stolu; kad svi zamijene, ko igra ruku i drži sedmicu aduta smije je dati za tu kartu.</p>
      <p>Djelilac na prvoj okrenutoj karti, kad smije Raub ili Štih, odlučuje <strong>prije nego pogleda svoje karte</strong>. Ostali svoje karte vide odmah.</p>
      <GuideFigure src="/games/raub/zamjena.webp" alt="Zamjena karata u Raubu: igrač bira karte koje mijenja, a kralj srce čeka na stolu sa natpisom Uzimaš ti" caption="Nosilac Rauba mijenja karte; okrenuta karta čeka na stolu dok ne završi." />
    </GuideSection>

    <GuideSection title="Refa: kad niko ne uzme adut">
      <p>Ako svi kažu „Dalje” i na treću okrenutu kartu, to je refa. Ruka se poništava, a sljedeća odigrana ruka se boduje duplo: štih tada skida dva boda, a kazna je dvostruka. Djelilac smije reći „Refa” i odmah, na prvu kartu, umjesto svog odgovora.</p>
      <p>Ruka sa „Štihom” se ne duplira i ne troši refu: duplo ide prva sljedeća ruka sa Raubom ili Mojom. Detalje i primjere vidi u <Link href="/igre/raub/bodovanje" className="text-accent underline">bodovanju Rauba</Link>.</p>
    </GuideSection>

    <GuideSection title="Savjeti za početnike">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>„Ne idem” je tvoje najjače oružje.</strong> Igrač koji igra ruku i ne uzme nijedan štih dobija +2. Bez aduta i bez jakih karata, 0 je bolje od +2.</li>
        <li><strong>Moja traži dva sigurna štiha.</strong> Računaj samo karte koje sigurno nose: asa aduta, kralja aduta uz asa, asa u boji koju niko ne siječe. Neuspjeh košta +3, a bez ijednog štiha +4.</li>
        <li><strong>U zamjeni čuvaj adute i aseve.</strong> Mijenjaj karte koje ne mogu donijeti štih. Kad se špil isprazni, zamjene više nema, pa oni koji mijenjaju zadnji ponekad dobiju manje.</li>
        <li><strong>Jaku kartu ne možeš uvijek sačuvati.</strong> Ako možeš nadjačati kartu na stolu, moraš. Na Kartaonici su karte koje ne smiješ baciti zatamnjene.</li>
        <li><strong>Poslije refe budi oprezniji.</strong> Sve vrijedi duplo: neuspjela Moja tada košta +6, a dobar štih −2.</li>
        <li><strong>Prati rezultat.</strong> Kad je neko blizu nule, svaki njegov štih ga vodi do pobjede. Ponekad se isplati igrati ruku i sa slabijim kartama, samo da mu uzmeš štih.</li>
      </ul>
      <GuideFigure src="/games/raub/stih.webp" alt="Štih u Raubu: igrač na potezu mora odgovoriti na boju, a karte koje ne smije baciti su zatamnjene" caption="Karte koje ne smiješ baciti su zatamnjene: moraš odgovoriti na boju i nadjačati ako možeš." />
    </GuideSection>

    <GuideSection title="Raub se ne igra svugdje isto">
      <p>Raub se uči za stolom, pa se pravila razlikuju od društva do društva. Ovo su razlike na koje ćeš najčešće naići i izbor Kartaonice:</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Broj okrenutih karata prije refe:</strong> negdje dvije, na Kartaonici tri.</li>
        <li><strong>Nadjačavanje:</strong> negdje se samo odgovara na boju; na Kartaonici moraš nadjačati kad možeš.</li>
        <li><strong>„Ne idem”:</strong> negdje svi igraju svaku ruku; na Kartaonici smiješ odustati, osim kad su svi prije tebe već odustali.</li>
        <li><strong>Kraj partije:</strong> negdje treba pogoditi tačno nulu; na Kartaonici pobjeđuje ko prvi stigne do nule ili ispod nje.</li>
        <li><strong>Zamjena sve četiri:</strong> negdje se tada dobija pet karata pa se jedna odbacuje; na Kartaonici dobiješ tačno četiri.</li>
        <li><strong>Početni bodovi:</strong> 21 ili 11. Kartaonica nudi oba; brza igra kreće od 21.</li>
        <li><strong>Mus i permus:</strong> neka društva igraju i te dodatne varijante. Na Kartaonici ih zasad nema.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Brza partija ili sto za društvo">
      <p><strong>Brza igra:</strong> klikni „Igraj Raub”, unesi nadimak ako se traži i odmah sjedaš za sto sa četiri mjesta. Ne moraš čekati da se okupi ekipa.</p>
      <p><strong>Privatni sto:</strong> klikni „Napravi privatni sto”, izaberi dvoje, troje ili četvoro igrača i početnih 21 ili 11 bodova, pa pošalji pozivnicu. Prijatelji otvaraju link, a domaćin odobrava ulazak.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja">
      <h3 className="font-bold">Koliko igrača može igrati Raub?</h3>
      <p>Dvoje, troje ili četvoro, svako za sebe. U brzoj igri za stolom su četiri mjesta.</p>
      <h3 className="font-bold">Kojim kartama se igra?</h3>
      <p>Mađaricama: 32 karte u četiri boje (srce, list, žir i tikva). Jačina je ista u svakoj boji: as, kralj, iber, dečko, desetka, devetka, osmica, sedmica.</p>
      <h3 className="font-bold">Šta znači „Raub”?</h3>
      <p>Djelilac na prvoj okrenutoj karti preuzima njenu boju kao adut i mora uzeti dva štiha. Smije samo kad je ta karta as, kralj, iber ili dečko, i bira prije nego vidi svoje karte.</p>
      <h3 className="font-bold">Moram li igrati svaku ruku?</h3>
      <p>Ne. Kad je adut poznat, možeš reći „Ne idem” i ruka ti ne nosi ni bodove ni kaznu. Izuzetak je kad su svi prije tebe odustali: tada moraš ići, jer nosilac nikad ne igra sam. U dvoje se zato uvijek igra.</p>
      <h3 className="font-bold">Šta je refa?</h3>
      <p>Ruka u kojoj niko nije uzeo adut ni na treću kartu. Poništava se, a sljedeća ruka sa Raubom ili Mojom se boduje duplo.</p>
      <h3 className="font-bold">Igra li se Raub za novac?</h3>
      <p>Ne. Na Kartaonici se igra samo za bodove, bez uloga i bez pravog novca.</p>
      <h3 className="font-bold">Moram li instalirati aplikaciju?</h3>
      <p>Ne. Raub igraš u pregledaču na telefonu ili računaru. Za Android postoji i aplikacija Kartaonica.</p>
      <h3 className="font-bold">Gdje su sva pravila?</h3>
      <p>Pravila sa svim detaljima su na stranici <Link href="/pravila/raub" className="text-accent underline">Pravila Rauba</Link>, a računanje bodova sa primjerima u <Link href="/igre/raub/bodovanje" className="text-accent underline">bodovanju Rauba</Link>. Za stolom pravila otvaraš iz menija.</p>
    </GuideSection>
  </>;
}

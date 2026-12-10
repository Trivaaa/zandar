import Link from "next/link";
import { GuideSection } from "../GameGuide";
import { GuideFigure } from "../GuideFigure";

/**
 * Tijelo stranice /igre/bela. Opisuje varijantu Kartaonice (docs/bela-spec.md,
 * DEFAULT_BELA_RULES). Brojke iz teksta provjerava lib/seo.test.ts protiv motora.
 */
export function BelaGuide() {
  return <>
    <GuideSection title="Šta je Bela (belot)?">
      <p>Bela, u nekim krajevima belot, igra se na štihove u četvoro: dvoje na dvoje, a partner ti sjedi preko puta. Na Kartaonici se igra sa 32 mađarske karte, u četiri boje: srce, list, tikva i žir. Jedan tim zove adut i mora skupiti više bodova od protivnika. Bodove donose karte iz štihova, zadnji štih i zvanja.</p>
      <p>Pobjeđuje tim koji prvi stigne do cilja: 501 ili 1001 u brzoj igri, a za privatnim stolom 501, 701 ili 1001. Partija do 501 traje otprilike četvrt sata, a do 1001 dvostruko duže.</p>
    </GuideSection>

    <GuideSection title="Kako se igra Bela u pet koraka">
      <ol className="list-decimal pl-6 space-y-4">
        <li><strong>Dijeljenje.</strong> Svako dobija šest karata koje vidi i još dvije zatvorene. Zatvorene karte (talon) okreneš tek kad je adut zvan.</li>
        <li><strong>Zvanje aduta.</strong> Od igrača desno od djelioca svako redom zove boju ili kaže „Dalje”. Prvi koji zove boju, zvao je adut za svoj tim. Ako svi kažu „Dalje”, djelilac mora zvati (mus).</li>
        <li><strong>Zvanja.</strong> Čim je adut zvan, svako uzima svoje dvije zatvorene karte, a igra sama nađe zvanja u ruci: nizove, četiri iste i belu. Prije prve karte svi vide ko koliko zove.</li>
        <li><strong>Osam štihova.</strong> Prvi štih otvara igrač desno od djelioca. Moraš odgovoriti na boju i ići jače ako možeš. Ko nema boju, baca adut.</li>
        <li><strong>Bodovanje.</strong> Sabiraju se karte, zadnji štih i zvanja. Tim koji je zvao mora imati više od protivnika, inače pada i sve ide protivniku.</li>
      </ol>
      <GuideFigure src="/games/bela/zvanje-aduta.webp" alt="Zvanje aduta u Beli: igrač bira srce, list, tikvu, žir ili Dalje, sa šest karata u ruci" caption="Zvanje aduta: šest karata vidiš, dvije su još zatvorene. Biraš boju ili „Dalje”." />
    </GuideSection>

    <GuideSection title="Jačina i vrijednost karata">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Jačina i bodovi karata u Beli</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Karta</th><th scope="col" className="p-3">U adutu</th><th scope="col" className="p-3">U ostalim bojama</th></tr></thead>
        <tbody>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">U (dečko)</th><td className="p-3">20, najjača</td><td className="p-3">2</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">IX</th><td className="p-3">14, druga po jačini</td><td className="p-3">0</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">A (as)</th><td className="p-3">11</td><td className="p-3">11, najjača</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">X</th><td className="p-3">10</td><td className="p-3">10</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">K (kralj)</th><td className="p-3">4</td><td className="p-3">4</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">O (baba)</th><td className="p-3">3</td><td className="p-3">3</td></tr>
          <tr className="border-b border-white/15"><th scope="row" className="p-3 font-normal">VIII i VII</th><td className="p-3">0</td><td className="p-3">0</td></tr>
        </tbody>
      </table></div>
      <p>Van aduta red jačine je A, X, K, O, U, IX, VIII, VII. U adutu je U, IX, A, X, K, O, VIII, VII. Karte nose 152 boda, a zadnji štih još 10, pa je u jednoj ruci 162 boda bez zvanja.</p>
    </GuideSection>

    <GuideSection title="Pravila za štih">
      <ul className="list-disc pl-6 space-y-2">
        <li>Moraš odgovoriti na traženu boju.</li>
        <li>Moraš ići jače kad možeš, i kad štih nosi tvoj partner.</li>
        <li>Ko nema traženu boju, mora baciti adut, i nadjačati adut na stolu ako može. Ako ne može, i dalje baca adut.</li>
        <li>Ko nema ni boju ni adut, baca bilo koju kartu.</li>
        <li>Kad štih već nosi adut, a ti imaš traženu boju, pratiš boju bilo kojom kartom te boje.</li>
      </ul>
      <GuideFigure src="/games/bela/stih.webp" alt="Štih u Beli: tražena je tikva, partner je sjekao dečkom aduta, a igraču je dozvoljena samo jedna karta" caption="Ivan je otvorio tikvom, Tamara je presjekla dečkom aduta. Ti imaš samo jednu tikvu, pa samo nju smiješ baciti." />
    </GuideSection>

    <GuideSection title="Zvanja i bela">
      <p>Tri karte u nizu iste boje su terca (20), četiri su kvarta (50), a pet i više 100. Četiri dečka vrijede 200, četiri devetke 150, a četiri asa, desetke, kralja ili babe po 100. Zvanja boduje samo tim sa najjačim zvanjem, ali onda sva svoja.</p>
      <p><strong>Bela</strong> je kralj i baba aduta kod istog igrača. Vrijedi 20 i uvijek se boduje. Javlja se sama kad baciš drugu od te dvije karte. Sve o tome, sa primjerima, u vodiču <Link href="/igre/bela/zvanja" className="text-accent underline">zvanja u Beli</Link>.</p>
      <GuideFigure src="/games/bela/bela.webp" alt="Bela na Kartaonici: poruka Bela! +20 kad igrač baci kralja aduta" caption="Kad baciš drugu kartu bele, igra javi „Bela! +20”." />
    </GuideSection>

    <GuideSection title="Savjeti za početnike">
      <ul className="list-disc pl-6 space-y-3">
        <li><strong>Zovi kad imaš čime.</strong> Dobar znak su tri aduta, ili dečko i devetka iste boje. Sa slabom rukom reci „Dalje”: ako zoveš i padneš, protivnik upisuje sve.</li>
        <li><strong>Kao djelilac misli unaprijed.</strong> Ako svi kažu „Dalje”, moraš zvati, pa već dok slušaš druge biraj boju u kojoj si najjači.</li>
        <li><strong>Broji adute.</strong> U svakoj boji ih je osam. Kad znaš koliko ih je izašlo, znaš i kad se tvoj as može izvući.</li>
        <li><strong>Čuvaj jak adut za kraj.</strong> Zadnji štih nosi 10 bodova više.</li>
        <li><strong>Pazi na desetku.</strong> Vrijedi 10, a van aduta je druga po jačini. Ne daj je protivniku bez potrebe, a partneru je daj kad on sigurno nosi štih.</li>
        <li><strong>Gledaj zvanja.</strong> Prije prve karte vidiš ko koliko zove. Ako protivnik ima 50, tvom timu treba više karata da bi prošao.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Bela se ne igra svugdje isto">
      <p>Bela ima mnogo kućnih pravila. Ovo su razlike na koje ćeš najčešće naići i šta je na Kartaonici:</p>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Dijeljenje:</strong> negdje se svih osam karata dijeli odmah; ovdje šest otvorenih i dvije zatvorene.</li>
        <li><strong>Svi kažu „Dalje”:</strong> negdje se dijeli ponovo ili ide drugi krug; ovdje djelilac mora zvati.</li>
        <li><strong>Jače na partnera:</strong> u francuskom belotu nije obavezno ići jače kad štih nosi partner; ovdje jeste.</li>
        <li><strong>Ko boduje zvanja:</strong> negdje oba tima upisuju sva svoja zvanja; ovdje samo tim sa najjačim zvanjem.</li>
        <li><strong>Pad:</strong> negdje protivnik dobija samo karte; ovdje dobija sve, i zvanja tima koji je zvao.</li>
        <li><strong>Jednaki bodovi:</strong> negdje je to pad; ovdje bodovi tima koji je zvao vise i prelaze na sljedeću ruku.</li>
        <li><strong>Upis:</strong> negdje se bodovi dijele sa 10 (16 umjesto 162); ovdje se upisuju puni.</li>
        <li><strong>Belot, svih osam u nizu:</strong> negdje dobija cijelu partiju; ovdje vrijedi kao niz od pet i više, 100.</li>
        <li><strong>Oba tima pređu cilj:</strong> negdje pobjeđuje tim sa više bodova; ovdje tim koji je u toj ruci zvao adut.</li>
      </ul>
    </GuideSection>

    <GuideSection title="Brza partija ili sto za društvo">
      <p><strong>Brza igra:</strong> klikni „Igraj Bela” i za nekoliko sekundi sjedaš za sto, bez dogovaranja ekipe. Cilj (501 ili 1001) biraš u Profilu.</p>
      <p><strong>Privatni sto:</strong> klikni „Napravi privatni sto”, izaberi cilj 501, 701 ili 1001 i pošalji pozivnicu. Timovi idu po redu ulaska: prvi i treći protiv drugog i četvrtog. Kako to izgleda korak po korak, vidi u vodiču <Link href="/igre/bela/sa-prijateljima" className="text-accent underline">Bela sa prijateljima</Link>.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja">
      <h3 className="font-bold">Da li je Bela isto što i belot?</h3>
      <p>Da, to je ista igra pod dva imena. Kućna pravila se razlikuju od društva do društva, a ova stranica opisuje pravila Kartaonice.</p>
      <h3 className="font-bold">Koliko igrača treba?</h3>
      <p>Tačno četiri, u dva tima. Partneri sjede preko puta.</p>
      <h3 className="font-bold">Do koliko se igra?</h3>
      <p>Brza igra do 501 ili 1001, privatni sto do 501, 701 ili 1001.</p>
      <h3 className="font-bold">Koja je najjača karta?</h3>
      <p>Dečko (U) aduta, pa devetka aduta. Van aduta najjači je as.</p>
      <h3 className="font-bold">Šta je mus?</h3>
      <p>Kad svi kažu „Dalje”, djelilac mora zvati adut. Tim koji je zvao i dalje mora imati više bodova od protivnika.</p>
      <h3 className="font-bold">Šta je štiglja?</h3>
      <p>Kad jedan tim odnese svih osam štihova. Dobija još 90 bodova, a drugi tim ne upisuje ništa. Primjeri su u vodiču <Link href="/igre/bela/bodovanje" className="text-accent underline">bodovanje u Beli</Link>.</p>
      <h3 className="font-bold">Moram li sam prijaviti zvanja?</h3>
      <p>Ne. Igra ih nađe čim je adut zvan i pokaže svima koliko ko zove, a karte zvanja tima koji ih upisuje vide se odmah.</p>
      <h3 className="font-bold">Zašto piše Beta?</h3>
      <p>Bela je na Kartaonici nova. Ako primijetiš grešku, prijavi je dugmetom sa bubom na stolu: uz prijavu ide i stanje partije, pa je lakše popraviti.</p>
    </GuideSection>
  </>;
}

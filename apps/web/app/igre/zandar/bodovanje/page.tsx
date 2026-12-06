import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { publicMetadata } from "@/lib/seo";

const path = "/igre/zandar/bodovanje";
export const metadata = publicMetadata("Žandar bodovanje — mala, velika i mak | Kartaonica", "Kako se računaju bodovi u Žandaru: najviše karata, mak, velika i mala. Primjeri rezultata, neriješenog broja karata i igre u timovima.", path);

export default function ScoringPage() {
  return <GameGuide game="zandar" title="Bodovanje u Žandaru" intro="U jednoj ruci dijeli se najviše pet bodova. Ovdje su pravila i primjeri za Žandar koji se igra na Kartaonici." path={path}>
    <GuideSection title="Šta donosi bodove?">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Bodovi za jednu ruku Žandara</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Uslov</th><th scope="col" className="p-3">Bodovi</th></tr></thead>
        <tbody>{[["Najviše skupljenih karata", "2"], ["Mak — najviše trefova", "1"], ["Velika — desetka karo (10 ♦)", "1"], ["Mala — dvojka tref (2 ♣)", "1"]].map(([label, points]) => <tr key={label} className="border-b border-white/15"><th scope="row" className="p-3 font-normal">{label}</th><td className="p-3">{points}</td></tr>)}</tbody>
      </table></div>
      <p>Za najviše karata i najviše trefova mora postojati jedan pobjednik. Ako je najveći broj izjednačen, bodovi za tu kategoriju se ne dodjeljuju.</p>
    </GuideSection>
    <GuideSection title="Primjer: rezultat 4 : 1">
      <p>Ana je skupila 30 karata, od toga 8 trefova, i desetku karo. Marko ima 22 karte, 5 trefova i dvojku tref.</p>
      <ul className="list-disc pl-6 space-y-2"><li>Ana: 2 za karte + 1 za mak + 1 za veliku = <strong>4 boda</strong>.</li><li>Marko: 1 za malu = <strong>1 bod</strong>.</li></ul>
      <p>Mala se računa i kao tref pri određivanju maka, a njen dodatni bod pripada onome ko ju je skupio.</p>
    </GuideSection>
    <GuideSection title="Primjer: isti broj karata">
      <p>Oboje imaju po 26 karata. Ana ima 7 trefova i malu, a Marko 6 trefova i veliku.</p>
      <p>Niko ne dobija 2 boda za najviše karata. Ana dobija 1 za mak i 1 za malu, Marko 1 za veliku. Rezultat ruke je <strong>2 : 1</strong>, pa su podijeljena samo tri boda.</p>
    </GuideSection>
    <GuideSection title="Kako se broji u četvoro?">
      <p>Partneri skupljaju karte na zajedničku gomilu. Broj karata i trefova računa se za tim, a mala i velika takođe pripadaju timu koji ih je osvojio.</p>
    </GuideSection>
    <GuideSection title="Česte nedoumice">
      <h3 className="font-bold">Donosi li žandar ili čišćenje stola dodatni bod?</h3><p>Ne u ovoj varijanti. Žandar pomaže da skupiš karte, ali bodovi dolaze iz četiri kategorije u tabeli.</p>
      <h3 className="font-bold">Kome pripadaju karte koje ostanu na stolu?</h3><p>Kad se potroše špil i karte u rukama, dobija ih igrač koji je posljednji kupio. I te karte ulaze u bodovanje.</p>
      <h3 className="font-bold">Kada se završava partija?</h3><p>Bodovi se sabiraju kroz više ruku do cilja odabranog za sto: 11 ili 21. Rezultat prethodne ruke ostaje i dodaju mu se novi bodovi.</p>
    </GuideSection>
  </GameGuide>;
}

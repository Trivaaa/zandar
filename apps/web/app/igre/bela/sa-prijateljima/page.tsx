import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/bela/sa-prijateljima";
export const metadata = publicMetadata("Bela (belot) online sa prijateljima — privatni sto | Kartaonica", "Kako napraviti privatni sto za Belu (belot), poslati pozivnicu i okupiti četiri igrača u dva tima. Igranje u pregledaču, bez obavezne instalacije.", path, gameIsLive("bela"), "/games/bela/og.jpg");

export default function FriendsPage() {
  return <GameGuide game="bela" title="Bela online sa prijateljima" intro="Okupite četvoro, podijelite se u dva tima i igrajte preko linka. Jedna osoba napravi sto, a ostali otvore pozivnicu." path={path}>
    <figure className="overflow-hidden rounded-token-lg border border-white/20">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/games/bela-private-table.webp" width={960} height={640} loading="lazy" className="w-full h-auto" alt="Pravljenje privatnog stola za Belu: četiri igrača, izbor cilja 501, 701 ili 1001 i izgleda stola" />
      <figcaption className="px-4 py-3 text-sm text-muted">Podešavanje privatnog stola za Belu.</figcaption>
    </figure>
    <GuideSection title="Od pozivnice do prve ruke">
      <ol className="list-decimal pl-6 space-y-5">
        <li><strong>Napravi privatni sto.</strong> Dugme na ovoj stranici unaprijed bira Belu. Unesi nadimak ako se traži i odaberi cilj partije: 501, 701 ili 1001 bod.</li>
        <li><strong>Pošalji pozivnicu.</strong> U čekaonici kopiraj link ili ga podijeli aplikacijom koju koristite za dogovor.</li>
        <li><strong>Prijatelji otvaraju link.</strong> Svako ulazi sa svog telefona ili računara i traži mjesto za stolom. Domaćin odobrava zahtjeve.</li>
        <li><strong>Provjerite timove.</strong> Partneri sjede preko puta. Prije početka provjerite raspored mjesta u čekaonici.</li>
        <li><strong>Pokrenite partiju.</strong> Kad se sto popuni, igra počinje automatski. Zato prije ulaska posljednjeg igrača provjerite da ste spremni.</li>
      </ol>
    </GuideSection>
    <GuideSection title="Šta je potrebno ekipi?">
      <p>Četiri igrača, internet veza i pregledač. Ne morate svi koristiti isti uređaj, a instalacija aplikacije nije uslov za igranje na webu.</p>
      <p>Bela se igra dva na dva. Prije početka pogledajte pravila Kartaonice: kućne varijante mogu se razlikovati u zvanjima i obaveznom nadjačavanju.</p>
    </GuideSection>
    <GuideSection title="Ako neko ne može ući">
      <p>Provjerite da je otvoren najnoviji link, da sto ima slobodno mjesto i da domaćin vidi zahtjev za ulazak. Ako je sto pun, sam link ne otvara peto mjesto.</p>
      <p>Ako već imaš aktivnu partiju, prvo se vrati za taj sto ili završi izlazak iz njega prije pravljenja novog.</p>
    </GuideSection>
  </GameGuide>;
}

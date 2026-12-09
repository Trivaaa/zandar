import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/raub/bodovanje";
export const metadata = publicMetadata("Raub bodovanje — štihovi, kazne i refa | Kartaonica", "Kako se računaju bodovi u Raubu: −1 za svaki štih, kazne +2, +3 i +4, „Ne idem” i duplo poslije refe. Primjeri ruku i kraj partije.", path, gameIsLive("raub"), "/games/raub/og.jpg");

/** Brojke iz primjera provjerava lib/seo.test.ts kroz raubScoreDelta i raubPlacements. */
const POINTS: [string, string][] = [
  ["Svaki uzet štih", "−1"],
  ["Igraš ruku, a ne uzmeš nijedan štih", "+2"],
  ["Nosilac Štiha (mora 1) bez ijednog štiha", "+2"],
  ["Nosilac Rauba ili Moje (mora 2) sa jednim štihom", "+3"],
  ["Nosilac Rauba ili Moje bez ijednog štiha", "+4"],
  ["„Ne idem”", "0"],
];

export default function RaubScoringPage() {
  return <GameGuide game="raub" title="Bodovanje u Raubu" intro="U Raubu se bodovi skidaju, ne skupljaju. Svi kreću od 21 ili 11, a pobjeđuje ko prvi stigne do nule. Ovdje su sva pravila računanja i primjeri ruku." path={path}>
    <GuideSection title="Koliko vrijedi koja ruka?">
      <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Bodovi za jednu ruku Rauba</caption>
        <thead><tr className="border-b border-white/30"><th scope="col" className="p-3">Šta se desilo</th><th scope="col" className="p-3">Bodovi</th></tr></thead>
        <tbody>{POINTS.map(([label, points]) => <tr key={label} className="border-b border-white/15"><th scope="row" className="p-3 font-normal">{label}</th><td className="p-3 font-bold">{points}</td></tr>)}</tbody>
      </table></div>
      <p>Nosilac koji ispuni obavezu ne dobija nagradu posebno: i njemu svaki štih skida po jedan bod. Kad ne ispuni obavezu, kazna zamjenjuje štihove: nosilac Moje koji uzme jedan štih ne skida jedan bod, nego dobija +3.</p>
      <p>U ruci su četiri štiha, pa jedna ruka može skinuti najviše četiri boda, a poslije refe osam.</p>
    </GuideSection>

    <GuideSection title="Primjer: uspješan Raub">
      <p>Zvonko dijeli i ima 21 bod. Na prvu kartu, kralja srce, kaže „Raub” i uzme tri štiha. Obaveza (dva štiha) je ispunjena, pa mu se skidaju sva tri: <strong>21 → 18</strong>.</p>
      <p>Milica je igrala ruku i uzela četvrti štih: sa 21 ide na 20. Goga i Marko su rekli „Ne idem” i ostaju na 21.</p>
    </GuideSection>

    <GuideSection title="Primjer: Moja sa jednim štihom">
      <p>Goga ima 15 bodova i kaže „Moja”, ali uzme samo jedan štih. Morala je dva, pa umjesto −1 dobija kaznu +3: <strong>15 → 18</strong>. Da nije uzela nijedan, kazna bi bila +4, pa bi išla na 19.</p>
    </GuideSection>

    <GuideSection title="Primjer: Štih i igrač bez štiha">
      <p>Marko dijeli sa 9 bodova. Na talonu je sedmica i on kaže „Štih”, pa mora uzeti jedan štih. Ako ga uzme, ide na 8. Ako ne uzme nijedan, dobija +2 i ide na <strong>11</strong>.</p>
      <p>Isto pravilo važi i za svakog ko igra ruku a nije nosilac: Milica ima 12, kaže „Idem” i ne uzme nijedan štih, pa ide na <strong>14</strong>. Da je rekla „Ne idem”, ostala bi na 12. Zato se bez jakih karata obično ne ide.</p>
    </GuideSection>

    <GuideSection title="Poslije refe sve vrijedi duplo">
      <p>Kad niko ne uzme adut ni na treću okrenutu kartu, ruka se poništava (refa), a sljedeća ruka se boduje duplo. Snimak ispod je stvarna ruka poslije refe:</p>
      <GuideFigure src="/games/raub/kraj-ruke.webp" width={720} height={481} narrow={false} alt="Tabela ruke u Raubu poslije refe: Milica.K Moja jedan od dva štiha +6 kazna sa 17 na 23, Goga tri štiha −6 sa 10 na 4, Ti i Marko ne idu" caption="Ruka poslije refe: kazna +3 postaje +6, a tri štiha skidaju šest bodova." />
      <ul className="list-disc pl-6 space-y-2">
        <li>Milica.K je rekla „Moja” i uzela jedan od dva štiha: kazna +3 × 2 = <strong>+6</strong>, sa 17 na 23.</li>
        <li>Goga je uzela tri štiha: −3 × 2 = <strong>−6</strong>, sa 10 na 4.</li>
        <li>Ti i Marko niste išli: <strong>0</strong>, i duplo od nule je nula.</li>
      </ul>
      <p>Svaka refa duplira po jednu ruku. Dvije refe zaredom ne daju ×4, nego dvije duple ruke jednu za drugom. Ruka sa „Štihom” se ne duplira i ne troši refu: duplo čeka prvu ruku sa Raubom ili Mojom.</p>
    </GuideSection>

    <GuideSection title="Kad se završava partija?">
      <p>Partija se završava na kraju ruke u kojoj je neko stigao do nule ili ispod nje. Pobjeđuje ko ima najmanje bodova, a ostali se rangiraju po bodovima.</p>
      <p><strong>Primjer:</strong> Goga ima 2 boda i uzme tri štiha, pa ide na −1. U istoj ruci Marko sa 1 boda uzme jedan štih i ide na 0. Oboje su stigli do nule, ali Goga ima manje, pa je ona prva, a Marko drugi. Ako dvoje završe sa istim brojem bodova, dijele mjesto.</p>
      <p>Partija može krenuti od 21 ili od 11 bodova. Brza igra kreće od 21, a na privatnom stolu biraš. Od 11 partija traje otprilike upola kraće.</p>
    </GuideSection>

    <GuideSection title="Česte nedoumice">
      <h3 className="font-bold">Da li nosilac dobija nešto više kad ispuni obavezu?</h3>
      <p>Ne. Kao i ostali, skida po jedan bod za svaki uzet štih. Prednost nosioca je adut, a rizik kazna.</p>
      <h3 className="font-bold">Šta dobija ko kaže „Ne idem”?</h3>
      <p>Nula: bodovi mu ostaju isti, i u duploj ruci poslije refe.</p>
      <h3 className="font-bold">Može li se bodovanje vidjeti za stolom?</h3>
      <p>Da. Poslije svake ruke Kartaonica prikazuje štihove, promjenu i nove bodove za svakog igrača, a dugme „Tabela” pokazuje sve ruke partije.</p>
      <p>Sva pravila igre su na stranici <Link href="/pravila/raub" className="text-accent underline">Pravila Rauba</Link>.</p>
    </GuideSection>
  </GameGuide>;
}

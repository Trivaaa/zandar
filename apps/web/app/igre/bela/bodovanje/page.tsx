import Link from "next/link";
import { GameGuide, GuideSection } from "@/components/seo/GameGuide";
import { GuideFigure } from "@/components/seo/GuideFigure";
import { gameIsLive, publicMetadata } from "@/lib/seo";

const path = "/igre/bela/bodovanje";
export const metadata = publicMetadata("Bela (belot) bodovanje — 162, pad, visi i štiglja | Kartaonica", "Kako se boduje Bela: 162 boda u ruci, prolaz i pad tima koji je zvao, jednaki bodovi koji vise, štiglja +90 i kraj partije na 501, 701 ili 1001. Sa primjerima.", path, gameIsLive("bela"), "/games/bela/og.jpg");

/** Svaki broj na stranici provjerava lib/seo.test.ts kroz belaHandAward i belaMatchWinner. */
export default function BelaScoringPage() {
  return <GameGuide game="bela" title="Bodovanje u Beli" intro="Svaki tim sabira karte iz svojih štihova, zadnji štih i zvanja. Tim koji je zvao adut mora imati više od protivnika. Ovdje je kako se računa, sa stvarnim rukama sa Kartaonice." path={path}>
    <GuideSection title="Odakle bodovi">
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Karte:</strong> 152 boda u svim kartama. U adutu dečko 20, devetka 14, as 11, desetka 10, kralj 4, baba 3. Van aduta as 11, desetka 10, kralj 4, baba 3, dečko 2.</li>
        <li><strong>Zadnji štih:</strong> još 10, pa je u ruci 162 boda.</li>
        <li><strong>Zvanja i bela:</strong> dodaju se na to. Sve o njima u vodiču <Link href="/igre/bela/zvanja" className="text-accent underline">zvanja u Beli</Link>.</li>
      </ul>
      <p>Bodovi se upisuju puni, ne dijele se sa 10.</p>
    </GuideSection>

    <GuideSection title="Prolaz: tim koji je zvao ima više">
      <p>Tim koji je zvao adut mora imati <strong>više od protivnika</strong>, računajući karte, zadnji štih, zvanja i belu. Ako ima, oba tima upisuju svoje.</p>
      <GuideFigure src="/games/bela/prolaz.webp" width={720} height={653} narrow={false} alt="Kraj ruke u Beli, prolaz: mi karte 119, vi karte 43 i zvanja 20, upisuje se 119 : 63" caption="Zvali smo mi i prošli: 119 prema 63." />
      <p>U ovoj ruci smo zvali mi. Imamo 119 iz karata, a protivnik 43 iz karata i tercu od 20, ukupno 63. Pošto je 119 više od 63, upisuje se 119 : 63.</p>
    </GuideSection>

    <GuideSection title="Pad: tim koji je zvao ima manje">
      <p>Ako tim koji je zvao ima manje od protivnika, <strong>pada</strong>. Protivnik tada upisuje sve bodove ruke: svoje, karte tima koji je zvao, pa i njegova zvanja i belu. Tim koji je pao upisuje 0.</p>
      <GuideFigure src="/games/bela/pad.webp" width={720} height={653} narrow={false} alt="Kraj ruke u Beli, pad: zvali su oni sa 43 boda, mi imamo 139, upisuje se 182 : 0" caption="Zvali su oni i pali: 43 prema 139, pa mi upisujemo svih 182." />
      <p>Ovdje je zvao protivnik. Imao je 23 iz karata i tercu od 20, ukupno 43, a mi 139. Protivnik je pao, pa mi upisujemo 139 + 43 = 182, a on 0.</p>
    </GuideSection>

    <GuideSection title="Jednako: bodovi vise">
      <p>Ako oba tima imaju isto, bodovi tima koji je zvao <strong>vise</strong>. Protivnik odmah upisuje svoje, a bodovi koji vise idu pobjedniku sljedeće ruke: timu koji je tada zvao ako prođe, ili protivniku ako taj tim padne.</p>
      <p>Na primjer, ruka bez zvanja završi 81 : 81. Protivnik upisuje 81, a naših 81 visi. U sljedećoj ruci protivnik zove i prođe sa 100 prema 62. Tada protivnik upisuje 100 + 81 = 181, a mi 62. Ako i sljedeća ruka visi, bodovi se sabiraju i čekaju dalje.</p>
    </GuideSection>

    <GuideSection title="Štiglja">
      <p>Tim koji odnese svih osam štihova ima <strong>štiglju</strong> i dobija još 90. Bez zvanja to je 152 + 10 + 90 = 252, a drugi tim upisuje 0.</p>
      <p>Tim bez ijednog štiha nema potvrđena zvanja ni belu. Njih upisuje tim sa štigljom. Ako je drugi tim imao tercu, štiglja donosi 252 + 20 = 272.</p>
    </GuideSection>

    <GuideSection title="Kraj partije">
      <p>Pobjeđuje tim koji prvi stigne do cilja: 501 ili 1001 u brzoj igri, a za privatnim stolom 501, 701 ili 1001. Ako oba tima pređu cilj u istoj ruci, pobjeđuje tim koji je u toj ruci zvao adut, čak i kad ima manje bodova.</p>
      <p>Na primjer, partija je do 501, mi imamo 420, a protivnik 490. Mi zovemo i prolazimo sa 90 prema 72. Sada je 510 : 562 i oba tima su preko 501, ali pobjeđujemo mi, jer smo mi zvali.</p>
    </GuideSection>

    <GuideSection title="Česta pitanja o bodovanju">
      <h3 className="font-bold">Koliko bodova ima jedna ruka?</h3>
      <p>162 bez zvanja: 152 u kartama i 10 za zadnji štih. Sa zvanjima i belom više.</p>
      <h3 className="font-bold">Šta ako tim koji je zvao ima tačno pola?</h3>
      <p>Ako je jednako, bodovi vise. Ako ima manje od protivnika, pada.</p>
      <h3 className="font-bold">Upisuje li tim koji je pao svoja zvanja?</h3>
      <p>Ne. Kod pada sva zvanja i bela tima koji je zvao idu protivniku.</p>
      <h3 className="font-bold">Gdje su ostala pravila?</h3>
      <p>U vodiču <Link href="/pravila/bela" className="text-accent underline">pravila Bele</Link>.</p>
    </GuideSection>
  </GameGuide>;
}

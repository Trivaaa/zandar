import type { ReactNode } from "react";

/**
 * Sadržaj pravila Tablića (docs/tablic-spec.md, „Pravila igre" i odluke 1–13) —
 * isti okvir i format kao „Pravila Bele". Kratko, krupno, za stolom.
 */
export function TablicRulesBody({ SectionTitle }: { SectionTitle: (p: { children: ReactNode }) => ReactNode }) {
  return (
    <div className="space-y-5 font-sans text-base">
      <section>
        <SectionTitle>🎯 Cilj igre</SectionTitle>
        <p>
          Nosi karte sa stola i skupljaj bodove. Igra se jedan na jedan ili dvoje na dvoje (partner ti sjedi preko puta).
          Brza igra ide do 51, a sto s prijateljima do 101 ili 51. Rezultat se gleda na kraju ruke: ko je stigao do cilja,
          pobjeđuje najveći zbir. Ako je zbir isti, igra se još jedna ruka.
        </p>
      </section>

      <section>
        <SectionTitle>🃏 Karte i vrijednosti</SectionTitle>
        <p>Igra se sa 52 karte, bez džokera. Boja nije važna za nošenje.</p>
        <ul className="list-disc pl-5 space-y-1 mt-2">
          <li>Karte od 2 do 10 vrijede koliko piše na njima.</li>
          <li>
            <b>Žandar 12, dama 13, kralj 14.</b>
          </li>
          <li>
            <b>As je 1 ili 11</b>, kako ti više odgovara.
          </li>
        </ul>
      </section>

      <section>
        <SectionTitle>🂠 Dijeljenje</SectionTitle>
        <p>
          Na početku ruke 4 karte idu otvoreno na sto, a svako dobija po 6. Kad svi odigraju svih 6, dijeli se ponovo po 6,
          dok se špil ne potroši. Igra ide na desno, a prvi igra igrač desno od djelioca. Djelilac se mijenja svaku ruku.
        </p>
      </section>

      <section>
        <SectionTitle>✋ Nošenje</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Kartom nosiš kartu iste vrijednosti ili grupu karata čiji je zbir jednak njoj.</li>
          <li>
            Jednim potezom možeš nositi <b>više grupa</b>: devetkom 4 + 5 i 6 + 3. Svaka karta sa stola ide samo u jednu
            grupu.
          </li>
          <li>Nošenje nije obavezno. Kartu smiješ samo spustiti na sto i kad bi mogla nositi.</li>
          <li>Kad nemaš šta da nosiš, karta ostaje na stolu.</li>
        </ul>
      </section>

      <section>
        <SectionTitle>✨ Tabla</SectionTitle>
        <p>
          Ko odnese sve karte sa stola, upisuje tablu: <b>+1 bod</b>. Tabla se ne broji kad sto očisti zadnja karta ruke.
        </p>
      </section>

      <section>
        <SectionTitle>🧮 Bodovi ruke</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Svaki as, kralj, dama, žandar i desetka nose po 1 bod.</li>
          <li>
            <b>Velika</b> (10 karo) nosi 2, a <b>Mala</b> (2 tref) 1.
          </li>
          <li>Ko ima najviše karata, dobija 3. Kod 26 : 26 te bodove ne dobija niko.</li>
          <li>U ruci je ukupno 25 bodova, plus table.</li>
          <li>
            Karte koje ostanu na stolu na kraju ruke dobija <b>zadnji koji je nosio</b> (bez table). Ako niko nije nosio,
            dobija ih djelilac.
          </li>
        </ul>
      </section>
    </div>
  );
}

import type { ReactNode } from "react";

/** Pravila Žandara — list u igri (`RulesModal`) i stranica `/pravila/zandar`. */
export function ZandarRulesBody({ SectionTitle }: { SectionTitle: (p: { children: ReactNode }) => ReactNode }) {
  return (
    <div className="space-y-5 font-sans text-base">
      <section>
        <SectionTitle>🎯 Cilj igre</SectionTitle>
        <p>
          Prvi igrač (ili tim, kad četvorica igraju dvojica na dvojicu) koji
          dostigne ciljni broj poena (11 ili 21) pobjeđuje.
        </p>
      </section>

      <section>
        <SectionTitle>🎴 Vrijednosti karata</SectionTitle>
        <ul className="space-y-1 list-disc list-inside">
          <li><strong>A</strong> = 1</li>
          <li><strong>2-10</strong> = nominalna vrijednost</li>
          <li><strong>Q i K</strong> kupe samo isti rang</li>
          <li><strong>J</strong> je žandar — kupi sve karte sa stola</li>
        </ul>
      </section>

      <section>
        <SectionTitle>✋ Kako se kupi</SectionTitle>
        <ul className="space-y-1 list-disc list-inside">
          <li><strong>Isti rang:</strong> 7 kupi 7</li>
          <li><strong>Zbir:</strong> 10 kupi 7+3 ili 6+4</li>
          <li><strong>Žandar:</strong> J kupi sve sa stola</li>
        </ul>
      </section>

      <section>
        <SectionTitle>⚠️ Bitna pravila</SectionTitle>
        <ul className="space-y-1 list-disc list-inside">
          <li>Ako možeš kupiti, <strong>MORAŠ kupiti</strong></li>
          <li>Samo <strong>jedna kombinacija</strong> po potezu</li>
          <li>Ako imaš više opcija, biraš jednu</li>
          <li>Ako ne možeš kupiti, karta ostaje na stolu</li>
          <li>
            Ako žandar izađe među prve četiri karte na stolu, ide na dno
            špila i dobija ga onaj ko dijeli, u zadnjem dijeljenju
          </li>
        </ul>
      </section>

      <section>
        <SectionTitle>🏆 Bodovi (ukupno 5 po ruci)</SectionTitle>
        <ul className="space-y-1 list-disc list-inside">
          <li><strong>Najviše karata:</strong> 2 poena</li>
          <li><strong>Mak</strong> (najviše trefova)<strong>:</strong> 1 poen</li>
          <li><strong>Velika</strong> (10 karo)<strong>:</strong> 1 poen</li>
          <li><strong>Mala</strong> (2 tref)<strong>:</strong> 1 poen</li>
        </ul>
        <p className="text-muted italic mt-2">
          Neriješeno = niko ne dobija taj bod
        </p>
        <p className="text-muted mt-2">
          <strong>Mak</strong>, <strong>velika</strong> i <strong>mala</strong> su
          narodski izrazi: mak je tref, velika je 10 karo, a mala je 2 tref.
          Tako pišu i u rezultatu na kraju ruke.
        </p>
      </section>

      <section>
        <SectionTitle>🏁 Kraj ruke</SectionTitle>
        <p>
          Kad se isprazne ruke i špil, posljednji igrač koji je kupio
          dobija preostale karte sa stola. Računaju se bodovi i dijeli se
          nova ruka.
        </p>
      </section>
    </div>
  );
}

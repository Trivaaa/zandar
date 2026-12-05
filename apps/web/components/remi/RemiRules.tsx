import type { ReactNode } from "react";
import { DEFAULT_REMI_RULES } from "@zandar/game-core";
import type { RemiRules } from "@zandar/shared-types";

type Rules = Omit<RemiRules, "playerCount">;

/**
 * Pravila Remija — tekst se slaže iz PRAVIH pravila stola (`rules`), da kućna
 * pravila i kasnije izmjene nikad ne slažu igrača. Bez stola: podrazumijevana.
 */
export function RemiRulesBody({
  SectionTitle,
  rules: r = DEFAULT_REMI_RULES,
}: {
  SectionTitle: (p: { children: ReactNode }) => ReactNode;
  rules?: Rules | undefined;
}) {
  const end = r.matchEnd;
  return (
    <div className="space-y-5 font-sans text-base">
      <section>
        <SectionTitle>🎯 Cilj igre</SectionTitle>
        <p>
          Igra se u dvoje, troje ili četvoro, svako za sebe. Ostani bez karata prije drugih: ko ima najmanje kaznenih bodova
          na kraju, pobjeđuje.{" "}
          {end.kind === "hands"
            ? `Partija traje ${end.hands} ${end.hands === 3 ? "ruke" : "ruku"}.`
            : end.kind === "eliminate"
              ? `Ko pređe ${end.over}, ispada.`
              : `Partija se završava kad neko pređe ${end.over}.`}
        </p>
      </section>
      <section>
        <SectionTitle>🃏 Karte i potez</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            Dva špila i {r.jokers} džokera. Svako dobija {r.handSize} karata, a prvi igrač jednu više i u prvom potezu ne vuče.
          </li>
          <li>Na potezu: vuci (špil ili gornja karta sa gomile), spusti šta možeš, pa baci jednu kartu.</li>
          <li>Karte slažeš u traku iznad ruke. Dok ne baciš, sve možeš vratiti.</li>
        </ul>
      </section>
      <section>
        <SectionTitle>🧩 Kombinacije</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <b>Kenta:</b> tri ili više karata iste boje u nizu. As ide u A-2-3{r.aceHigh ? " ili Q-K-A" : ""}, nikad preko
            kralja.
          </li>
          <li>
            <b>Grupa:</b> tri ili četiri karte iste vrijednosti, svaka druge boje.
          </li>
          <li>
            <b>Džoker</b> mijenja bilo koju kartu, najviše {r.maxJokersPerMeld} po kombinaciji. Popuni rupu, a ako je nema ide na{" "}
            {r.jokerEnd === "low" ? "donji" : "gornji"} kraj: 7 8 Dž = {r.jokerEnd === "low" ? "6 7 8" : "7 8 9"}.
          </li>
        </ul>
      </section>
      <section>
        <SectionTitle>🔓 Otvaranje</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Prvo spuštanje u ruci mora vrijediti bar {r.openingMin}. Džoker vrijedi kao karta koju mijenja.</li>
          <li>Slike i as vrijede 10, as u A-2-3 vrijedi 1, ostale po broju.</li>
          <li>
            Poslije otvaranja{r.layoffInOpeningTurn ? " (i u istom potezu)" : ""} možeš doložiti na sve kombinacije na stolu i
            zamijeniti džokera pravom kartom{r.swappedJokerMustUse ? "; uzet džoker mora odmah na sto" : "; džoker ide u tvoju ruku"}.
          </li>
          <li>U grupi istih vrijednosti džokera uzimaš tek četvrtom pravom kartom. U nizu ga mijenja tačna karta na njegovom mjestu.</li>
        </ul>
      </section>
      <section>
        <SectionTitle>🗂 Gomila</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Dok nisi otvorio, kartu sa gomile smiješ uzeti samo ako njome u istom potezu otvoriš.</li>
          <li>
            {r.pileTakeMustUse === "always"
              ? "I poslije otvaranja mora odmah na sto."
              : "Kad otvoriš, smiješ je uzeti i zadržati u ruci, ali je ne smiješ baciti u istom potezu."}
          </li>
          <li>
            {r.jokerDiscard === "with_card"
              ? "Džoker se baca samo zajedno sa još jednom kartom i ide ispod nje."
              : r.jokerDiscard === "never"
                ? "Džoker se ne baca."
                : "Džoker se smije baciti."}{" "}
            Izuzetak: kad u ruci nema nijedne druge karte.
          </li>
        </ul>
      </section>
      <section>
        <SectionTitle>🧮 Kraj ruke i bodovi</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Ruku zatvara ko baci zadnju kartu: {r.closeBonus}. Zato uvijek mora ostati karta za bacanje.</li>
          <li>
            <b>Iz ruke</b> (otvoriš i zatvoriš u istom potezu): {r.handCloseBonus}, a ostalima bodovi × {r.handCloseMultiplier}.
          </li>
          <li>
            Ostali pišu karte iz ruke (džoker {r.jokerPenalty}, as {r.acePenalty}, slike 10).
            {r.notOpenedPenalty !== null ? ` Ko nije otvorio piše ${r.notOpenedPenalty}.` : ""}
          </li>
          <li>Kad se špil potroši, gomila se promiješa. Ako se potroši i taj, ruka se završava i svi pišu svoje karte.</li>
        </ul>
      </section>
    </div>
  );
}

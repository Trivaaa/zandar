import { GAMES, type GameSlug } from "@/lib/games";

/**
 * Javne stranice pravila (`/pravila/<slug>`), samo web. Uvod i pitanja su ovdje,
 * a sama pravila su ISTI tekst kao u igri, pa se ne mogu razići.
 * Nova igra: blok ovdje + grana u `components/RulesPage.tsx` + red u sitemap.xml.
 */
export type RulesSlug = "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";

export type RulesCopy = {
  description: string;
  intro: readonly string[];
  faq: ReadonlyArray<{ q: string; a: string }>;
};

export const RULES_COPY: Record<RulesSlug, RulesCopy> = {
  tablic: {
    description: "Pravila Tablića: vrijednosti karata, as 1 ili 11, nošenje zbirom i više grupa, tabla i bodovanje. Igraj Tablić online, besplatno.",
    intro: [
      "Tablić je igra sa 52 karte za dvoje ili četvoro igrača, dvoje na dvoje. Kartom iz ruke nosiš karte sa stola iste vrijednosti ili istog zbira i skupljaš bodove.",
      "Ispod su pravila po kojima se Tablić igra na Kartaonici. Po kućama se neka pravila razlikuju, pa pogledaj posebno dijelove o tabli i ostatku stola.",
    ],
    faq: [
      { q: "Koliko igrača može igrati Tablić?", a: "Dvoje, jedan na jedan, ili četvoro u parovima. Partner sjedi preko puta." },
      { q: "Moram li nositi kad mogu?", a: "Ne. Nošenje nije obavezno: kartu smiješ samo spustiti na sto i kad bi mogla nositi." },
      { q: "Kad se tabla ne broji?", a: "Kad sto očisti zadnja karta ruke. Karte nosiš, ali bez dodatnog boda." },
      { q: "Ko dobija karte koje ostanu na stolu?", a: "Zadnji igrač ili par koji je nosio. Ako u cijeloj ruci niko nije nosio, dobija ih djelilac." },
      { q: "Do koliko se igra?", a: "Brza igra do 51. Za stolom s prijateljima biraš 101 ili 51. Ako su na kraju ruke obje strane preko cilja, pobjeđuje veći zbir." },
    ],
  },
  raub: {
    description: "Pravila Rauba: adut, Štih, Raub i Moja, zamjena karata, refa i bodovanje. Igraj Raub online, besplatno.",
    intro: [
      "Raub je igra sa mađaricama za dvoje do četvoro igrača. Svako igra za sebe, sa samo četiri karte u ruci, i pokušava prvi da odbroji bodove do nule.",
      "Ispod su pravila po kojima se Raub igra na Kartaonici. U raznim krajevima se neka pravila razlikuju, pa pogledaj posebno dijelove o adutu i refi.",
    ],
    faq: [
      { q: "Koliko igrača može igrati Raub?", a: "Dvoje, troje ili četvoro. Svako igra za sebe. U brzoj igri za stolom su četiri mjesta." },
      { q: "Moram li igrati svaku ruku?", a: "Ne. Kad je adut poznat, možeš reći „Ne idem” i ta ruka ti ne nosi ni bodove ni kaznu. Izuzetak je kad su svi prije tebe odustali: tada moraš ići." },
      { q: "Šta je refa?", a: "Ruka u kojoj niko nije uzeo adut. Poništava se, a sljedeća odigrana ruka se boduje duplo (Štih se ne duplira)." },
      { q: "Kolika je kazna ako nosilac ne uspije?", a: "Ako mora dva štiha: sa jednim štihom dobija +3, a bez ijednog +4. Kod Štiha, gdje mora jedan, neuspjeh je +2." },
    ],
  },
  remi: {
    description: "Pravila Remija: nizovi i grupe, otvaranje 51, džokeri, doložavanje i bodovanje. Igraj Remi online, besplatno.",
    intro: [
      "Remi je igra slaganja karata za dvoje do četvoro igrača, sa dva špila i četiri džokera. Svako igra za sebe i pokušava prvi da ostane bez karata.",
      "Ispod su pravila po kojima se Remi igra na Kartaonici. Na privatnom stolu neka od njih možeš promijeniti: broj ruku, otvaranje i pravila za džokera.",
    ],
    faq: [
      { q: "Koliko treba za otvaranje?", a: "Kombinacije koje spustiš u potezu otvaranja moraju zajedno vrijediti bar 51 bod. Na privatnom stolu može se igrati i sa 41." },
      { q: "Koliko džokera smije biti u kombinaciji?", a: "Najviše jedan, i uz njega bar dvije prave karte." },
      { q: "Koliko se piše za zatvaranje?", a: "Ko zatvori dobija −40, a ko zatvori iz ruke −100, uz duple bodove za ostale. Neotvoren igrač piše 100." },
      { q: "Ko pobjeđuje?", a: "Partija ima pet ruku, a pobjeđuje igrač sa najmanje bodova." },
    ],
  },
  bela: {
    description: "Pravila Bele (belota): vrijednost karata, zvanja, adut, pad i štiglja. Igraj Belu online u četvero, besplatno.",
    intro: [
      "Bela je timska igra za četvoro: dvoje na dvoje, sa 32 mađarske karte. Igra se u štihovima, a bodove donose i karte i zvanja.",
      "Ispod su pravila po kojima se Bela igra na Kartaonici, sa vrijednostima karata u adutu i van njega.",
    ],
    faq: [
      { q: "Do koliko se igra?", a: "Brza igra traje do 501 ili 1001, a sto sa prijateljima do 501, 701 ili 1001." },
      { q: "Koja je najjača karta u Beli?", a: "U boji aduta najjači je dečko (U), koji vrijedi 20, pa devetka (IX), koja vrijedi 14. U ostalim bojama najjači je as." },
      { q: "Moram li prijaviti zvanja?", a: "Ne moraš ništa raditi. Zvanja se prijavljuju sama čim je adut zvan, a belu javlja igra kad baciš drugu od te dvije karte." },
      { q: "Šta znači pad?", a: "Tim koji je zvao adut mora imati više od pola bodova ruke. Ako ih ima manje, sve bodove ruke dobija protivnik. Kad je tačno pola, bodovi vise i idu pobjedniku sljedeće ruke." },
    ],
  },
  zandar: {
    description: "Pravila Žandara: kako se kupe karte, šta radi žandar, mak, velika i mala. Igraj Žandar online, besplatno.",
    intro: [
      "Žandar je igra u kojoj kartom iz ruke kupiš karte sa stola. Ime je dobila po žandaru (J), koji kupi sve odjednom.",
      "Ispod su pravila po kojima se Žandar igra na Kartaonici, uz bodovanje i narodska imena karata.",
    ],
    faq: [
      { q: "Moram li kupiti ako mogu?", a: "Da. Ako karta koju igraš može nešto da kupi, mora da kupi. Ako ima više mogućnosti, biraš jednu." },
      { q: "Šta su mak, velika i mala?", a: "Mak je najviše trefova, velika je desetka karo, a mala je dvojka tref. Svako nosi po jedan bod." },
      { q: "Koliko bodova ima jedna ruka?", a: "Najviše pet: dva za najviše karata i po jedan za mak, veliku i malu. Kad je neriješeno, taj bod ne dobija niko." },
      { q: "Igra li se Žandar u paru?", a: "Da, kad su za stolom četvorica, igra se dvojica na dvojicu. Partija traje do 11 ili 21 poen." },
    ],
  },
  poker: {
    description: "Pravila Texas Hold'em pokera na našem jeziku: tok ruke, akcije, blindovi i kombinacije. Besplatno, bez pravog novca.",
    intro: [
      "Na Kartaonici se igra Texas Hold'em sa dvoje do četvoro igrača. Žetoni su samo za igru: ne kupuju se i ne mogu se zamijeniti za novac.",
      "Ispod su pravila i sve kombinacije od najjače do najslabije, na našem jeziku.",
    ],
    faq: [
      { q: "Igra li se za pravi novac?", a: "Ne. Svi počinju sa istim brojem žetona, koji nemaju novčanu vrijednost i važe samo za tu partiju." },
      { q: "Koja je najjača kombinacija?", a: "Rojal fleš: A, K, Q, J i 10 iste boje." },
      { q: "Koliko imam vremena za potez?", a: "Dvadeset sekundi. Kad vrijeme istekne, igra se „Dalje”, a ako ima uloga „Odustani”." },
      { q: "Šta znači sporedni pot?", a: "Kad neko uloži sve a ima manje žetona od ostalih, može dobiti samo onoliko koliko je uložio od svakog. Ostatak je poseban pot za ostale igrače." },
    ],
  },
};

const hasCopy = (slug: GameSlug): slug is RulesSlug => slug in RULES_COPY;

/** Igre sa javnom stranicom: žive i sa tekstom, redom kao u konfiguraciji. */
export function rulesPageSlugs(): RulesSlug[] {
  return GAMES.filter((g) => g.status === "live" && g.hasRules)
    .map((g) => g.slug)
    .filter(hasCopy);
}

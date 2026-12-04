import type { Card, GameId, Rank, Suit } from "@zandar/shared-types";

export type TutorialChoice = { id: string; label: string; cards?: Card[]; feedback: string };
export type TutorialStep = {
  id: string;
  title: string;
  instruction: string;
  context: string;
  table: Card[];
  tableNote?: string;
  illustration?: "raub-join";
  choices: TutorialChoice[];
  answer: string;
  success: string;
};
export type Tutorial = {
  game: GameId;
  name: string;
  goal: string;
  basics: string[];
  recap: string;
  beforePlay?: { title: string; text: string }[];
  steps: TutorialStep[];
};

export const tutorialCard = (rank: Rank, suit: Suit): Card => ({ id: `learn-${rank}-${suit}`, rank, suit });
const c = tutorialCard;
const cardChoice = (rank: Rank, suit: Suit, feedback: string): TutorialChoice => ({
  id: `${rank}-${suit}`, label: "", cards: [c(rank, suit)], feedback,
});

/** Short, independent practice situations. No rooms, timers or match statistics. */
export const TUTORIALS: Record<GameId, Tutorial> = {
  zandar: {
    game: "zandar", name: "Žandar", goal: "Skupljaj karte i osvajaj bodove. Prvi do cilja pobjeđuje; u četvoro igraš s partnerom.",
    basics: ["Istom vrijednošću ili zbirom uzimaš karte sa stola.", "Žandar uzima sve. Kad odigrana karta može kupiti, kupovina je obavezna.", "Najviše karata, trefovi, 10 karo i 2 tref donose bodove."],
    recap: "Probao si istu vrijednost, zbir, žandara i ostavljanje karte na stolu.",
    steps: [
      { id: "same", title: "Uzmi sedmicu", instruction: "Dodirni kartu iz ruke kojom možeš uzeti sedmicu sa stola.", context: "Na stolu", table: [c("7", "diamonds")],
        choices: [cardChoice("4", "clubs", "Četvorka ne uzima sedmicu. Potraži istu vrijednost."), cardChoice("7", "spades", ""), cardChoice("Q", "hearts", "Dama uzima samo damu. Boja nije važna za kupovinu.")], answer: "7-spades", success: "Sedmica uzima sedmicu. Boja karte nije važna." },
      { id: "sum", title: "Uzmi dvije karte zbirom", instruction: "Koju kartu odigraš da uzmeš i trojku i četvorku?", context: "Na stolu · 3 + 4", table: [c("3", "hearts"), c("4", "clubs")],
        choices: [cardChoice("4", "diamonds", "Četvorka bi uzela samo četvorku. Za obje karte treba njihov zbir."), cardChoice("8", "clubs", "Tri i četiri daju sedam, ne osam."), cardChoice("7", "spades", "")], answer: "7-spades", success: "3 + 4 = 7. Sedmicom uzimaš tu kombinaciju. Kad postoji više mogućnosti, biraš jednu kombinaciju." },
      { id: "jack", title: "Očisti sto žandarom", instruction: "Odaberi kartu koja uzima sve karte sa stola.", context: "Na stolu", table: [c("2", "clubs"), c("K", "hearts"), c("9", "diamonds")],
        choices: [cardChoice("K", "spades", "Kralj bi uzeo samo kralja."), cardChoice("J", "spades", ""), cardChoice("9", "clubs", "Devetka bi uzela samo devetku.")], answer: "J-spades", success: "Žandar uzima sve karte sa stola, uključujući slike. To samo po sebi ne donosi poseban bonus." },
      { id: "leave", title: "Kad ne možeš kupiti", instruction: "U ruci ti je ostala samo četvorka. Odigraj je.", context: "Na stolu", table: [c("8", "hearts")], choices: [cardChoice("4", "clubs", "")], answer: "4-clubs", success: "Četvorka ne može uzeti osmicu, pa ostaje na stolu. Na kraju ruke boduju se osvojene karte." },
    ],
  },
  raub: {
    game: "raub", name: "Raub", goal: "Spuštaj svoj rezultat od 11 ili 21 do nule. Svako igra za sebe.",
    basics: ["Štih je krug u kojem svaki učesnik odigra jednu kartu; najjača ga uzima.", "Nosilac određuje adut i preuzima obavezu. Ostali biraju Idem ili Ne idem kada imaju izbor.", "Odgovori na boju i idi jače ako možeš. Bez boje moraš adutom, ako ga imaš."],
    recap: "Probao si obavezu nosioca, ulazak u ruku, nadjačavanje i bodovanje. Zamjenu, Štih i refu možeš detaljnije pogledati u pravilima.",
    beforePlay: [
      { title: "Pazi na vrijeme", text: "U pravoj partiji vrijeme za odluku je ograničeno. Prati odbrojavanje i odigraj prije isteka. Ovdje u probi nema žurbe." },
      { title: "Podesi partiju po svom", text: "U Profilu odaberi Raub: podesi broj igrača i početni rezultat — 11 za kraću ili 21 za dužu partiju. Postavke se koriste za sljedeći ulazak preko dugmeta Igraj." },
    ],
    steps: [
      { id: "call", title: "Šta obećavaš sa „Moja“", instruction: "Nisi djelilac. Želiš preuzeti adut i obavezu da uzmeš najmanje dva štiha. Izaberi akciju.", context: "Talon · adut će biti srce", table: [c("K", "hearts")], tableNote: "Kralj je druga najjača karta iste boje — samo je as jači. To važi i za adut i za ostale boje.", choices: [
        { id: "pass", label: "Dalje", feedback: "Dalje propušta ovu ponudu. U ovoj vježbi želiš preuzeti obavezu." },
        { id: "moja", label: "Moja", feedback: "" },
      ], answer: "moja", success: "Moja znači: srce je adut, a ti moraš uzeti najmanje dva štiha. Raub je posebna ponuda dostupna samo djeliocu u određenoj situaciji." },
      { id: "join", title: "Možeš preskočiti ruku", instruction: "Drugi igrač je nosilac, još jedan je već rekao Idem. Ti ne želiš igrati ovu ruku. Šta biraš?", context: "Nisi nosilac · imaš izbor", table: [], illustration: "raub-join", choices: [
        { id: "go", label: "Idem", feedback: "Idem te uključuje u ruku. Ako ne uzmeš nijedan štih, slijedi kazna." },
        { id: "skip", label: "Ne idem", feedback: "" },
      ], answer: "skip", success: "Ne idem: ne igraš ovu ruku i rezultat se ne mijenja. Ako bi nosilac ostao sam, posljednji igrač mora ići." },
      { id: "higher", title: "Odgovori i idi jače", instruction: "Odigrana je desetka srca. Imaš srce i možeš je nadjačati. Odaberi dozvoljenu kartu.", context: "Adut: list · traži se srce", table: [c("10", "hearts")], choices: [
        cardChoice("7", "hearts", "Imaš jače srce, pa moraš nadjačati desetku."), cardChoice("A", "hearts", ""), cardChoice("K", "spades", "Dok imaš traženu boju, moraš odgovoriti njom."),
      ], answer: "A-hearts", success: "As srca nadjačava desetku. U Raubu redoslijed je A, K, O, U, 10, 9, 8, 7, i za adut i za druge boje." },
      { id: "score", title: "Štihovi spuštaju rezultat", instruction: "Imaš 11 bodova i uzeo si dva štiha. Nema refe. Izaberi svoj novi rezultat.", context: "11 bodova − 2 osvojena štiha", table: [], choices: [
        { id: "13", label: "13", feedback: "Uspješni štihovi smanjuju rezultat, ne povećavaju ga." }, { id: "9", label: "9", feedback: "" }, { id: "0", label: "0", feedback: "Svaki štih skida po jedan bod. Dva štiha skidaju dva." },
      ], answer: "9", success: "11 − 2 = 9. Cilj je nula ili manje. Učesnik bez štiha dobija +2; nosilac koji mora dva dobija +3 za jedan ili +4 za nijedan." },
    ],
  },
  bela: {
    game: "bela", name: "Bela", goal: "Igraš s partnerom preko puta protiv drugog para. Vaš tim skuplja bodove do cilja partije.",
    basics: ["Adut je jači od ostalih boja. U adutu su U i devetka najjači.", "Moraš odgovoriti na boju i nadjačati ako možeš, čak i kad partner nosi štih.", "Tim koji je zvao adut mora osvojiti više od pola bodova ruke. Aplikacija prepoznaje zvanja."],
    recap: "Probao si adut, praćenje boje, rezanje adutom i obavezu tima koji zove.",
    steps: [
      { id: "trump", title: "Upoznaj najjači adut", instruction: "Srce je adut. Odaberi najjaču od ove tri karte.", context: "Adut: srce", table: [], choices: [cardChoice("A", "hearts", "As nije najjači adut. I U i devetka aduta su jači."), cardChoice("9", "hearts", "Devetka je drugi najjači adut. U je jači."), cardChoice("J", "hearts", "")], answer: "J-hearts", success: "U (dečko) je najjači adut i vrijedi 20 bodova. Devetka je sljedeća, sa 14 bodova." },
      { id: "follow", title: "Prati boju i nadjačaj", instruction: "Na stolu je kralj srca. Imaš jače srce. Koju kartu moraš odigrati?", context: "Adut: list · traži se srce", table: [c("K", "hearts")], choices: [cardChoice("7", "hearts", "Moraš ići jače kad možeš, i ako je kralja odigrao partner."), cardChoice("10", "hearts", ""), cardChoice("J", "spades", "Imaš srce, pa ne smiješ umjesto njega baciti adut.")], answer: "10-hearts", success: "Desetka srca je jača od kralja. Van aduta redoslijed je A, 10, K, O, U, 9, 8, 7." },
      { id: "cut", title: "Nemaš boju — igraj adut", instruction: "Traži se srce, ali nemaš srce. List je adut. Odaberi dozvoljenu kartu.", context: "Adut: list · traži se srce", table: [c("A", "hearts")], choices: [cardChoice("A", "clubs", "Nemaš srce, ali imaš adut. Moraš odigrati adut."), cardChoice("7", "spades", ""), cardChoice("K", "diamonds", "Drugu boju smiješ baciti tek kad nemaš ni traženu boju ni adut.")], answer: "7-spades", success: "Čak i sedmica aduta pobjeđuje asa druge boje. Ako na stolu već ima aduta, moraš ga nadjačati kad možeš." },
      { id: "contract", title: "Zvanje aduta je obaveza", instruction: "Vaš tim je zvao adut. Nema zvanja: ukupno je 162 boda. Koji rezultat je dovoljan da prođete?", context: "Treba više od pola bodova", table: [], choices: [{ id: "80", label: "80 bodova", feedback: "80 je manje od pola. To je pad." }, { id: "81", label: "81 bod", feedback: "81 : 81 je izjednačeno — visi. Treba više od pola." }, { id: "82", label: "82 boda", feedback: "" }], answer: "82", success: "82 je više od pola od 162. Kad postoje zvanja, i njihovi bodovi ulaze u računicu." },
    ],
  },
  poker: {
    game: "poker", name: "Poker", goal: "Texas Hold’em: osvajaj potove i ostani posljednji sa žetonima. Žetoni služe samo za igru, bez novčane vrijednosti.",
    basics: ["Dobijaš dvije svoje karte, a na sto dolazi pet zajedničkih.", "Najboljih pet od tih sedam karata čini tvoju kombinaciju.", "Možeš odustati, pratiti ili povećati ulog. Kad nema uloga za praćenje, možeš Dalje."],
    recap: "Probao si zajedničke karte, Dalje, Prati i odustajanje. Jačine kombinacija su u pravilima.",
    steps: [
      { id: "pair", title: "Spoji svoju kartu sa stolom", instruction: "Na stolu je as. Koja od ove dvije ruke s njim pravi par asova?", context: "Zajedničke karte", table: [c("A", "hearts"), c("7", "clubs"), c("2", "diamonds")], choices: [
        { id: "aces", label: "Ova ruka", cards: [c("A", "spades"), c("K", "hearts")], feedback: "" },
        { id: "kings", label: "Ova ruka", cards: [c("K", "clubs"), c("Q", "diamonds")], feedback: "Ovdje nema drugog asa. Potraži asa među svojim kartama." },
      ], answer: "aces", success: "Tvoj as i zajednički as čine par. Na kraju se poredi najbolja kombinacija od pet karata; par ne garantuje pobjedu." },
      { id: "check", title: "Nastavi bez dodatnog uloga", instruction: "Na potezu si i nema uloga koji trebaš pratiti. Želiš ostati u ruci bez ulaganja. Izaberi akciju.", context: "Za praćenje: 0 žetona", table: [], choices: [
        { id: "fold", label: "Odustani", feedback: "Odustajanjem napuštaš ovu ruku. Ovdje možeš ostati bez dodatnog uloga." }, { id: "check", label: "Dalje", feedback: "" }, { id: "bet", label: "Uloži 10", feedback: "Ovo dodaje ulog. U vježbi želiš nastaviti bez ulaganja." },
      ], answer: "check", success: "Dalje (check) prepušta potez sljedećem igraču bez dodatnog uloga. Dostupno je samo kad nema razlike koju treba pratiti." },
      { id: "call", title: "Izjednači ulog", instruction: "Protivnik je uložio 10, ti u ovom krugu još ništa. Želiš pratiti tačno taj ulog. Izaberi akciju.", context: "Imaš 100 · za praćenje 10", table: [], choices: [
        { id: "raise", label: "Podigni na 20", feedback: "Podizanjem povećavaš ulog. Za izjednačavanje izaberi Prati." }, { id: "call", label: "Prati 10", feedback: "" }, { id: "fold", label: "Odustani", feedback: "Odustajanjem izlaziš iz ruke, umjesto da izjednačiš ulog." },
      ], answer: "call", success: "Prati dodaje razliku do trenutnog uloga. Ovdje ulažeš 10, pa ti ostaje 90 žetona." },
      { id: "fold", title: "Ne moraš pratiti svaki ulog", instruction: "Za nastavak trebaš pratiti 20. Odlučio si da ne želiš ulagati više u ovu ruku. Izaberi akciju.", context: "Za praćenje: 20 žetona", table: [], choices: [
        { id: "call", label: "Prati 20", feedback: "Prati ulaže još 20. Ako ne želiš nastaviti, možeš odustati." }, { id: "fold", label: "Odustani", feedback: "" },
      ], answer: "fold", success: "Odustaješ samo od ove ruke. Ranije uloženi žetoni ostaju u potu; preostale čuvaš za sljedeću ruku." },
    ],
  },
  remi: {
    game: "remi", name: "Remi", goal: "Slaži nizove i grupe, ostani bez karata i skupi što manje kaznenih bodova kroz partiju.",
    basics: ["Vuci kartu, složi kombinacije, pa baci jednu. Prvi igrač u prvom potezu ne vuče jer ima kartu više.", "Niz ima najmanje tri karte iste boje zaredom; grupa najmanje tri iste vrijednosti različitih boja.", "U standardnoj partiji otvaraš s najmanje 51. Privatni sto može imati drugačije postavke."],
    recap: "Probao si niz, grupu, otvaranje na 51 i završavanje poteza. Džoker i uzimanje s gomile imaju dodatna pravila.",
    steps: [
      { id: "run", title: "Dovrši niz", instruction: "Već imaš 7 i 8 tref. Dodirni kartu koja s njima pravi niz.", context: "Tvoja kombinacija u pripremi", table: [c("7", "clubs"), c("8", "clubs")], choices: [cardChoice("9", "hearts", "Broj odgovara, ali niz mora biti iste boje."), cardChoice("9", "clubs", ""), cardChoice("K", "clubs", "Boja odgovara, ali vrijednosti moraju ići zaredom.")], answer: "9-clubs", success: "7, 8 i 9 tref čine niz. To je 24 boda; samo taj niz još nije dovoljan za otvaranje na 51." },
      { id: "set", title: "Dovrši grupu", instruction: "Imaš kralja srca i kralja tref. Dodaj trećeg kralja druge boje.", context: "Tvoja kombinacija u pripremi", table: [c("K", "hearts"), c("K", "clubs")], choices: [cardChoice("Q", "diamonds", "Za grupu treba ista vrijednost, ovdje kralj."), cardChoice("K", "hearts", "Drugi kralj srca nije dozvoljen u istoj grupi. Svaka karta mora biti druge boje."), cardChoice("K", "spades", "")], answer: "K-spades", success: "Tri kralja različitih boja čine grupu od 30 bodova. Grupa može imati najviše četiri karte." },
      { id: "opening", title: "Otvori sa najmanje 51", instruction: "Pripremio si niz 7–8–9 tref (24) i tri kralja (30). Izaberi šta ćeš spustiti za prvo otvaranje.", context: "Standardni cilj otvaranja: 51", table: [c("7", "clubs"), c("8", "clubs"), c("9", "clubs")], choices: [
        { id: "run", label: "Samo niz · 24", feedback: "24 nije dovoljno za otvaranje na 51." }, { id: "both", label: "Niz i grupa · 54", feedback: "" }, { id: "set", label: "Samo kraljevi · 30", feedback: "30 nije dovoljno za otvaranje na 51." },
      ], answer: "both", success: "24 + 30 = 54: otvaranje je dozvoljeno. Nakon otvaranja možeš dodavati karte i na kombinacije drugih igrača." },
      { id: "discard", title: "Završi potez bacanjem", instruction: "Već si vukao i pripremio spuštanje. Ostale su ti ove dvije karte; želiš baciti kraljicu. Dodirni je.", context: "Spuštanje se potvrđuje kada baciš kartu", table: [], choices: [cardChoice("2", "clubs", "U ovoj vježbi želiš zadržati dvojku i baciti kraljicu."), cardChoice("Q", "hearts", "")], answer: "Q-hearts", success: "Bacanje završava potez i potvrđuje pripremljene izmjene. Prije bacanja možeš ih vratiti. Za zatvaranje ruke mora ostati posljednja karta za bacanje." },
    ],
  },
};

export function findTutorial(slug: string): Tutorial | null {
  return Object.prototype.hasOwnProperty.call(TUTORIALS, slug) ? TUTORIALS[slug as GameId] : null;
}

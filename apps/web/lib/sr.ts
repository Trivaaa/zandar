// Serbo-Croatian (ijekavica), sentence case, plain verbs.
// Single source for every visible string. No component hardcodes copy.

import {
  CONSENT_TEXTS,
  CURRENT_CONSENT_TEXT_ID,
  inviteSummary,
  type GameId,
  type ProfileAvatar,
  type TableTheme,
} from "@zandar/shared-types";

import { pluralForm } from "./plural";

/** Broj mjesta koja fale, riječima — poruka se čita kao rečenica, ne kao brojač. */
const MISSING_WORDS = ["", "jedan", "dva", "tri"] as const;

/** Ime igre u genitivu — „partija Žandara / Pokera / Rauba". */
const GAME_GENITIVE: Record<GameId, string> = { zandar: "Žandara", poker: "Pokera", raub: "Rauba", bela: "Bele", remi: "Remija", tablic: "Tablića" };
const GAME_NAME: Record<GameId, string> = { zandar: "Žandar", poker: "Poker", raub: "Raub", bela: "Bela", remi: "Remi", tablic: "Tablić" };
/** „u Raubu" — niz pobjeda (SPEC_NIZ_POBJEDA). */
const GAME_LOCATIVE: Record<GameId, string> = { zandar: "Žandaru", poker: "Pokeru", raub: "Raubu", bela: "Beli", remi: "Remiju", tablic: "Tabliću" };

/** R14: „danas", „juče", „prije N dana" — po kalendarskom danu, ne po 24 h. */
export function daysAgo(at: number, now: number = Date.now()): string {
  const day = (ms: number) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const n = Math.max(0, Math.round(day(now) - day(at)));
  if (n === 0) return "danas";
  if (n === 1) return "juče";
  return `prije ${n} ${pluralForm(n, "dan", "dana", "dana")}`;
}

/** „jedan na jedan" / „dva na dva" (timovi: Žandar i Tablić) / „u troje" / „u četvoro". */
function lineupPhrase(game: GameId, players: number): string {
  if (players === 2) return "jedan na jedan";
  if ((game === "zandar" || game === "tablic") && players === 4) return "dva na dva";
  return players === 3 ? "u troje" : "u četvoro";
}

/** „fali još jedan" / „fale još dva" / „fale još tri". */
function missingPhrase(n: number): string {
  const word = MISSING_WORDS[n] ?? String(n);
  return n === 1 ? `fali još ${word}` : `fale još ${word}`;
}

/** „Poker", „Poker i Raub", „Poker, Remi i Raub". */
export function listJoin(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}`;
}

export const sr = {
  header: {
    menu: "Meni",
  },
  menu: {
    title: "Meni",
    rules: "Pravila igre",
    sound: "Zvuk",
    haptics: "Vibracija",
    soundOn: "Uključen",
    soundOff: "Isključen",
    hapticsOn: "Uključena",
    hapticsOff: "Isključena",
    hapticsUnsupported: "Ovaj uređaj ne podržava vibraciju",
    leave: "Napusti partiju",
    close: "Zatvori",
    // Red stanja ispod naslova (lib/tableMenu.ts).
    players: (n: number) => `${n} igrača`,
    playTo: (n: number) => `do ${n}`,
    countDown: (n: number) => `od ${n} do 0`,
    nextBlinds: (sb: number, bb: number, n: number) =>
      n <= 1 ? `sljedeći nivo ${sb}/${bb} od iduće ruke` : `sljedeći nivo ${sb}/${bb} za ${n} ${n < 5 ? "ruke" : "ruku"}`,
    // Raub, izbor karata (M7).
    deck: "Karte",
    deckHungarian: "Mađarice",
    deckFrench: "Klasik",
    deckNote: "Mijenja samo izgled karata, i to samo kod tebe. Pravila i partija ostaju isti.",
  },
  // Zvuk na stolu (M1): okruglo dugme dolje desno.
  tableSound: {
    on: "Isključi zvuk",
    off: "Uključi zvuk",
  },
  // Potvrda izlaska dok partija traje (QA B1/B11).
  leaveTable: {
    title: "Napusti partiju?",
    body: "Ostali za stolom će odmah vidjeti da te nema i mogu prekinuti partiju. Vratiti se možeš preko linka stola.",
    confirm: "Napusti",
    stay: "Ostani",
  },
  turn: {
    you: "Ti si na potezu",
    other: (name: string) => `${name} je na potezu`,
    thinking: "Razmišlja",
    secondsLeft: (n: number) => `${n} s`,
  },
  table: {
    empty: "Sto je prazan",
    handEmpty: "Ruka prazna",
    jackClear: "Žandar — kupi sve",
    rankMatch: "Isti rank",
    sumMatch: "Zbir",
    // Kratko: traka stoji iznad ruke i dijeli taj pojas sa spilom, pa duga
    // recenica pocne da mu se penje preko. Karte koje treba tapnuti ionako
    // svijetle — recenica nosi PRAVILO, glow nosi metu.
    chooseCapture: "Izaberi grupu",
    trailHint: "Tapni sto da spustiš",
    // Uputstvo, ne panel: puno objasnjenje pravila zivi u RulesModal-u. Ranija
    // dva stringa (103 znaka) su stajala U play-zoni i rasla je za ~9 redova.
    mustCapture: "Moraš kupiti označene",
    pot: "Ulog",
  },
  deck: {
    remaining: "Karata u špilu",
  },
  hand: {
    selectHint: "Dodirni kartu da je podigneš",
  },
  seat: {
    score: "Poeni",
    coins: "Žetoni",
    cards: (n: number) => `${n} karata u ruci`,
  },
  connection: {
    /** Naša veza sa stolom je prekinuta (PK-B3). */
    lost: "Veza je prekinuta — vraćamo te…",
    connected: "Na vezi",
    reconnecting: "Ponovno povezivanje",
    left: "Nije za stolom",
    abandoned: "Nije za stolom",
  },
  suits: {
    clubs: "Tref",
    diamonds: "Karo",
    hearts: "Srce",
    spades: "Pik",
  },
  reveal: {
    sweep: "ŽANDAR!",
    /* Natpis uz sjediste NE ponavlja ime: ono stoji u cipu tacno iznad njega.
       Ime je bilo jedino sto je kutiju cinilo sirokom, a izmjereno je da na
       360px tako pokriva karte na stolu — `BataPenzioner kupi` je 126px, a uz
       bocno sjediste ili partnera to je preko pola karte. */
    captures: "kupi",
    trails: "spušta",
    autoPlay: "automatski",
  },
  score: {
    title: "Rezultat",
    target: (n: number) => `do ${n}`,
    /* Traka rezultata na stolu. "Runda" je ono sto igrac broji za stolom; u kodu
       je to `handNumber` (dijeljenje). Ne mijenjati jedno bez drugog. */
    barRound: (n: number) => `Runda ${n}`,
    barTarget: (n: number) => `do ${n}`,
    barNear: (n: number) => `fali ${n}`,
    barAria: (sides: string) => `Rezultat: ${sides}. Dodirni za detalje.`,
    we: "Mi",
    they: "Oni",
    you: "Ti",
    newsOursSmall: "Mala je naša!",
    newsTheirsSmall: "Mala ide njima",
    newsOursBig: "Velika je naša!",
    newsTheirsBig: "Velika ide njima",
    /* 2P/3P: bez roda i bez "naša". */
    newsYoursSmall: "Mala je tvoja!",
    newsYoursBig: "Velika je tvoja!",
    newsOtherSmall: (name: string) => `Mala ide ${name}`,
    newsOtherBig: (name: string) => `Velika ide ${name}`,
    newsSub: (name: string) => `${name} · na kraju dijeljenja`,
    newsHandEnd: "Kraj dijeljenja",
    newsHandEndSub: "karte, trefovi, mala, velika",
    detailsTitle: "Rezultat",
    thisHand: "Ovo dijeljenje",
    playTo: (n: number) => `igra se do ${n}`,
    points: (n: number) => `${n} ${pluralForm(n, "poen", "poena", "poena")}`,
    teamA: "Tim A",
    teamB: "Tim B",
    expand: "Prikaži razradu",
    collapse: "Sakrij razradu",
    hand: (n: number) => `${n}. dijeljenje`,
    noHands: "Nema odigranih dijeljenja",
    /* Narodski izraz vodi, karta je u zagradi: stari igrac vidi svoj termin, a
       novi zna na koju kartu se odnosi. Isti natpisi idu i u razradu na kraju
       ruke i u `ScorePill` — jedan izvor, da dvije povrsine ne tvrde razlicito.
       Objasnjenje termina stoji u `RulesModal`. */
    mostCards: "Najviše karata",
    mostClubs: "Mak — najviše trefova",
    tenOfDiamonds: "Velika (10 karo)",
    twoOfClubs: "Mala (2 tref)",
    /* Nerijeseno: kategorija ne ide nikome. Malo slovo — cita se kao dio reda
       ("Najvise karata … niko"), ne kao ime igraca. */
    nobody: "niko",
  },
  reactions: {
    title: "Reakcije",
    labels: {
      laugh: "Smijeh",
      wow: "Ma nemoj",
      fire: "Vatra",
      clap: "Bravo",
      cry: "Suze",
      angry: "Ljutnja",
      thinking: "Razmišljam",
      respect: "Svaka čast",
    },
  },
  back: "← Nazad",
  /** Isto, bez strelice u tekstu — strelicu crta ikonica sa aria-hidden. */
  backLabel: "Nazad",
  /* Podloga stola — bira se pred igru. `satisfies`: nova podloga u
     `TABLE_THEMES` bez naziva ovdje ne prolazi typecheck. */
  tableTheme: {
    label: "Izgled stola",
    names: { classic: "Klasik", wood: "Drvo", cloth: "Kafana" } satisfies Record<TableTheme, string>,
  },
  /* Igraj sa početne: list sa izborom stola (zadnji izbor označen), pa za
     sto. Isti izbor je i u Profilu → Moje igre; ime se pita samo prvi put. */
  quickSetup: {
    players: "Broj igrača",
    target: "Igra se do",
    settingsTitle: (game: string) => `Brza igra · ${game}`,
    saveAndClose: "Sačuvaj i zatvori",
    cancel: "Odustani",
    nameTitle: "Kako da te zovemo?",
    nameSub: "Pod ovim imenom te vide za stolom. Promijeniti ga možeš na Profilu.",
    nameLabel: "Ime za stolom",
    submit: "Nađi sto",
    submitting: "Tražim sto...",
    error: "Nismo uspjeli naći sto. Pokušaj ponovo.",
  },
  create: {
    title: "Nova soba",
    name: "Ime za stolom",
    namePlaceholder: "Kako da te zovemo?",
    game: "Igra",
    players: "Broj igrača",
    target: "Ciljni broj poena",
    /** Raub odbrojava do nule — red cilja kaže od koliko se kreće (odluka 34). */
    raubStart: "Kreće se od",
    submit: "Napravi sobu",
    submitting: "Kreiranje...",
  },
  lobby: {
    // „Sto", ne „Soba" (tabla Poker NL, odluka 9).
    title: (id: string) => `Sto ${id}`,
    meta: (n: number, of: number, pts: number) => `${n} / ${of} igrača · ${pts} poena`,
    /** Red ispod naslova lobija i pozivnice, po igri (QA 2026-11-09 B1/B2). */
    metaFor: (game: GameId, n: number, of: number, pts: number) =>
      game === "poker"
        ? `${n} / ${of} igrača · Poker · 100 žetona`
        : game === "raub"
          ? `${n} / ${of} igrača · Raub · od ${pts} do 0`
          : game === "bela"
            ? `${n} / ${of} igrača · Bela · do ${pts}`
            : game === "remi"
              ? `${n} / ${of} igrača · Remi · ${pts} ${pts === 3 ? "ruke" : "ruku"}`
            : `${n} / ${of} igrača · ${pts} poena`,
    invite: "Pozovi prijatelje:",
    copy: "Kopiraj",
    copied: "✓ Kopirano",
    share: "Pošalji pozivnicu",
    requests: (n: number) => `Zahtjevi za ulazak (${n})`,
    approve: "Odobri",
    reject: "Odbij",
    players: "Igrači:",
    you: "(ti)",
    seat: (n: number) => `Sjedište ${n}`,
    host: "Host",
    team: (letter: string) => `Tim ${letter}`,
    emptySeat: "Čeka se igrač...",
    fillOn: "Popuni prazna mjesta",
    fillOff: "Ostavi mjesta prazna",
    fillHint: "Prazna mjesta popunjavaju protivnici. Ljudi koji se pridruže zauzimaju njihovo mjesto.",
    /** Poker i Raub: popunjavanje praznih mjesta je start (QA PK-P2). */
    startNow: "Počni odmah",
    startingNow: "Pokrećem…",
    startNowHint: "Prazna mjesta popunjavaju protivnici. Ili sačekaj prijatelje — partija počinje čim se mjesta popune.",
    start: "Pokreni igru",
    starting: "Pokretanje...",
    needMore: (n: number) => `Čeka se još ${n} igrača`,
    waitingHost: "Čeka se da host pokrene igru...",
  },
  join: {
    /* „Hej, {host} te poziva na partiju Žandara" — ime hosta crta ekran između. */
    inviteLead: "Hej,",
    inviteTail: (game: GameId) => `te poziva na partiju ${GAME_GENITIVE[game]}`,
    inviteNoHost: (game: GameId) => `Čeka te partija ${GAME_GENITIVE[game]}`,
    name: "Tvoje ime",
    namePlaceholder: "Marko",
    submit: "Sjedi za sto",
    submitting: "Šaljem zahtjev...",
    sending: "Šaljem zahtjev...",
    pending: "Čeka se odobrenje hosta...",
    pendingLead: "Čeka se da",
    pendingTail: "odobri ulazak...",
    approved: "Odobreno! Ulaziš u sobu...",
    rejected: "Host te je odbio",
    expired: "Zahtjev je istekao",
    expiredBody: "Host nije odgovorio na vrijeme.",
  },
  /** Ekran greške (`app/global-error.tsx`): pad van svakog drugog ekrana. */
  crash: {
    title: "Nešto je puklo",
    body: "Greška je do nas. Ako ti partija traje, učitaj ponovo i vraćaš se za sto.",
    reload: "Učitaj ponovo",
    home: "Na početnu",
  },
  home: {
    brand: "Kartaonica",
    domain: "kartaonica.com",
    /* Ime igre kao rijec; velika slova daje CSS (text-transform), jer citac
       ekrana ume da speluje 'ZANDAR' slovo po slovo. */
    play: "Igraj",
    playSub: "brzo sjedni za sto",
    playLoading: "Tražim sto...",
    friends: "S prijateljima",
    create: "Napravi sto",
    createSub: "pozovi svoje društvo",
    /** „2 ili 4 igrača · ~10 min" */
    meta: (players: string, minutes: number) => `${players} · ~${minutes} min`,
    pinned: "Zakačeno",
    lastPlayed: "Zadnje igrano",
    /** Podnaslov igre na kartici liste (tabla „UI · Početna — opcija 1 Lista"). */
    listSub: {
      zandar: "2 ili 4 igrača · do 11 ili 21",
      poker: "Texas Hold'em · 2–4 igrača",
      remi: "2–4 igrača · slaži nizove",
      bela: "4 igrača · 2 na 2",
      raub: "2–4 igrača · od 11 ili 21 do 0",
      // Jedan red na 360 px — duži tekst se lomi i gura naslov pod oznaku „ZADNJE IGRANO".
      tablic: "1 na 1 ili 2 na 2",
      lora: "4 igrača · sedam igara u jednoj",
    } as Record<string, string>,
    playGame: (name: string) => `Igraj ${name}`,
    createGame: (name: string) => `Napravi sto: ${name}`,
    more: "Još igara",
    isNew: "Novo",
    openGame: (name: string) => `${name} — više o igri`,
    /* Velika slova daje CSS, kao i za ime igre. */
    soonTitle: "Uskoro · dodirni zvono da ti javimo",
    notifyFor: (name: string) => `Javi mi kad stigne ${name}`,
    // List igre (H4)
    rules: "Pravila",
    pin: "Zakači na vrh",
    unpin: "Otkači",
    close: "Zatvori",
    privacy: "Privatnost",
    terms: "Uslovi korišćenja",
    about: "O nama",
  },
  /* Početna za web (tabla „UI · Početna za web — novi igrači"). Aplikacija je ne
     koristi. Podnaslov kaže ono što novi igrač ne zna: može odmah, bez naloga. */
  homeWeb: {
    title: "Izaberi igru i sjedi za sto",
    sub: {
      zandar: "4 igrača · odmah, bez registracije",
      poker: "2–4 igrača · odmah, bez registracije",
      raub: "4 igrača · odmah, bez registracije",
      bela: "2 na 2 · odmah, bez registracije",
      tablic: "2 ili 4 igrača · odmah, bez registracije",
      remi: "2–4 igrača · odmah, bez registracije",
    } as Record<string, string>,
    /** Najavljena igra („door"): bez obećanja da se igra odmah. */
    doorSub: "Uskoro",
    doorPlay: "Javi mi",
    rules: "Pravila igara",
    friends: "Igraj s prijateljima",
    friendsSub: "Napravi sto i pošalji pozivnicu",
    friendsSheetSub: "Izaberi igru. Zatim napraviš sto i pošalješ pozivnicu.",
    /** Broj igrača u listu „Igraj s prijateljima" (W4). */
    friendsPlayers: {
      zandar: "2 ili 4 igrača",
      poker: "2–4 igrača",
      raub: "2–4 igrača",
    } as Record<string, string>,
    friendsGame: (name: string) => `Napravi sto: ${name}`,
    app: "Igraj u aplikaciji",
    appOpen: "Aplikacija je na telefonu",
    appOpenGo: "Otvori",
    /** Alt = tekst na zvaničnoj oznaci (engleska verzija, od vlasnika 15.11.2026). */
    playBadgeAlt: "Get it on Google Play",
    nav: "Glavni meni",
    /** List za ime poslije „Igraj" (tabla „Ime za stolom — web", I1–I5). */
    name: {
      title: "Kako da te zovemo?",
      label: "Ime za stolom",
      placeholder: "Ime ili nadimak",
      help: "Ovo ime vide ostali za stolom. Promijeniti ga možeš na Profilu.",
      empty: "Upiši ime, pa sjedaš za sto.",
      submit: "Sjedi za sto",
      submitting: "Tražim sto…",
      guestPrefix: "Preskoči i igraj kao",
      close: "Zatvori",
      /** Red ispod imena igre: kuda igrač ide (brojevi iz `WEB_ZANDAR_PREFS`). */
      meta: {
        zandar: "4 igrača · igra se do 11",
        poker: "4 igrača · Texas Hold'em",
        raub: "4 igrača",
      } as Record<string, string>,
    },
  },
  /* „Vrati se za sto" na početnoj (tabla „UI · Vrati se za sto", QA 10-24 P2).
     Ista traka za sve igre i za web i aplikaciju; mijenja se samo stanje desno. */
  homeResume: {
    myTurn: "NA POTEZU SI",
    away: "IGRA SE BEZ TEBE",
    /** Lobi, i Žandar u pauzi zbog tvog odsustva — sto stoji i čeka. */
    waiting: "STO TE ČEKA",
    finished: "PARTIJA ZAVRŠENA",
    go: "Vrati se",
    result: "Rezultat",
    dismiss: "Zatvori",
    team: (mine: number, theirs: number) => `Vi ${mine} : ${theirs} Oni`,
    duel: (mine: number, theirs: number, name?: string) => `Ti ${mine} : ${theirs}${name ? ` ${name}` : ""}`,
    chips: (n: number) => `${n} ${pluralForm(n, "žeton", "žetona", "žetona")}`,
    toZero: (n: number) => `do 0 ti fali ${n}`,
    points: (n: number) => `${n} bodova`,
    seats: (taken: number, total: number) => `${taken} od ${total} igrača`,
    won: "Pobjeda",
    lost: "Poraz",
    place: (n: number) => `${n}. mjesto`,
    /** Desktop (V4): naslov ispod trake, da je jasno šta je glavno. */
    orNew: "Ili izaberi novu igru",
    /** Čitač ekrana: cijela traka je jedno dugme. */
    label: (game: string) => `Vrati se za sto: ${game}`,
    sheet: {
      title: (game: string) => `Već igraš ${game}`,
      /** `other` null = „Igraj s prijateljima" (igra još nije izabrana). */
      body: (other: GameId | null) =>
        `Partija je u toku. Ako sjedneš za ${other ? `sto ${GAME_GENITIVE[other]}` : "novi sto"}, napuštaš ovu partiju, a ostali za stolom to vide.`,
      back: "Vrati se za sto",
      leave: (game: string) => `Napusti partiju i igraj ${game}`,
      leaveFriends: "Napusti partiju i napravi sto",
      leaving: "Napuštam partiju…",
      error: "Nije uspjelo. Pokušaj ponovo.",
      close: "Zatvori",
    },
  },
  /** Ekran prije partije — „Miješamo špil" (tabla UI_MijesanjeSpila). */
  shuffle: {
    title: "Miješamo špil",
    ready: "Svi su tu. Počinjemo!",
    waiting: "Čekamo igrače za stolom",
    starting: "Partija počinje",
    you: "Ti",
    free: "slobodno",
  },
  tableLoad: {
    loading: "Učitavanje stola...",
    stuckRetry: "Sto se ne učitava. Pokušaj ponovo ili se vrati na početnu.",
    stuckRefresh: "Za ovaj sto treba novija verzija. Osvježi stranicu.",
    retry: "Pokušaj ponovo",
    refresh: "Osvježi",
    home: "Nazad na početnu",
  },
  end: {
    handTitle: (n: number) => `Ruka #${n} gotova`,
    /* Jedan blok, dvije kolone: sta je ruka donijela i gdje si ukupno. Ranije
       dva odvojena spiska — igrac je sam spajao red iz jednog sa redom iz
       drugog, a razrada ispod nije imala gdje da stane. */
    result: "Rezultat:",
    colHand: "ruka",
    colTotal: "ukupno",
    handBreakdown: "Kako su podijeljeni:",
    matchWinner: (name: string) => `${name} pobjeđuje!`,
    nextHand: "Sljedeća ruka →",
    waitingHand: "Čeka se da host pokrene sljedeću ruku…",
    /* Sto sa bar dva čovjeka: sljedeća ruka kreće sama (29.11.2026). Isti
       tekst za Žandar, Raub i Belu (`lib/nextHand.ts`). */
    nextHandIn: (s: number) => `Sljedeća ruka za ${s} s`,
    nextHandNow: "Sljedeća ruka počinje…",
    nextHandButton: (s: number) => `Sljedeća ruka · ${s} s`,
    rematch: "Revanš (isti sto)",
    waitingRematch: "Čeka se da host pokrene revanš…",
    newTable: "Novi sto i igrači",
    leave: "Izađi na početnu",
    closeLabel: "Zatvori i idi na početnu",
    pending: "...",
  },
  pause: {
    waitingFor: (name: string) => `${name} se ponovo povezuje`,
    left: (name: string) => `${name} više nije za stolom`,
    unknownPlayer: "Igrač",
    /* Pauza je samo za puklu vezu; glasanje o prekidu se otvara samo kad rok
       istekne, pa tekst ne smije obećavati dugme kojeg nema (QA 2026-11-09 B3). */
    body: "Igra je pauzirana dok se igrač ne vrati. Ako se ne vrati do isteka vremena, glasate o prekidu.",
    seconds: (n: number) => `${n} s`,
    keepWaiting: "Sačekaj još",
    voteTitle: "Glasanje o prekidu",
    voteBody: "Igrač se ne vraća. Odluči hoćeš li čekati dalje ili prekinuti partiju.",
    /** Glasanje odmah poslije namjernog izlaska (QA 2026-11-09 B3). Bez obećanja
        povratka: Žandar ga dozvoljava preko linka, Raub ne. */
    voteBodyLeft: (name: string) =>
      `${name} više nije za stolom. Odluči hoćeš li čekati ili prekinuti partiju.`,
    voteWait: "Čekaj",
    voteEnd: "Prekini",
    voteNone: "Nije glasao",
    abandonedTitle: "Partija je prekinuta",
    abandonedBody: "Partija je završena jer je igrač napustio igru. Možeš izaći i započeti novu.",
    leave: "Izađi",
  },
  /* Korak sa imenom prije ulaska za sto (`/ime`). Home više ne nosi polje za
     ime — traži se tek kad je igrač izabrao šta hoće. Validacija ista kao do
     sad (`lib/playerName.ts`). */
  name: {
    label: "Ime za stolom",
    placeholder: "Kako da te zovemo?",
    submit: "Nastavi",
    change: "Promijeni",
  },
  /* Po igri. Ključ je slug iz `@zandar/shared-types` — nova igra = novi blok.
     Velika slova daje CSS (text-transform) — citac ekrana ume da speluje
     naslov napisan velikim slovima, slovo po slovo. */
  /**
   * Poker (Texas Hold'em NL). Sve na našem (odluka vlasnika 7.11.2026 — ranije
   * su akcije i kombinacije bile na engleskom). Izrazi kakvi se govore za
   * stolom: kenta, boja, ful, poker, va-bank.
   */
  poker: {
    fold: "Odustani",
    check: "Dalje",
    call: (n: number) => `Prati ${n}`,
    bet: "Uloži",
    raise: "Podigni",
    allIn: "Va-bank",
    confirmBet: (n: number) => `Uloži ${n}`,
    confirmRaise: (n: number) => `Podigni na ${n}`,
    /** Natpis iznad avatara — šta je igrač upravo uradio (bez roda). */
    did: {
      fold: "Odustaje",
      check: "Dalje",
      call: (n: number) => `Prati ${n}`,
      bet: (n: number) => `Ulaže ${n}`,
      raise: (n: number) => `Diže na ${n}`,
      allin: "Va-bank",
    },
    /** Nazivi kombinacija, od najslabije. */
    hands: {
      high_card: "Visoka karta",
      pair: "Par",
      two_pair: "Dva para",
      three_of_a_kind: "Triling",
      straight: "Kenta",
      flush: "Boja",
      full_house: "Ful",
      four_of_a_kind: "Poker",
      straight_flush: "Kenta u boji",
      royal_flush: "Rojal fleš",
    },
    // Ne „Odustani" — to je sad fold; ovo samo zatvara list.
    cancel: "Nazad",
    raiseTitle: "Ulažeš",
    raiseTo: "ukupno u ovoj ulici",
    presetMin: "Min",
    presetHalf: "½ pota",
    presetPot: "Pot",
    presetAllIn: "Va-bank",
    less: "Manje",
    more: "Više",
    waitingFor: (name: string) => `Čeka se: ${name}`,
    outOfHand: "Van ruke si do sljedećeg dijeljenja",
    nextHand: "Sljedeća ruka počinje…",
    blinds: "Blindovi",
    // Kratko, za traku gore (M1): puni podatak je u redu stanja menija.
    nextLevel: (n: number) => (n <= 1 ? "zadnja ruka nivoa" : `još ${n} ${n < 5 ? "ruke" : "ruku"}`),
    levelUp: (sb: number, bb: number) => `Blindovi rastu: ${sb}/${bb}`,
    pot: "Pot",
    mainPot: "Glavni pot",
    sidePot: (n: number) => `Pot ${n}`,
    chips: (n: number) => `${n} žetona`,
    waitingConnection: "Čeka se veza",
    noChips: "Bez žetona",
    seatEmpty: "Nije za stolom",
    place: (n: number) => `${n}.`,
    takesPot: (name: string) => `${name} uzima pot`,
    splitPot: "Podijeljen pot",
    handResult: "Rezultat ruke",
    showdownTitle: "Ko je šta imao",
    winner: "Pobjednik",
    won: (n: number) => `+${n}`,
    bustedTitle: "Bez žetona",
    bustedBody: (place: number) => `Tvoj plasman: ${place}. Možeš gledati do kraja ili sjesti za novi sto.`,
    newMatch: "Nova partija",
    watch: "Gledaj do kraja",
    leave: "Izađi",
    matchOver: "Kraj partije",
    matchOverWinner: (name: string) => `Prvo mjesto: ${name}`,
    youWon: "Prvo mjesto je tvoje",
    playAgain: "Igraj ponovo",
    rematch: "Revanš",
    waitingRematch: "Čeka se revanš",
    abandoned: "Partija je prekinuta",
    you: "Ti",
    updateRequired: "Za ovu igru ažuriraj aplikaciju.",
    lobbyHint: "Partija počinje čim se mjesta popune.",
    chipsNote: "Žetoni važe samo u ovoj partiji i nemaju nikakvu vrijednost van nje.",
  },
  /* Bela (docs/bela-spec.md, tabla `UI_Bela`). „MI" je tvoj tim, „VI" protivnici
     (kao na papiru za belu), pa rečenice o timovima idu u „mi / oni". */
  /** Oznaka igre u beta fazi (odluka 16) — na karticama i u beta prozoru. */
  beta: { tag: "BETA", aria: "u beta fazi" },
  /* Tablić (docs/tablic-spec.md, tabla `UI_Tablic`). U 1 na 1 strane su „TI" i
     ime protivnika, u 2 na 2 „MI" i „VI" (kao Bela). */
  tablic: {
    phase: {
      hand: (n: number) => `Ruka ${n}`,
      handEnd: "Kraj ruke",
      matchEnd: "Kraj partije",
    },
    score: {
      ti: "TI",
      mi: "MI",
      vi: "VI",
      to: (target: number) => `do ${target}`,
      tablas: (a: number, b: number) => `table ${a} : ${b}`,
      open: "Otvori tabelu",
    },
    deck: (n: number) => (n > 0 ? `U špilu ${n} ${pluralForm(n, "karta", "karte", "karata")}` : "Špil je prazan"),
    menuLine: (players: number, target: number) =>
      `${players === 4 ? "4 igrača · 2 na 2" : "1 na 1"} · do ${target}`,
    pile: (n: number) => `${n} ${pluralForm(n, "karta", "karte", "karata")}`,
    pileTablas: (n: number) => `${n} ${pluralForm(n, "tabla", "table", "tabli")}`,
    last: "zadnji nosio",
    lastAria: "Zadnji je nosio — njemu ide ostatak stola",
    you: "Ti",
    hint: {
      yourTurn: "Tvoj red · izaberi kartu",
      emptyTable: "Tvoj red · sto je prazan, spusti kartu",
      waiting: (name: string) => `Čeka se: ${name}`,
      offline: "Nema veze sa stolom",
      busy: "Šaljem…",
    },
    pick: {
      takes: (name: string, value: number, cards: number, points: number, tabla: boolean) =>
        `${name === String(value) ? name : `${name} (${value})`} nosi ${cards} ${pluralForm(cards, "kartu", "karte", "karata")}${points > 0 ? ` · +${points}` : ""}${tabla ? " · TABLA" : ""}`,
      nothing: (name: string) => `${name} ne nosi ništa`,
      skip: (name: string) => `${name} ide na sto bez nošenja`,
      putNote: "Drugi dodir ili prevlačenje je spušta na sto.",
      lastNoTabla: "Zadnja karta ruke — tabla se ne broji.",
      hintTap: "Dodir na sto mijenja izbor",
      notInSum: (card: string, value: string) => `${card} ne ulazi u zbir ${value}`,
      take: "Nosi",
      put: "Spusti",
    },
    tabla: "TABLA!",
    tablaBy: (name: string) => `${name} čisti sto · +1`,
    tablaMe: "Ti čistiš sto · +1",
    /** Tuđe nošenje dok se priča (QA 10.12. P2): „Branko: Kralj nosi K + 6 + 3 + 5". */
    turnCaption: (name: string, card: string, groups: readonly string[]) => `${name}: ${card} nosi ${groups.join(" · ")}`,
    leftover: (name: string) => `Ostatak → ${name}`,
    leftoverSub: (n: number) => `zadnji je nosio · ${n} ${pluralForm(n, "karta", "karte", "karata")}, bez table`,
    summary: {
      title: (n: number) => `Ruka ${n} · obračun`,
      cards: "Karte",
      cardsSub: (a: number, b: number, pts: number) => `${a} : ${b} · najviše nosi ${pts}`,
      honours: "A, K, D, Ž, 10",
      perOne: (n: number) => `po ${n}`,
      bigTen: "Desetka ♦",
      smallTwo: "Dvojka ♣",
      points: (n: number) => `${n} ${pluralForm(n, "bod", "boda", "bodova")}`,
      tablas: "Table",
      hand: "Ruka",
      total: "Ukupno",
      next: "Sljedeća ruka →",
      waitingHost: (name: string) => `Čeka se: ${name}`,
      table: "Tabela",
      tie: "Izjednačeno na cilju — igra se još jedna ruka.",
    },
    table: {
      title: (target: number) => `Tabela · do ${target}`,
      hand: "Ruka",
      total: "Ukupno",
      close: "Zatvori",
    },
    end: {
      win: "Pobjeda!",
      lose: "Poraz",
      abandoned: "Partija prekinuta",
      line: (players: number, target: number, hands: number, tablas: number) =>
        `Tablić ${players === 4 ? "2 na 2" : "1 na 1"} · do ${target} · ${hands} ${pluralForm(hands, "ruka", "ruke", "ruku")} · ${tablas} ${pluralForm(tablas, "tabla", "table", "tabli")}`,
      playAgain: "Igraj ponovo",
      rematch: "Revanš",
      home: "Na početnu",
      table: "Tabela",
    },
    errors: {
      generic: "Potez nije prošao — probaj ponovo.",
      paused: "Igra je pauzirana.",
      invalid: "Taj izbor ne ide — složi grupe ponovo.",
    },
  },
  /* Remi (docs/remi-spec.md, tabla `UI_RemiSto`). */
  remi: {
    name: "Remi",
    you: "Ti",
    jokerShort: "Dž",
    handOf: (n: number, total: number) => `Ruka ${n} / ${total}`,
    handNo: (n: number) => `Ruka ${n}`,
    menuLine: (players: number, rules: { openingMin: number }) => `${players} igrača · otvaranje ${rules.openingMin}`,
    myTurn: (s: number) => `Tvoj potez · ${s}`,
    opened: "Na stolu",
    notOpened: "Još bez otvaranja",
    notOpenedTag: "bez otvaranja",
    away: "Čeka se veza",
    outLabel: "Van igre",
    cardsCount: (n: number) => `${n} karata u ruci`,
    deckAria: (n: number) => `Špil, ${n} karata`,
    pileAria: "Gomila",
    pile: "Gomila",
    meldAria: (cards: string) => `Kombinacija ${cards}`,
    draw: "Vuci iz špila",
    take: (card: string) => `Uzmi ${card}`,
    returnPile: "Vrati kartu",
    undo: "Vrati potez",
    undoStep: "Vrati korak",
    sort: "Složi",
    scoreLabel: "Bodovi",
    openingLabel: "Otvaranje",
    draftLabel: "Ovaj potez",
    confirmedMelds: "Kombinacije ove ruke",
    completedSet: "Završena grupa",
    meldReviewNote: "Završene grupe su sačuvane ovdje. Nizovi i grupe s džokerom ostaju na stolu.",
    deckCount: (n: number) => `${n} ${pluralForm(n, "karta", "karte", "karata")}`,
    meld: "Spusti",
    discard: "Baci",
    discardCards: (cards: string) => `Baci ${cards}`,
    close: "Zatvori",
    sortRank: "Po broju",
    sortSuit: "Po boji",
    hint: {
      offline: "Nema veze — čekamo da se vrati",
      draw: "Vuci iz špila ili uzmi gornju kartu sa gomile",
      first: "Počinješ: ne vučeš. Složi, pa baci jednu kartu.",
      pileMustUse: "Karta sa gomile mora na sto u ovom potezu",
      compose: "Složi kombinacije ili izaberi kartu za bacanje",
      opening: (min: number) => `Za otvaranje spusti kombinacije od ukupno ${min} u istom potezu, pa baci kartu`,
      finish: "Baci izabranu kartu da potvrdiš potez",
      meld: "Spusti kombinaciju ili je doloži na označeno mjesto",
      jokerMustUse: "Zamijenjeni džoker mora na sto prije bacanja",
    },
    caption: {
      open: (n: number) => `Otvara: ${n}`,
      take: "Sa gomile",
      swap: "Uzima džokera",
      close: "Zatvara!",
      handClose: "Iz ruke!",
    },
    targetAction: { add: "Dodaj", swap: "Uzmi džokera", both: "Dodaj / zamijeni" },
    targetHint: "Dodirni označenu kombinaciju. Za zamjenu dodirni džokera.",
    errorOpening: (min: number, have: number) => `Za otvaranje nedostaje ${Math.max(0, min - have)} bodova (${have}/${min}).`,
    errors: {
      generic: "Potez nije prošao. Probaj ponovo.",
      GAME_PAUSED: "Partija je na pauzi.",
      MUST_DRAW: "Prvo vuci kartu.",
      NOTHING_SELECTED: "Izaberi kartu koju bacaš.",
      INVALID_MELD: "To nije kombinacija: treba kenta ili grupa od bar tri.",
      MELD_TOO_FEW: "Kombinacija ima bar tri karte.",
      MELD_JOKERS: "U jednoj kombinaciji smije biti samo jedan džoker.",
      MELD_FEW_NATURALS: "Kombinaciji trebaju bar dvije prave karte uz džokera.",
      MELD_MIXED: "Kenta je u jednoj boji, a grupa od iste vrijednosti.",
      MELD_SET_SUIT: "U grupi svaka karta mora biti druge boje.",
      MELD_SET_SIZE: "Grupa ima najviše četiri karte.",
      MELD_RUN_DUPLICATE: "U kenti se ista karta ne ponavlja.",
      MELD_RUN_GAP: "Kenti fale karte, a džoker popunjava samo jedno mjesto.",
      DISCARD_MELD_FIRST: "To je kombinacija: pritisni Spusti, pa izaberi jednu kartu za bacanje.",
      DISCARD_ONE: "Baca se jedna karta. Za kombinaciju izaberi bar tri i pritisni Spusti.",
      INVALID_LAYOFF: "Ta karta ne ide na ovu kombinaciju.",
      INVALID_SWAP: "Džokera mijenja samo karta koju predstavlja.",
      SET_JOKER_FOURTH: "Džokera iz grupe uzimaš tek četvrtom pravom kartom.",
      SET_WRONG_RANK: "Grupa prima samo karte iste vrijednosti.",
      SET_DUPLICATE_SUIT: "Ta boja je već u grupi. Dodaj boju koja nedostaje.",
      SET_FULL: "Grupa je puna: ima sve četiri prave karte.",
      RUN_WRONG_SUIT: "Niz prima samo karte iste boje.",
      RUN_POSITION: "Dodaj sljedeću kartu na kraj niza ili tačnu kartu na mjesto džokera.",
      NOT_OPENED: "Prvo otvori, pa doloži na sto.",
      PILE_CARD_NOT_USED: "Karta sa gomile mora na sto, ili je vrati.",
      SWAPPED_JOKER_NOT_USED: "Uzet džoker mora na sto u ovom potezu.",
      JOKER_DISCARD: "Džoker se baca samo uz još jednu kartu.",
      INVALID_DISCARD: "Baca se jedna karta, i jedna mora ostati za bacanje.",
    } as Record<string, string>,
    summary: {
      title: (n: number) => `Ruka ${n}`,
      closed: (mine: boolean, name: string) => (mine ? "Zatvorio si ti." : `Zatvara: ${name}.`),
      closedHand: (mine: boolean, name: string) =>
        mine ? "Iz ruke! Ostalima duplo." : `Iz ruke: ${name}. Ostalima duplo.`,
      dead: "Špil se potrošio. Niko nije zatvorio, svako piše svoje karte.",
      closedTag: "zatvara",
      next: "Sljedeća ruka →",
      toEnd: "Rezultat partije →",
      waitingHost: (name: string) => `Čeka se: ${name}`,
    },
    table: {
      open: "Tabela",
      title: "Tabela",
      total: "Ukupno",
      empty: "Još nema završenih ruku.",
      note: "Manje je bolje.",
      close: "Zatvori",
    },
    end: {
      win: "Pobjeda!",
      lose: (names: string) => `Pobjeda: ${names}`,
      playAgain: "Igraj ponovo",
      rematch: "Revanš",
      home: "Na početnu",
    },
    rotate: {
      title: "Okreni telefon",
      body: "Remi se igra položeno, da sve karte stanu u jedan red.",
      button: "Pun ekran, položeno",
      leave: "Napusti sto",
    },
    beta: {
      title: "Remi je u beta fazi",
      body: "Igra je nova: pravila, brzinu i izgled još podešavamo. Tvoje mišljenje nam treba — i kad nešto ne radi, i kad se kod vas igra drugačije.",
      how: "Dodirni ovo dugme gore desno na stolu i piši nam. Isto je i u meniju: Prijavi grešku.",
      ok: "Razumijem",
    },
    house: {
      title: "Pravila stola",
      hands: "Broj ruku",
      opening: "Otvaranje",
      pile: "Karta sa gomile kad si otvorio",
      joker: "Uzet džoker",
      handClose: "Zatvaranje iz ruke",
      jokerDiscard: "Bacanje džokera",
      values: {
        hands: { 3: "3", 5: "5", 7: "7" },
        opening: { 51: "51", 41: "41" },
        pile: { free: "Smije u ruku", use: "Odmah na sto" },
        joker: { free: "Smije u ruku", use: "Odmah na sto" },
        handClose: { "-80": "−80", "-100": "−100", "-140": "−140" },
        jokerDiscard: { with_card: "Uz još jednu", never: "Nikad" },
      } as Record<string, Record<string, string>>,
      more: "Više pravila",
      less: "Manje pravila",
    },
  },
  bela: {
    phase: {
      calling: "Zvanje aduta",
      trick: (n: number) => `Štih ${n} od 8`,
      handEnd: "Kraj ruke",
      matchEnd: "Kraj partije",
    },
    trump: "ADUT",
    callerOf: (suit: string) => `Adut ${suit} je zvan sa ovog mjesta`,
    score: {
      mi: "MI",
      vi: "VI",
      live: (a: number, b: number) => `ova ruka ${a} : ${b}`,
      to: (target: number) => `do ${target}`,
      open: "Otvori tabelu",
    },
    menuLine: (target: number) => `Beta · 4 igrača · 2 na 2 · do ${target}`,
    beta: {
      title: "Bela je u beta fazi",
      body: "Igra je nova: pravila i izgled još doterujemo. Ako tokom igre nešto ne radi kako treba, javi nam — svaka prijava pomaže.",
      how: "Kad nešto ne radi kako treba, dodirni ovo dugme — stoji desno iznad tvojih karata. Isto je i u meniju: Prijavi grešku.",
      ok: "Razumijem",
      report: "Prijavi grešku",
    },
    hint: {
      lead: "Tvoj red · igraj bilo koju kartu",
      higher: "Tvoj red · moraš ići jače",
      follow: (suit: string) => `Tvoj red · odgovori na boju: ${suit}`,
      overTrump: "Tvoj red · moraš nadjačati adutom",
      trump: (suit: string) => `Tvoj red · nemaš boju, baci adut ${suit}`,
      any: "Tvoj red · nemaš ni boju ni adut",
      waiting: (name: string) => `Čeka se: ${name}`,
      offline: "Nema veze sa stolom",
    },
    call: {
      title: "Zovi adut",
      must: "Moraš zvati adut",
      mustSub: "Svi su rekli Dalje, a ti dijeliš",
      yourTurn: (s: number) => `Tvoj red · 0:${String(Math.max(0, Math.ceil(s))).padStart(2, "0")}`,
    },
    bid: { pass: "Dalje" },
    decl: {
      terca: "Terca",
      kvarta: "Kvarta",
      run: (n: number) => `${n} u nizu`,
      inSuit: (suit: string) => `u ${({ srce: "srcu", list: "listu", žir: "žiru", tikva: "tikvi" } as Record<string, string>)[suit] ?? suit}`,
      four: (what: string) => `Četiri ${what}`,
      calls: (n: number) => `Zove ${n}`,
      none: "Bez zvanja",
      say: (n: number) => `Zovi ${n}`,
      skip: "Ne zovem",
      sub: "prijavljuje se uz tvoju prvu kartu",
      holding: (n: number) => `Imaš belu · +${n} se upiše sama`,
      holdingLast: (card: string, n: number) => `Baci ${card} · bela +${n} se upiše sama`,
      declared: (n: number) => `Zvanje prijavljeno: ${n}`,
      shown: (name: string) => `${name} zove`,
      shownWins: "Zvanja broje samo oni koji imaju jače",
      bela: (n: number) => `Bela! +${n}`,
    },
    outcome: {
      pass: "Prolaz",
      fail: "Pad",
      hang: "Visi",
      stiglja: "Štiglja",
      redeal: "Nova podjela",
    },
    sentence: {
      pass: (we: boolean, x: number, all: number) =>
        we ? `Zvali smo mi i prošli: ${x} od ${all}.` : `Zvali su oni i prošli: ${x} od ${all}.`,
      fail: (we: boolean, x: number, all: number) =>
        we
          ? `Zvali smo mi: ${x} od ${all}. Treba više od pola, pa sve ide njima.`
          : `Zvali su oni: ${x} od ${all}. Treba više od pola, pa sve ide nama.`,
      hang: (we: boolean, x: number, all: number) =>
        `Jednako: ${x} od ${all}. Bodovi ${we ? "našeg" : "njihovog"} tima vise do sljedeće ruke.`,
      redeal: "Niko nije zvao adut — dijeli se ponovo.",
    },
    summary: {
      hand: (n: number, suit: string | null) => (suit ? `Ruka ${n} · adut ${suit}` : `Ruka ${n}`),
      cards: "Karte",
      declarations: "Zvanja",
      bela: "Bela",
      total: "Ukupno",
      awarded: "Upisuje se",
      match: "Meč",
      next: "Sljedeća ruka →",
      waitingHost: (name: string) => `Čeka se: ${name}`,
      table: "Tabela",
    },
    tag: { fail: "pad", hang: "visi", stiglja: "štiglja", redeal: "nova podjela" },
    table: {
      title: (target: number) => `Tabela · do ${target}`,
      hand: "Ruka",
      total: "Ukupno",
      empty: "Još nema odigranih ruku.",
      note: "Pad: sve ide protivniku. Visi: bodovi tima koji je zvao čekaju sljedeću ruku.",
      close: "Zatvori",
    },
    end: {
      win: "Pobjeda",
      lose: "Poraz",
      abandoned: "Partija prekinuta",
      team: (a: string, b: string) => `${a} i ${b}`,
      hands: (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "ruka" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "ruke" : "ruku"}`,
      playAgain: "Igraj ponovo",
      rematch: "Revanš",
      home: "Na početnu",
      table: "Tabela",
      waitingHost: (name: string) => `Revanš pokreće ${name}`,
    },
    seat: {
      dealer: "D",
      waitingConnection: "Čeka se veza",
    },
    errors: {
      paused: "Partija je na pauzi.",
      generic: "Potez nije prošao. Pokušaj ponovo.",
    },
  },
  raub: {
    phase: {
      bidding: "Licitacija",
      discard: "Višak",
      going: "Idem?",
      exchange: "Zamjena",
      trick: (n: number) => `Štih ${n} od 4`,
      handEnd: "Kraj ruke",
      matchEnd: "Kraj partije",
    },
    trump: "ADUT",
    offered: "NUDI SE",
    /** Brojač refa na čekanju, bez „×" — taj znak na stolu znači samo duplu ruku. */
    refaChip: (n: number) => (n === 1 ? "Refa čeka" : `Refe: ${n}`),
    talonCard: (n: number, max: number) => `Karta ${n} od ${max}`,
    deck: (n: number) => `Špil ${n}`,
    deckEmpty: "Špil je prazan",
    /** Odluka 20: karta s talona pripada nosiocu, ali čeka na stolu do njegove zamjene. */
    talonTaken: (name: string) => `Uzima: ${name}`,
    talonTakenMe: "Uzimaš ti",
    seven: {
      hint: (card: string) => `Na stolu je ${card} — štih nije obavezan.`,
      take: "Štih",
      takeNote: "moraš 1 štih",
    },
    bidHint: (suit: string) => `Uzmeš li ${suit}, moraš 2 štiha.`,
    /** Odluka 26: djelilac odlučuje o Raubu/Štihu prije nego vidi svoje karte. */
    blindHint: "Odluči prije nego vidiš svoje karte.",
    deadHint: (suit: string) => `Jači ${suit} je već odbijen — na ovu kartu niko ne može ništa.`,
    bidHintMoja: (seven: string, card: string) => `Imaš ${seven} — „Moja” uzima ${card}.`,
    bid: { raub: "Raub", moja: "Moja", pass: "Dalje", stih: "Štih", refa: "Refa" },
    bidNote: {
      raub: "moraš 2 štiha",
      moja: (seven: string) => `daješ ${seven}`,
    },
    swap: {
      hint: (seven: string, talon: string) => `Imaš ${seven} — zamijeniti je za ${talon} s talona?`,
      no: "Ne",
      yes: (seven: string) => `Zamijeni ${seven}`,
    },
    discard: {
      hint: "Imaš 5 karata. Odbaci jednu.",
      /** Odluka 22: nosilac Rauba/Štiha odbacuje, a karta sa stola tek onda dolazi u ruku. */
      hintClaim: "Odbaci jednu kartu — zatim uzimaš kartu sa stola.",
      button: "Odbaci",
      pick: "Izaberi kartu",
    },
    go: {
      hint: (trump: string, name: string, n: number) => `Adut ${trump} · ${name} mora ${n}`,
      hintMine: (trump: string, n: number) => `Adut ${trump} · moraš ${n}`,
      yes: "Idem",
      no: "Ne idem",
      /** Cijena odluke (QA 2026-11-09 P1), iz `raubScoreDelta`; ruka poslije refe ×2. */
      // Kratko kao „moraš 2 štiha" (dva dugmeta u redu na 360 px); iznenađuje kazna, ne −1 po štihu.
      yesNote: (double: boolean) => (double ? "bez štiha +4" : "bez štiha +2"),
      noNote: "0 bodova",
      /** Odluka 19: svi ostali su rekli „Ne idem”. */
      must: "ostali ne idu, ti moraš",
    },
    exchange: {
      hint: "Dodirni karte koje mijenjaš.",
      /** Nosilac Rauba/Štiha: prvo zamjena, pa uzima kartu sa stola i odbacuje jednu (odluka 20). */
      hintClaim: "Dodirni karte koje mijenjaš — zatim odbacuješ jednu i uzimaš kartu sa stola.",
      /** Nosilac „Moja” sa sedmicom: prvo zamjena, pa sedmica za kartu sa stola (odluka 30). */
      hintClaimSeven: "Dodirni karte koje mijenjaš — zatim daješ sedmicu za kartu sa stola.",
      empty: "Špil je prazan — zamjene nema.",
      keep: "Zadrži sve",
      button: (n: number) => `Zamijeni ${n}`,
      buttonNone: "Zamijeni",
      none: "Bez zamjene",
      count: (n: number) => `Zamjena ${n}`,
    },
    yourTurn: "Ti si na potezu",
    waitingFor: (name: string) => `Čeka se: ${name}`,
    hint: {
      lead: "Otvaraš štih — bilo koja karta",
      follow: (suit: string) => `Odgovori na boju ${suit}`,
      followBeat: (suit: string) => `Odgovori na boju ${suit} i nadjačaj`,
      trump: "Nemaš boju — baci adut",
      trumpBeat: "Nemaš boju — nadjačaj adutom",
      any: "Bilo koja karta",
    },
    declarer: {
      raub: (n: number) => `Raub · mora ${n}`,
      seven: (n: number) => `Štih · mora ${n}`,
      moja: (n: number) => `Moja · mora ${n}`,
      short: (n: number) => `Mora ${n}`,
    },
    seat: {
      dropped: "Ne ide",
      waitingConnection: "Čeka se veza",
      dealer: "D",
      tricks: (n: number) => `${n} ${n === 1 ? "štih" : n >= 2 && n <= 4 ? "štiha" : "štihova"}`,
    },
    openCard: "otvorena",
    trickWinner: "Osvojen štih",
    summary: {
      title: (n: number) => `Ruka ${n} je završena`,
      goal: "cilj je 0",
      myTricks: (n: number) => `Tvoji štihovi: ${n}`,
      skipped: "Ova ruka je preskočena. Bodovi ostaju isti.",
      obligationPenalty: (n: number) => `Kazna: za prolaz ${n === 1 ? "treba 1 štih" : `trebaju ${n} štiha`}.`,
      noTrickPenalty: "Kazna: nijedan osvojen štih.",
      refaTitle: "Refa",
      void: "Niko nije uzeo adut ni poslije zadnje okrenute karte. Ruka se poništava, a sljedeća se boduje duplo.",
      voidDealer: (name: string) => `Refa djelioca (${name}) na prvoj karti. Ruka se poništava, a sljedeća se boduje duplo.`,
      made: (name: string, t: number, r: number) => `${name}: uzeto ${t} od ${r} — obaveza ispunjena.`,
      failed: (name: string, t: number, r: number) => `${name}: uzeto ${t} od ${r} — kazna.`,
      player: "Igrač",
      tricks: "Štihovi",
      change: "Promjena",
      score: "Bodovi",
      penalty: "kazna",
      dropped: "ne ide",
      double: "×2 refa",
      pending: (n: number) => `Refe na čekanju: ${n}`,
      nextHand: "Sljedeća ruka →",
      waitingHost: (name: string) => `Čeka se: ${name}`,
      table: "Tabela",
    },
    table: {
      title: "Tabela",
      subtitle: (start: number) => `Svi kreću od ${start}. Prvi do 0 pobjeđuje. Kazne su crvene.`,
      hand: "Ruka",
      now: "Sad",
      refaRow: (n: number) => `${n} · refa`,
      doubleRow: (n: number) => `${n} · ×2`,
      pending: (n: number) => `Refe koje čekaju: ${n} · sljedeća ruka s Raubom ili Mojom ×2`,
      open: "Otvori tabelu",
      close: "Zatvori",
      dropped: "—",
    },
    end: {
      winner: (name: string) => `Prvo mjesto: ${name}`,
      sharedWinners: "Prvo mjesto dijele",
      points: (n: number) => `${n}`,
    },
    rulesTitle: "Pravila Rauba",
    errors: {
      paused: "Sto je pauziran dok se igrač ne vrati.",
      generic: "Potez nije prošao. Pokušaj ponovo.",
    },
  },
  games: {
    zandar: {
      name: "Žandar",
      players: "2 ili 4 igrača",
      about: "Kafanska klasika: nosi karte sa stola, skupljaj poene, pazi na žandara.",
    },
    poker: {
      name: "Poker",
      players: "2–4 igrača",
      status: "Poker još nije dostupan.",
      body: "Razmišljamo o pokeru za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
    remi: {
      name: "Remi",
      players: "2–4 igrača",
      about: "Slaži kente i grupe, otvori sa 51 i zatvori prije drugih. Igra se položeno.",
      status: "Remi još nije dostupan.",
      body: "Razmišljamo o remiju za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
    bela: {
      name: "Bela",
      players: "4 igrača · 2 na 2",
      about: "Timska klasika sa mađaricama: zovi adut, prijavi zvanja i sa partnerom stigni do cilja.",
      status: "Bela još nije dostupna.",
      body: "Razmišljamo o beli za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
    raub: {
      name: "Raub",
      players: "2–4 igrača",
      about: "Kafanska igra na štihove: odbrojava se do nule, ko rauba adut mora da ga i odnese.",
      status: "Raub još nije dostupan.",
      body: "Razmišljamo o raubu za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
    tablic: {
      name: "Tablić",
      players: "2 ili 4 igrača",
      status: "Tablić još nije dostupan.",
      body: "Razmišljamo o tabliću za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
    lora: {
      name: "Lora",
      players: "4 igrača",
      about: "Sedam igara u jednoj: bježi od štihova, dama i kralja srca, pa složi karte na kraju.",
      status: "Lora još nije dostupna.",
      body: "Razmišljamo o lori za tvoje društvo. Ostavi e-adresu i javićemo ti ako otvorimo prve stolove.",
    },
  },
  /* Lažna vrata (Tablić, Remi): kartica izgleda kao prava igra, a dodir otvara
     ovaj list. Iskreno odmah na vrhu: igra još ne postoji. */
  door: {
    title: (name: string) => `${name} dolazi uskoro`,
    body: (name: string) =>
      `${name} još pravimo. Ostavi e-adresu i javićemo ti čim otvorimo prve stolove.`,
    successBody: "Javićemo ti čim otvorimo prve stolove.",
  },
  teaser: {
    title: "Za stolom se ne žuri.",
    tag: "U planu?",
  },
  /* Prijava za obavještenje. Strelice (→ ←) NISU u stringovima: crtaju se kao
     dekoracija sa `aria-hidden`, inače čitač ekrana izgovori „strelica desno". */
  signup: {
    emailLabel: "E-adresa",
    emailPlaceholder: "ime@primjer.com",
    /* Tekst saglasnosti živi u shared-types uz svoj id — server upisuje id, pa
       ovaj string ne smije da se mijenja ovdje nego tamo, pod novim id-jem. */
    consent: CONSENT_TEXTS[CURRENT_CONSENT_TEXT_ID],
    privacyLink: "Politika privatnosti",
    submit: "Prijavi se",
    submitNote: "Prijavama biramo koju igru pravimo sljedeću.",
    invalidEmail: "Provjeri e-adresu i pokušaj ponovo.",
    missingConsent: "Označi saglasnost ako želiš obavještenje.",
    sending: "Šaljemo prijavu…",
    error: "Prijava nije poslata. Pokušaj ponovo.",
    successTitle: "Prijava je stigla!",
    successBody: "Javićemo ti ako otvorimo prve stolove za ovu igru.",
    // Jedna prijava za sve najavljene igre (red „Uskoro" na početnoj).
    manyTitle: (names: string[]) => `Javi mi za ${listJoin(names)}`,
    manyBody: "Ostavi e-adresu i javićemo ti kad otvorimo prve stolove.",
    manySuccessBody: "Javićemo ti kad otvorimo prve stolove.",
    backHome: "Nazad na početnu",
  },
  /* iOS lista čekanja (tabla `UI_IosLista`). Tekst saglasnosti je u shared-types. */
  iosWaitlist: {
    title: {
      landing: "Kartaonica na iPhoneu?",
      match_end: "Želiš ovo kao aplikaciju na iPhoneu?",
    },
    body: "Ostavi e-mail i javićemo ti kad aplikacija bude spremna.",
    label: "E-mail adresa",
    placeholder: "ime@primjer.com",
    go: "Javi mi",
    sending: "Šaljem…",
    later: "Ne sada",
    close: "Zatvori",
    privacy: "Privatnost",
    invalid: "Provjeri e-mail adresu.",
    failed: "Nije poslato. Pokušaj ponovo.",
    tooMany: "Previše pokušaja. Pokušaj kasnije.",
    doneTitle: "Hvala!",
    doneBody: "Javićemo ti se na",
    doneGo: "Gotovo",
  },
  settings: {
    title: "Postavke",
    rules: "Pravila igara",
    deleteData: "Brisanje podataka",
    getApp: "Preuzmi aplikaciju",
    rateApp: "Ocijeni na Google Play-u",
    sendFeedback: "Pošalji utisak",
    sendFeedbackNote: "Greška, prijedlog ili pohvala",
    /* Ekran Postavke (SPEC_PROFIL_POSTAVKE §4, A3). */
    back: "Profil",
    groupTable: "Za stolom",
    groupNotifications: "Obavještenja",
    groupHelp: "Pomoć",
    groupPrivacy: "Privatnost",
    groupAccount: "Nalog",
  },
  /* Naslov pravila po igri — prozor pravila i red „Pravila …" u listu igre. */
  rulesTitle: {
    zandar: "Pravila Žandara",
    poker: "Pravila pokera",
    raub: "Pravila Rauba",
    bela: "Pravila Bele",
    remi: "Pravila Remija",
    tablic: "Pravila Tablića",
  },
  /* Profil → „Moje igre" i list po igri (SPEC_PROFIL_POSTAVKE §3, §5). */
  profileGames: {
    title: "Moje igre · kako igraš",
    players: (n: number) => `${n} igrača`,
    lineup: (n: number) => (n === 4 ? "2 na 2" : "1 na 1"),
    lineupLabel: "Kako se igra",
    lineupNote: (n: number) => (n === 4 ? "u parovima" : "sam protiv jednog"),
    to: (n: number) => `do ${n}`,
    from: (n: number) => `Od ${n}`,
    hands: (n: number) => `${n} ${n === 3 ? "ruke" : "ruku"}`,
    opening: (n: number) => `otvaranje ${n}`,
    tableOnly: (theme: string) => `Sto: ${theme}`,
    deckShort: { hungarian: "mađarice", french: "francuske" },
    sheetTitle: (game: string) => `${game} · kako igraš`,
    playersLabel: "Igrača za stolom",
    toLabel: "Igra se do",
    fromLabel: "Kreće se od",
    deckLabel: "Karte",
    deckNames: { hungarian: "Mađarice", french: "Francuske" },
    shorter: "kraća partija",
    longer: "duža partija",
    saved: "Izbor se čuva odmah.",
    close: "Zatvori",
    play: "Igraj",
  },
  /* „Pošalji utisak" (`/utisak`, tabla A2) i tihi red na početnoj (D1). */
  feedback: {
    homeAsk: "Greška ili ideja?",
    homeLink: "Piši nam",
    title: "Pošalji utisak",
    kindLabel: "Šta nam pišeš?",
    kinds: { bug: "Greška", idea: "Prijedlog", praise: "Pohvala" },
    tableTitle: "Prijavi grešku",
    tableNote: "Partija teče dok pišeš — ako istekne vrijeme, potez se odigra sam.",
    backToTable: "Nazad za sto",
    closeLabel: "Zatvori",
    textLabel: "Poruka",
    placeholders: {
      bug: "Šta se desilo, a šta je trebalo da se desi?",
      idea: "Šta da dodamo ili promijenimo?",
      praise: "Šta ti se dopalo?",
    },
    attachLabel: "Prilog (nije obavezno)",
    attachAdd: "Dodaj sliku",
    attachMore: "Dodaj još",
    attachLimit: (max: number) => `do ${max}`,
    attachRemove: (n: number) => `Ukloni sliku ${n}`,
    attachError: "Ovu sliku ne možemo pročitati. Probaj snimak ekrana.",
    emailLabel: "E-mail za odgovor (nije obavezno)",
    emailPlaceholder: "ime@primjer.com",
    note: "Uz poruku šaljemo i verziju aplikacije i telefon, da brže nađemo grešku.",
    snapshotNote: "Uz prijavu šaljemo i stanje partije, uključujući tvoje karte, da grešku možemo ponoviti.",
    topicLabel: "O čemu se radi?",
    topics: { bela: "Bela", zvanja: "Zvanja", adut: "Adut", prijatelji: "Poziv prijatelja", remi: "Remi", tablic: "Tablić", drugo: "Nešto drugo", liga: "Raub liga" },
    noEmail: "Bez e-maila ne možemo ti odgovoriti. Upiši adresu ili dodirni Pošalji još jednom.",
    invalidEmail: "Provjeri e-adresu ili ostavi polje prazno.",
    /** QA 2026-11-09 P9: „Pošalji" nije sivo bez objašnjenja — prazno slanje kaže šta fali. */
    emptyText: "Napiši bar par riječi.",
    submit: "Pošalji",
    sending: "Šaljemo…",
    error: "Poruka nije poslata. Pokušaj ponovo.",
    doneTitle: "Hvala!",
    doneBody: "Poruka je stigla. Čitamo svaku.",
    doneBodyEmail: "Poruka je stigla. Ako treba, javićemo ti se na e-mail.",
    backHome: "Nazad na početnu",
  },
  /* Saglasnost za Meta App Events (`components/MetaConsent.tsx`). NACRT, ide uz
     pravni pregled politike privatnosti. */
  metaConsent: {
    title: "Mjerenje reklama",
    body: "Da bismo znali koje reklame dovode nove igrače, aplikacija može poslati Meti (Facebook) podatak o instalaciji i otvaranju, zajedno s reklamnim identifikatorom telefona i osnovnim podacima o uređaju. Igra radi isto i ako ne dozvoliš. Izbor možeš promijeniti u Postavkama.",
    policy: "Politika privatnosti",
    accept: "Dozvoli",
    decline: "Ne dozvoli",
    on: "Uključeno",
    off: "Isključeno",
    turnOn: "Uključi",
    turnOff: "Isključi",
  },
  /* Samo web. U APK-u se sekcija ne renderuje. Imena prodavnica su obična
     oznaka mjesta dok zvanični artwork ne stigne uz živ URL (`lib/stores.ts`). */
  stores: {
    /* Ponuda aplikacije na webu (Android): traka na početnoj i red na kraju partije. */
    barLabel: "Aplikacija",
    barTitle: "Kartaonica za Android",
    barBody: "Brže, preko cijelog ekrana, sa obavještenjima",
    barGo: "Preuzmi",
    openTitle: "Kartaonica je instalirana",
    openBody: "Otvori ovaj ekran u aplikaciji",
    openGo: "Otvori",
    rowTitle: "Igraj u aplikaciji",
    rowBody: "Brže, i javimo ti kad te zovu",
    rowGo: "Google Play",
    close: "Zatvori",
    later: "Ne sada",
  },
  /* Pravne stranice. Samo interaktivne labele i tekst poruke — proza zivi u
     samim stranicama (kao /privatnost i /uslovi), jer nosi <strong>, <ul> i
     <Link> koje ova mapa kratkih stringova ne moze da drzi. */
  legal: {
    idLabel: "Tvoj ID uređaja:",
    idLoading: "Čitam sa uređaja...",
    idMissing:
      "Na ovom uređaju nema sačuvanog ID-a — ili nikad nisi igrao u ovom pregledaču, ili su podaci već obrisani. Zahtjev možeš poslati i bez njega, samo će nam trebati više vremena da pronađemo podatke.",
    copy: "Kopiraj ID",
    copied: "Kopirano",
    mailto: "Pošalji zahtjev e-mailom",
    mailSubject: "Zahtjev za brisanje podataka — Kartaonica",
    /** Tijelo poruke kao linije — spajanje radi komponenta (nema escape-a ovdje). */
    mailBodyLines: (id: string | null): string[] => [
      "Poštovani,",
      "",
      "tražim brisanje podataka koje Kartaonica čuva o meni.",
      "",
      id ? `ID uređaja: ${id}` : "ID uređaja: (nije dostupan na mom uređaju)",
      "",
      "Hvala.",
    ],
  },
  /* Ažuriranje aplikacije sa Play-a (`components/AppUpdatePrompt.tsx`). Play-ov
     ekran (preuzimanje, obavezno ažuriranje) je na jeziku sistema — ovo je naša traka. */
  appUpdate: {
    offerTitle: "Stigla je nova verzija",
    offerBody: "Preuzima se u pozadini dok igraš; restart traje par sekundi.",
    update: "Ažuriraj",
    notNow: "Ne sada",
    readyTitle: "Nova verzija je spremna",
    readyBody: "Restartuj aplikaciju da je uključiš.",
    restart: "Restartuj",
  },
  /* Obavještenja (PRD §51). Tekst SAMIH notifikacija živi na serveru
     (`apps/server/src/push/messages.ts`), jer se šalje dok aplikacija ne radi. */
  push: {
    host: {
      title: "Javi mi kad neko pokuca",
      body: "Ako izađeš iz aplikacije dok čekaš, javićemo ti čim neko zatraži mjesto za tvojim stolom.",
    },
    guest: {
      title: "Javi mi kad me primi",
      body: "Možeš izaći iz aplikacije — javićemo ti kad host odobri ulazak.",
    },
    waiting: {
      title: "Javi mi kad partija počne",
      body: "Možeš izaći iz aplikacije — javićemo ti kad host podijeli karte.",
    },
    friends: {
      title: "Javi mi kad me neko doda ili pozove",
      body: "Zahtjev za prijateljstvo i poziv na partiju stižu i kad aplikacija nije otvorena.",
    },
    /* SPEC_PUSH_V2 A1: kraj partije. Kaže SVE što stiže, i podsjetnike. */
    match_end: {
      title: "Revanš kad tebi odgovara?",
      body: "Javićemo ti kad je vrijeme za novu partiju — rijetko, otprilike jednom u par dana. Pozivi prijatelja stižu odmah.",
    },
    /* A/B od 1.5.2: list sa razlogom prije sistemskog dijaloga (`PushSoftAsk`). */
    soft: {
      title: "Revanš kad tebi odgovara?",
      body: "Javićemo ti kad je vrijeme za novu partiju — rijetko, otprilike jednom u par dana. Pozivi prijatelja stižu odmah.",
      note: "Gasi se u Postavkama, kad god hoćeš.",
      enable: "Da, javi mi",
      notNow: "Ne sada",
    },
    /* SPEC_PUSH_V2 A4: početna, od drugog dana otvaranja. */
    /* Isto obećanje kao kraj partije (1.5.2): većina igra brzu partiju bez prijatelja. */
    home_return: {
      title: "Revanš kad tebi odgovara?",
      body: "Javićemo ti kad je vrijeme za novu partiju — rijetko, otprilike jednom u par dana. Pozivi prijatelja stižu odmah.",
    },
    /* Propušten poziv — ponuda unutar lista „Poziv je istekao". */
    /* Sedmična Raub liga: poslije upisa ili prijave (AC-47). */
    league: {
      title: "Javi mi rezultate lige",
      body: "Obavijestićemo te kad liga počne i kad se objavi konačna tabela.",
    },
    invite_missed: {
      title: "Javi mi sljedeći put",
      body: "Uz obavještenja poziv stiže odmah, i kad aplikacija nije otvorena.",
    },
    missedTitle: "Poziv je istekao",
    missedBody: "Stigao ti je poziv na partiju dok aplikacija nije bila otvorena, a u međuvremenu je istekao.",
    enable: "Uključi obavještenja",
    notNow: "Ne sada",
    channelName: "Sto i pozivi",
    channelDescription: "Neko kuca na tvoj sto, ulazak je odobren, partija počinje, prijatelj te zove.",
    friendsChannelName: "Prijatelji",
    friendsChannelDescription: "Zahtjevi za prijateljstvo.",
    toggleOn: "Isključi obavještenja o stolu",
    toggleOff: "Uključi obavještenja o stolu",
    stateOn: "Obavještenja o stolu uključena",
    stateOff: "Obavještenja o stolu isključena",
    remindersChannelName: "Podsjetnici",
    remindersChannelDescription: "Ponekad, kad dugo ne svratiš: revanš, nova igra.",
    /* SPEC_PUSH_V2 A3: red „Obavještenja" u Postavkama. */
    settings: {
      title: "Obavještenja",
      table: "Sto i prijatelji",
      reminders: "Podsjetnici",
      on: "Uključena",
      off: "Isključena",
      offAtPhone: "Isključena u podešavanjima telefona",
      turnOn: "Uključi",
      turnOff: "Isključi",
      openSettings: "Otvori podešavanja",
    },
  },
  /* Donja navigacija (SPEC_IDENTITET §4). */
  nav: {
    label: "Glavna navigacija",
    play: "Igraj",
    friends: "Prijatelji",
    profile: "Profil",
    /** Broj zahtjeva na tabu Prijatelji, za čitač ekrana. */
    requests: (n: number) => `${n} ${pluralForm(n, "zahtjev", "zahtjeva", "zahtjeva")}`,
  },
  /* Profil (SPEC_IDENTITET §6.1, §6.2). */
  profile: {
    title: "Profil",
    completed: (n: number) =>
      `${n} ${pluralForm(n, "završena partija", "završene partije", "završenih partija")}`,
    guestCompleted: (n: number) =>
      `Gost · ${n} ${pluralForm(n, "završena partija", "završene partije", "završenih partija")}`,
    /** Gost bez upisanog imena — slovo i nadimak ne smiju ostati prazni. */
    guestNoName: "Gost",
    register: "Registruj se",
    login: "Prijavi se",
    loading: "Učitavam profil",
    countError: "Broj partija se nije učitao.",
    retry: "Pokušaj ponovo",
    // Moj profil (P1–P8)
    nicknameRow: "Nadimak",
    avatarRow: "Avatar",
    change: "Promijeni",
    lockedUntil: (date: string) => `Opet od ${date}`,
    settings: "Postavke",
    logout: "Odjavi se",
    // Profil v0.3 (A1/A2)
    guestTag: "Gost",
    matches: (n: number) => `${n} ${pluralForm(n, "partija", "partije", "partija")}`,
    editIdentity: "Promijeni nadimak i avatar",
    editName: "Promijeni ime",
    identityTitle: "Nadimak i avatar",
    statMatches: (n: number) => pluralForm(n, "partija", "partije", "partija"),
    statMost: "najviše igraš",
    statFriends: (n: number) => pluralForm(n, "prijatelj", "prijatelja", "prijatelja"),
    saveTitle: "Sačuvaj profil",
    saveBody: "Rezultati, nadimak i prijatelji ostaju i na drugom telefonu.",
    saveCta: "Napravi nalog",
    haveAccount: "Već imaš nalog?",
    loadError: "Profil se nije učitao.",
    loadErrorBody: "Provjeri internet vezu i pokušaj ponovo.",
    avatarSaveFailed: "Avatar nije sačuvan. Ostaje stari.",
    changeNicknameTitle: "Promijeni nadimak",
    changeNicknameNote: "Poslije promjene, sljedeća je moguća za 30 dana.",
    save: "Sačuvaj",
    changeAvatarTitle: "Promijeni avatar",
    // O1
    logoutTitle: "Odjaviti se?",
    logoutBody:
      "Na ovom uređaju igraćeš kao gost dok se ponovo ne prijaviš. Nalog i rezultati ostaju sačuvani.",
    saveStatsPerk: "Statistika ostaje sačuvana",
  },
  /* Statistika igrača (SPEC_STATISTIKA v0.2 S1–S6). */
  stats: {
    title: "Statistika",
    titleOne: (game: string) => `Statistika · ${game}`,
    pickGame: "Izaberi igru",
    wins: "pobjeda",
    ofTotal: (won: number, finished: number) => `${won} od ${finished}`,
    winsLabel: (n: number) => pluralForm(n, "pobjeda", "pobjede", "pobjeda"),
    winsLosses: (won: number, lost: number) =>
      `${won} ${pluralForm(won, "pobjeda", "pobjede", "pobjeda")} · ${lost} ${pluralForm(lost, "poraz", "poraza", "poraza")}`,
    table: (n: number) => `Za stolom od ${n} pobjeđuje 1 od ${n}`,
    streak: (now: number, best: number) => `Niz ${now} · najduži ${best}`,
    completes: (pct: number) => `Završava ${pct} %`,
    percentFrom: "Procenat od 5 partija",
    since: (date: string) => `Broji se od ${date}`,
    how: "Kako se broji",
    empty: "Još nema partija. Odigraj jednu do kraja i ovdje će stajati tvoje pobjede.",
    play: (game: string) => `Igraj ${game}`,
    loadError: "Statistika se nije učitala. Provjeri vezu.",
    retry: "Pokušaj ponovo",
    loading: "Statistika se učitava",
    /** S2: druga linija reda igre. */
    myGame: (matches: number, pct: number | null) =>
      `${matches} ${pluralForm(matches, "partija", "partije", "partija")}${pct === null ? "" : ` · ${pct} % pobjeda`}`,
    /** S6 */
    howTitle: "Kako se broji",
    howRules: [
      "Broji se svaka partija odigrana do kraja.",
      "Ako izađeš prije kraja, ili većinu poteza umjesto tebe odigra sat, partija se broji kao napuštena.",
      "Ako drugi igrač ode, tebi se ne broji ništa.",
      "Statistiku vide tvoji prijatelji i igrači za privatnim stolom. Možeš je sakriti u Postavkama.",
    ],
    howOk: "Razumijem",
    /** v0.3: Postavke → prekidač. */
    visibleTitle: "Statistiku vide prijatelji i igrači za privatnim stolom",
    visibleSub: "Kad je isključeno, tvoju statistiku vidiš samo ti.",
    visibleError: "Izmjena nije sačuvana. Pokušaj ponovo.",
    visibleOn: "Uključeno",
    turnOn: "Uključi",
    turnOff: "Isključi",
    /** S3: red na kraju partije. */
    endWin: (won: number) => `Pobjeda ${won}`,
    endStreak: (won: number, streak: number) => `Pobjeda ${won} · niz ${streak}`,
    endRecord: (streak: number) => `Novi rekord: ${streak} zaredom`,
    endLoss: (match: number, pct: number | null) => `Partija ${match}${pct === null ? "" : ` · ${pct} % pobjeda`}`,
  },
  /* Nalog: registracija, prijava, nadimak, avatar (SPEC_IDENTITET tok a/b, §6.3, §6.4). */
  account: {
    back: "Nazad",
    step: (n: number) => `Korak ${n} od 3`,
    cancel: "Odustani",
    close: "Zatvori",
    // A3 / B2
    registerSheetTitle: "Registruj se",
    registerSheetNote: "Partije odigrane kao gost prelaze na nalog.",
    loginSheetTitle: "Prijavi se",
    withGoogle: "Nastavi s Googleom",
    withEmail: "Nastavi s e-mailom",
    // A4 / R5
    registerTitle: "Registruj se e-mailom",
    email: "E-mail",
    password: "Lozinka",
    passwordHint: "Najmanje 8 znakova.",
    showPassword: "Prikaži lozinku",
    hidePassword: "Sakrij lozinku",
    createAccount: "Napravi nalog",
    /* Nalog (i e-mail) nastaje prije A5 — osnov za čuvanje je od tog trenutka jasan. */
    privacyBefore: "Pravljenjem naloga prihvataš ",
    privacyLink: "politiku privatnosti",
    privacyAfter: ".",
    haveAccount: "Već imaš nalog?",
    noAccount: "Nemaš nalog?",
    invalidEmail: "Ovo ne liči na e-mail adresu.",
    weakPassword: "Prekratka je. Najmanje 8 znakova.",
    // R1 / R4 / R7
    loginTitle: "Prijavi se e-mailom",
    forgotPassword: "Zaboravljena lozinka?",
    wrongCredentials: "E-mail ili lozinka nisu tačni.",
    // R2 / R3
    resetTitle: "Zaboravljena lozinka",
    resetBody: "Upiši e-mail naloga. Poslaćemo ti link za novu lozinku.",
    sendLink: "Pošalji link",
    checkEmailTitle: "Provjeri e-mail",
    resetSent: (email: string) => `Ako ${email} ima nalog, stići će link za novu lozinku.`,
    spamHint: "Nema ga? Pogledaj i u neželjenoj pošti.",
    sendAgain: "Pošalji ponovo",
    sendAgainIn: (s: number) => `Pošalji ponovo (${s} s)`,
    backToLogin: "Nazad na prijavu",
    // B4 / R6
    accountExistsTitle: "Ovaj nalog već postoji",
    emailExistsTitle: "Ovaj e-mail već ima nalog",
    dataLoss: (lost: string) =>
      `Ako se prijaviš, gubiš rezultate odigrane kao gost na ovom uređaju: ${lost}.`,
    // A5 / K1–K7
    nicknameTitle: "Izaberi nadimak",
    nicknameSub: "Pod ovim imenom te vide za stolom.",
    nicknameLabel: "Nadimak",
    nicknameRules: "3–16 znakova: slova, brojevi, _ i tačka. Bez razmaka.",
    checking: "Provjeravam…",
    free: "Slobodan je.",
    taken: "Zauzet je. Možda neki od ovih:",
    tooShort: "Prekratak je. Najmanje 3 znaka.",
    space: "Razmak nije dozvoljen.",
    badChar: (c: string) => `Znak ${c} nije dozvoljen.`,
    blocked: "Ovaj nadimak nije dozvoljen. Izaberi drugi.",
    fromGuestSpace: "Razmak iz imena smo zamijenili donjom crtom.",
    fromGuestCyrillic: "Ime smo prepisali latinicom.",
    terms: "Prihvatam uslove korišćenja",
    termsLink: "uslove korišćenja",
    next: "Dalje",
    // A6
    avatarTitle: "Izaberi avatar",
    avatarSub: "Vidi se za stolom, pored nadimka.",
    // Pristupačan naziv crteža. `satisfies`: novi avatar u PROFILE_AVATARS bez
    // naziva ovdje ne prolazi typecheck.
    avatarNames: {
      lisica: "Lisica",
      sova: "Sova",
      jez: "Jež",
      medvjed: "Medvjed",
      zec: "Zec",
      macka: "Mačka",
      jelen: "Jelen",
      pijetao: "Pijetao",
      zaba: "Žaba",
      ovan: "Ovan",
    } satisfies Record<ProfileAvatar, string>,
    done: "Gotovo",
    // A7 / A8
    verifyTitle: "Provjeri e-mail",
    verifySent: (email: string) => `Poslali smo ti link na ${email}. Dodirni ga da potvrdiš e-mail.`,
    ok: "U redu",
    unverified: "E-mail nije potvrđen.",
    // zajedničko
    genericError: "Nešto nije uspjelo. Pokušaj ponovo.",
    networkError: "Nema veze. Provjeri internet i pokušaj ponovo.",
    tooMany: "Previše pokušaja. Sačekaj malo pa pokušaj ponovo.",
  },
  /* Brisanje naloga — tok c (SPEC_IDENTITET C1–C6). */
  deleteAccount: {
    entry: "Obriši nalog",
    title: "Obriši nalog",
    whatGoes: "Brisanjem nestaje:",
    nicknameAndAvatar: (nickname: string) => `Nadimak ${nickname} i avatar`,
    results: (n: number) =>
      `${n} ${pluralForm(n, "završena partija", "završene partije", "završenih partija")} i svi rezultati`,
    signInEverywhere: "Prijava na svim uređajima",
    irreversible: "Ovo se ne može vratiti.",
    keepPlaying: "Igrati možeš i dalje, kao gost.",
    continue: "Nastavi",
    verifyTitle: "Potvrdi da si to ti",
    verifyPassword: (email: string) => `Upiši lozinku za ${email}.`,
    verifyGoogle: "Prijavi se ponovo istim Google nalogom.",
    wrongPassword: "Lozinka nije tačna.",
    confirm: "Potvrdi",
    finalTitle: "Obrisati nalog zauvijek?",
    finalBody: "Nalog i rezultati brišu se odmah i ne mogu se vratiti.",
    doneTitle: "Nalog je obrisan",
    doneBody: "Hvala na partijama. Igrati možeš i dalje, kao gost.",
    backHome: "Nazad na početnu",
  },
  /* Tuđi profil i kartica igrača bez naloga (T1–T5). */
  otherProfile: {
    open: (name: string) => `Profil igrača ${name}`,
    title: "Profil igrača",
    close: "Zatvori",
    loadError: "Profil se nije učitao.",
    // §6.9 Blokiraj i prijavi
    blockOrReport: "Blokiraj ili prijavi",
    block: "Blokiraj",
    report: "Prijavi nadimak ili ponašanje",
    blockConfirm: (name: string) => `Blokirati ${name}?`,
    blockBody:
      "Više vam se neće slati zahtjevi ni pozivi, a prijateljstvo se prekida. Neće dobiti obavještenje.",
    blocked: "Blokiran",
    unblock: "Odblokiraj",
    reportTitle: (name: string) => `Prijavi ${name}`,
    reasons: {
      nickname: "Uvredljiv nadimak",
      impersonation: "Lažno predstavljanje",
      harassment: "Uznemiravanje",
      other: "Drugo",
    },
    sendReport: "Pošalji prijavu",
    reportThanks: "Hvala. Pogledaćemo prijavu.",
    // F2–F6
    addFriend: "Dodaj za prijatelja",
    requestSent: "Zahtjev je poslat",
    withdraw: "Povuci zahtjev",
    wantsFriend: "Želi da budete prijatelji",
    acceptRequest: "Prihvati zahtjev",
    decline: "Odbij",
    areFriends: "Prijatelji ste",
    inviteToGame: "Pozovi na partiju",
    removeFriend: "Ukloni iz prijatelja",
    removeConfirm: (name: string) => `Ukloniti ${name} iz prijatelja?`,
    removeBody: "Neće dobiti obavještenje. Kasnije možeš ponovo poslati zahtjev.",
    remove: "Ukloni",
  },
  /* Pozivi na partiju — tok e (SPEC_IDENTITET E1–E5, F7). */
  invite: {
    open: "Pozovi",
    title: "Pozovi na partiju",
    options: "Broj igrača · igra se do",
    send: (n: number) => `Pošalji poziv (${n})`,
    fromRoom: "Pozovi iz prijatelja",
    // F5/F6 (tabla P1): „Pozovi iz prijatelja" bez prijatelja nikad ne vodi u prazno.
    linkInstead: "Pošalji pozivnicu linkom",
    emptyLink: "Do tada im pošalji link.",
    close: "Zatvori",
    pending: "Poziv poslat · čeka se odgovor",
    incomingTitle: (name: string) => `${name} te zove na partiju`,
    /** Isti red kao push poziva — tekst je u `shared-types` (PK-B2). */
    incomingBody: (game: GameId, players: number, target: number) => inviteSummary(game, players, target),
    join: "Pridruži se",
    notNow: "Ne sada",
    expiredTitle: "Poziv više ne važi",
    expiredBody: "Partija je već počela ili je soba zatvorena.",
    ok: "U redu",
  },
  /* Prijatelji (SPEC_IDENTITET §6.6). */
  friends: {
    title: "Prijatelji",
    guestTitle: "Prijatelji su za igrače s nalogom",
    guestBody: "Napravi nalog, dodaj svoje društvo i zovi ih na partiju jednim dodirom.",
    // D1
    emptyTitle: "Još nemaš prijatelja",
    emptyBody: "Dodaj ih po nadimku, ili dodirni igrača za stolom pa Dodaj za prijatelja.",
    addFriend: "Dodaj prijatelja",
    add: "Dodaj",
    // D4 / lista
    requestsTitle: (n: number) => `Zahtjevi za prijateljstvo (${n})`,
    listTitle: (n: number) => `Prijatelji (${n})`,
    accept: "Prihvati",
    decline: "Odbij",
    // D5
    accepted: (name: string) => `${name} je sada tvoj prijatelj.`,
    // D2 / D3
    addTitle: "Dodaj prijatelja",
    addSub: "Upiši nadimak igrača. Dobiće zahtjev i odlučiti da li prihvata.",
    searchLabel: "Nadimak",
    minChars: "Najmanje 3 slova.",
    searching: "Tražim…",
    noResults: "Nema igrača s tim nadimkom.",
    sent: "Zahtjev poslat",
    already: "Već ste prijatelji",
    // F8 / F9
    loading: "Učitavam prijatelje",
    loadError: "Prijatelji se nisu učitali.",
    loadErrorBody: "Provjeri internet vezu i pokušaj ponovo.",
    // SPEC_PRIJATELJI_SA_STOLA F3 / F2 (R14)
    emptyHint: "Na kraju partije dodaj igrače sa slikom. Ako znaš nečiji nadimak, nađi ga ovdje.",
    emptyRecentBody: "Ovo su igrači sa kojima si nedavno igrao. Dodaj ih, pa ih zovi na partiju.",
    searchByNickname: "Traži po nadimku",
    recentTitle: "Nedavno za stolom",
    recentWhen: (game: GameId, at: number, now: number = Date.now()) => `${GAME_NAME[game]} · ${daysAgo(at, now)}`,
    // R5a — gost bez nadimka
    guestNoNickTitle: "Dodaj društvo sa kojim igraš",
    guestNoNickBody: "Izaberi nadimak. Ljudi sa kojima igraš moći će te dodati, a ti njih. Nalog ti ne treba.",
    pickNickname: "Izaberi nadimak",
    /** Ime za stolom postaje nadimak jednim dodirom (odluka 11.12.2026). */
    guestNameBody: (name: string) =>
      `Ljudi sa kojima igraš moći će te naći i dodati kao ${name}, a ti njih. Nalog ti ne treba.`,
    makeNickname: "Uključi prijatelje",
    haveAccount: "Imam nalog · Prijavi se",
    // R7 — traka „Sačuvaj profil"
    saveStripTitle: "Prijatelji su samo na ovom telefonu",
    saveStripBody: "Sačuvaj profil da ih ne izgubiš ako promijeniš telefon.",
    saveStripCta: "Sačuvaj profil",
    saveStripLater: "Ne sada",
    /** Ista traka na praznom tabu Prijatelji (gost bez prijatelja). */
    saveStripEmptyTitle: "Napravi nalog",
    saveStripEmptyBody: "Da te prijatelji nađu i kad promijeniš telefon.",
    // Prazan tab Prijatelji — poziv linkom (pregled vlasnika 11.12.2026)
    emptyInviteBody: "Pozovi društvo linkom ili ih dodaj na kraju partije.",
    inviteCta: "Pozovi prijatelja",
    inviteCopied: "Link je kopiran",
    inviteTitle: "Kartaonica",
    inviteText: (link: string) => `Igraj karte sa mnom na Kartaonici 🃏 ${link}`,
    // R3 — radnja u rezultatu na kraju partije (V1–V5)
    offer: {
      add: "Dodaj",
      sent: "Poslato",
      accept: "Prihvati",
      friend: "Prijatelj",
      wantsYou: "želi da budete prijatelji",
      notSent: "Nije poslato",
      addLabel: (name: string) => `Dodaj igrača ${name} za prijatelja`,
      acceptLabel: (name: string) => `Prihvati zahtjev igrača ${name}`,
      sentToast: (name: string) => `${name} će dobiti zahtjev`,
      claimedToast: (nickname: string, name: string) => `Sad si ${nickname}. ${name} dobija zahtjev.`,
      acceptedToast: (name: string) => `${name} je sada tvoj prijatelj.`,
    },
    // R4a / R4b — nadimak iz „Dodaj" (i R5a bez reda „Da te … prepozna")
    nick: {
      title: "Izaberi nadimak",
      recognize: (name: string) => `Da te ${name} prepozna kad dobije zahtjev.`,
      hint: "Ovo ime vide drugi za stolom i u prijateljima.",
      send: "Pošalji zahtjev",
      save: "Sačuvaj nadimak",
      noAccount: "Nalog ti ne treba. Možeš ga napraviti kasnije.",
      close: "Zatvori",
      saved: (nickname: string) => `Sad si ${nickname}.`,
    },
    // R8 — gost briše profil
    deleteProfile: "Obriši profil",
    deleteTitle: "Obrisati profil?",
    deleteBody: (nickname: string, friends: number) =>
      `Nestaju nadimak ${nickname}, slika${friends > 0 ? ` i ${friends} ${pluralForm(friends, "prijatelj", "prijatelja", "prijatelja")}` : ""}. Nastavljaš kao gost, sa imenom za stolom.`,
    deleteNote: "Nadimak ostaje zauzet 30 dana, pa ga može uzeti neko drugi.",
    deleteCancel: "Odustani",
    deleteError: "Profil nije obrisan. Pokušaj ponovo.",
    guestProfileLine: "Profil bez naloga · samo na ovom telefonu",
  },
  /* „Pošalji pozivnicu" (QA P1) — tabla „Pozivnica — tekstovi", share.msg.a. */
  adminSignups: {
    title: "Prijave",
    filter: { all: "Sve", games: "Igre", ios: "iOS aplikacija" },
    source: { landing: "dolazak", match_end: "kraj partije" },
    tokenLabel: "Admin token",
    open: "Prikaži prijave",
    opening: "Otvaram…",
    refresh: "Osvježi",
    download: "Preuzmi CSV",
    wrongToken: "Token nije prihvaćen.",
    network: "Server se ne javlja. Pokušaj ponovo.",
    empty: "Još nema prijava.",
    addresses: (n: number) => `${n} ${pluralForm(n, "adresa", "adrese", "adresa")}`,
    note: "Jedna prijava sa početne važi za sve najavljene igre, pa spisak igara ne pokazuje interes po igri.",
  },

  share: {
    title: (game: GameId) => `Pozivnica za ${GAME_NAME[game]}`,
    msg: (game: GameId, host: string, players: number, missing: number, link: string) =>
      `${host} te zove na partiju ${GAME_GENITIVE[game]} 🃏 Igramo ${lineupPhrase(game, players)}, ${missingPhrase(
        missing,
      )}. Ništa ne instaliraš, samo otvori: ${link}`,
  },
  /**
   * SPEC_NIZ_POBJEDA: niz od tri kao izazov. Bez glagola u rodu („uspio") —
   * tekst je isti za svakoga, i ne govori ko je sjedio za stolom.
   */
  streak: {
    cta: "Izazovi prijatelje",
    copied: "Link je kopiran",
    shareTitle: (game: GameId) => `Tri pobjede zaredom u ${GAME_LOCATIVE[game]}`,
    shareText: (game: GameId, link: string) =>
      `Tri pobjede zaredom u ${GAME_LOCATIVE[game]} na Kartaonici! Možeš li i ti? 🃏 ${link}`,
  },
  /** Prelaz prije oglasa poslije partije (IN-01) — changelog 292. */
  adTransition: {
    title: "Kratak oglas…",
    sub: "Igra se nastavlja kad ga zatvoriš",
  },
} as const;

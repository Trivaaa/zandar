import type { GameId } from "./poker";
import type { RaubAnalyticsEvents, RaubMatchTelemetry, RaubEndTelemetry, RaubScoreSource } from "./raubAnalytics";
export * from "./raubAnalytics";
// Tipovi dijeljeni između web, server i game-core

// ====================================================
// CARDS
// ====================================================

/**
 * Znak karte. 4 standardna znaka iz špila.
 */
export type Suit = "clubs" | "diamonds" | "hearts" | "spades";

/**
 * Rang karte. A (kec), 2-10, J (žandar), Q (kraljica), K (kralj).
 */
export type Rank =
  | "A"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "J"
  | "Q"
  | "K";

/**
 * Jedna karta iz špila.
 * id je jedinstven kroz cio špil, format "{suit}-{rank}", npr. "clubs-2", "hearts-A".
 */
export type Card = {
  id: string;
  suit: Suit;
  rank: Rank;
};

// ====================================================
// PLAYER
// ====================================================

/**
 * Status konekcije igrača.
 */
export type ConnectionStatus = "connected" | "reconnecting" | "abandoned";

/**
 * Javni prikaz igrača (bez internih polja kao što su consecutiveAutoPlays).
 */
export type PublicPlayer = {
  id: string;
  displayName: string;
  seatIndex: number;
  isHost: boolean;
  teamId?: number;
  connectionStatus: "connected" | "reconnecting" | "abandoned";
  /**
   * Avatar naloga (SPEC_IDENTITET §6.8). `null` za SVAKOG igrača bez naloga —
   * gost i bot izgledaju potpuno isto (G3, HARD RULE 3). Server ga uvijek
   * šalje; opciono je jer stariji server (i dev pregledi) ga nemaju —
   * `undefined` se čita kao `null`.
   */
  avatar?: ProfileAvatar | null;
  /** Javni ID za tuđi profil (ključ nadimka). `null` za gosta i bota, isto. */
  profileId?: string | null;
  /** Namjerno napustio sto (vidi `Player.left`). Šalje se samo kad je `true`. */
  left?: boolean;
};

/**
 * Igrač u partiji.
 * U 4P modu, teamId je 0 ili 1 (sjedista 0+2 su tim A, 1+3 su tim B).
 * U 2P i 3P modu, teamId je undefined.
 *
 * isBot i botProfile su SAMO server-side — nikad se ne šalju klijentu (vidi PublicPlayer).
 */
export type Player = {
  /** Server-only telemetry request provenance; never public. */
  playRequestId?: string;
  startScoreSource?: RaubScoreSource;
  id: string;
  displayName: string;
  seatIndex: number;
  teamId?: number;
  connectionStatus: ConnectionStatus;
  isHost: boolean;
  consecutiveAutoPlays: number;
  isBot?: boolean;
  botProfile?: BotProfile;
  /**
   * Analitika (docs/analytics.md): PostHog distinctId čovjeka. SAMO server-side,
   * kao i `isBot` — `PublicPlayer` je whitelist pa ne stiže do klijenta.
   * Opciono: botovi ga nemaju, a stari perzistirani snapshot-i ni ljudi.
   */
  guestId?: string;
  /** Odakle čovjek igra — parametar analitike. SAMO server-side. */
  platform?: AnalyticsPlatform;
  /**
   * Firebase UID čovjeka (gost = anonimni nalog), iz PROVJERENOG ID tokena.
   * SAMO server-side, kao i `guestId`. Opciono: botovi ga nemaju, a ni ljudi sa
   * starih klijenata koji ne šalju token, ni stari perzistirani snapshot-i.
   */
  uid?: string;
  /**
   * Nalog sa nadimkom (SPEC_IDENTITET §6.8): avatar i javni ID profila. Javni
   * su (idu u `PublicPlayer`), ali ih postavlja SAMO server iz profila, i
   * NIKAD botu. Opciono: gosti ih nemaju, a ni stari snapshot-i.
   */
  avatar?: ProfileAvatar;
  profileId?: string;
  /**
   * Igrač je potvrdio „Napusti partiju" (QA B1). Uz `connectionStatus:
   * "reconnecting"` — razlikuje namjeran izlazak od pukle veze, pa sto kaže
   * „više nije za stolom". Briše se kad se vrati. Opciono: stari snapshoti.
   */
  left?: boolean;
};

// ====================================================
// BOT TYPES (PRD §42.2)
// ====================================================

export type BotSkillTier = 1 | 2 | 3;

export type BotIdentity = {
  displayName: string;
  avatar: string;
  gender: "m" | "f" | "neutral";
};

/**
 * Profil bota: identitet, tier vještine i ponašanje tokom partije.
 * SAMO server-side — nikad se ne šalje klijentu.
 */
/** Raspon kašnjenja poteza (ms), iz kojeg se uniformno bira. */
export type BotMoveTimingBand = { minMs: number; maxMs: number };

/**
 * Kašnjenje bot poteza po situaciji (§41.1):
 * - firstMove: prvi potez nakon svakog dijeljenja (pune ruke) — botu treba malo da "sagleda" sto.
 * - normal: svaki ostali potez.
 * - lastCard: kad botu ostane samo jedna karta — odluka je trivijalna, igra brzo.
 */
export type BotMoveTiming = {
  firstMove: BotMoveTimingBand;
  normal: BotMoveTimingBand;
  lastCard: BotMoveTimingBand;
};

export type BotProfile = {
  identity: BotIdentity;
  tier: BotSkillTier;
  timing: BotMoveTiming;
  reactionProbability: number;
  personaId?: string;
};

// ====================================================
// GAME PHASES
// ====================================================

/**
 * Faza partije. State machine prolazi kroz ove faze.
 */
export type GamePhase =
  | "waiting"
  | "lobby_with_pending"
  | "dealing"
  | "playing"
  | "paused_for_reconnect"
  | "abandon_vote"
  | "scoring"
  | "hand_finished"
  | "match_finished"
  | "abandoned";

// ====================================================
// REACTIONS
// ====================================================

/**
 * 8 fiksnih reakcija koje igrači mogu slati tokom partije.
 */
export type ReactionType =
  | "laugh"
  | "wow"
  | "fire"
  | "clap"
  | "cry"
  | "angry"
  | "thinking"
  | "respect";

/**
 * Jedna reakcija koju je igrač poslao.
 */
export type ReactionEvent = {
  reactionId: string;
  playerId: string;
  type: ReactionType;
  timestamp: number;
};

// ====================================================
// JOIN REQUESTS
// ====================================================

/**
 * Zahtjev za ulazak u sobu (čeka host approval).
 * Istice nakon 2 minute ako host ne reaguje.
 */
export type JoinRequest = {
  requestId: string;
  displayName: string;
  requestedAt: number;
  expiresAt: number;
};

// ====================================================
// MOVE HISTORY
// ====================================================

/**
 * Jedan zapis u istoriji poteza partije.
 * Koristi se za game log i rekonstrukciju state-a.
 * capturedCards je prazan niz ako je trail (karta ostala na stolu).
 */
export type MoveHistoryItem = {
  moveId: string;
  handNumber: number;
  playerId: string;
  playedCard: Card;
  capturedCards: Card[];
  isAutoPlay: boolean;
  timestamp: number;
};

// ====================================================
// SCORING
// ====================================================

/**
 * Bodovi za jednu ruku.
 * pointsByPile mapira playerId (u 2P/3P) ili "team-N" (u 4P) na poene.
 * Ukupno može biti najviše 5 poena po ruci.
 */
export type HandScore = {
  handNumber: number;
  pointsByPile: Record<string, number>;
  breakdown: {
    mostCards?: {
      winnerPileId?: string;
      cardCountByPile: Record<string, number>;
      points: 2;
    };
    mostClubs?: {
      winnerPileId?: string;
      clubCountByPile: Record<string, number>;
      points: 1;
    };
    twoOfClubs?: {
      winnerPileId?: string;
      points: 1;
    };
    tenOfDiamonds?: {
      winnerPileId?: string;
      points: 1;
    };
  };
};

// ====================================================
// RULES CONFIGURATION
// ====================================================

/**
 * Sta se desi sa J koji izadje medju pocetne 4 karte na stolu.
 */
export type JackOnInitialBehavior =
  | "award_to_dealer"
  | "award_to_cutter"
  | "replace_without_award"
  | "allow_on_table";

/**
 * Vrijednost asa pri hvatanju.
 * MVP default: 1 (fiksno).
 */
export type AceValue = 1 | 11 | "player_choice";

/**
 * Konfiguracija pravila za jednu partiju.
 * Sve varijante Zandara se opisuju kombinacijom ovih opcija.
 */
export type RulesConfig = {
  targetScore: number;
  playerCount: 2 | 3 | 4;
  initialTableCards: number;
  cardsPerDeal: number;
  jackOnInitialTableBehavior: JackOnInitialBehavior;
  aceValue: AceValue;
  allowMultipleDisjointCaptures: boolean;
  forceCapture: boolean;
  teamPlay: boolean;
  turnTimeoutSeconds: number;
  reconnectGracePeriodSeconds: number;
  pauseMaxDurationSeconds: number;
  consecutiveAutoPlaysForAbandon: number;
};
// ====================================================
// ABANDON VOTE
// ====================================================

/**
 * Glas u abandon vote-u kada se neko ne vrati u partiju.
 */
export type AbandonVote = "wait" | "end";

// ====================================================
// GAME STATE (authoritative server state)
// ====================================================

/**
 * Kompletan state partije. Server ga čuva i mijenja kroz poteze.
 * Klijent nikada ne dobija ovaj objekat direktno — samo filtriranu verziju.
 *
 * Napomene o ključevima:
 * - U 2P i 3P modu, hands/captured/matchScore koriste playerId kao ključ.
 * - U 4P modu, captured/matchScore koriste "team-0" ili "team-1" kao ključ.
 *   hands i dalje koriste playerId (svaki igrač ima svoju ruku).
 */
export type GameState = {
  roomId: string;
  matchId: string;
  phase: GamePhase;
  players: Player[];
  pendingJoinRequests: JoinRequest[];
  reactions: ReactionEvent[];
  dealerPlayerId: string;
  currentPlayerId: string;
  deck: Card[];
  table: Card[];
  hands: Record<string, Card[]>;
  captured: Record<string, Card[]>;
  lastCapturePlayerId?: string;
  handNumber: number;
  handScores: HandScore[];
  matchScore: Record<string, number>;
  targetScore: number;
  moveHistory: MoveHistoryItem[];
  rulesConfig: RulesConfig;
  stateVersion: number;
  /** Kad je trenutna faza prekida počela (pauza ili glasanje). */
  pauseStartedAt?: number;
  /**
   * Apsolutni rok trenutne faze prekida (epoch ms): kraj pauze ili kraj
   * glasanja. Apsolutan, ne trajanje, jer se pauza produžava ("Sačekaj još",
   * glas "Čekaj") pa jedno trajanje ne bi opisalo sve slučajeve.
   *
   * Opciono: stari perzistirani snapshot-i ga nemaju i hidriraju se kao soba
   * bez pauze.
   */
  pauseEndsAt?: number;
  abandonVotes?: Record<string, AbandonVote>;
};
// ====================================================
// CAPTURE & MOVES
// ====================================================

/**
 * Razlog zasto je odredjena capture opcija validna.
 */
export type CaptureReason = "rank_match" | "sum_match" | "jack_clear";

/**
 * Jedna validna opcija za hvatanje karata sa stola.
 * Ako odigrana karta ima vise opcija, igrac bira jednu.
 */
export type CaptureOption = {
  optionId: string;
  cardIds: string[];
  reason: CaptureReason;
};

/**
 * Reprezentuje sta igrac moze da uradi sa odredjenom kartom iz ruke.
 * Ako captureOptions je prazan, jedina opcija je trail.
 */
export type PossibleMove = {
  playedCardId: string;
  type: "capture" | "trail";
  captureOptions: CaptureOption[];
};
// ====================================================
// MOVE REQUEST
// ====================================================

/**
 * Zahtjev koji klijent salje serveru za odigravanje karte.
 * Server validira zahtjev kroz applyMove() i broadcast-uje novi state.
 */
export type PlayCardRequest = {
  roomId: string;
  playerId: string;
  cardId: string;
  /** IDs karata sa stola koje igrac zeli da kupi. Prazan niz = trail. */
  selectedCaptureCardIds: string[];
  /** Jedinstveni ID poteza (za idempotency - sprijeci duplikate). */
  clientMoveId: string;
  /** Verzija state-a koju klijent zna. Ako se razlikuje od server-a, potez se odbija. */
  clientKnownStateVersion: number;
};
export type PrivateGameStateView = {
  roomId: string;
  matchId: string;
  phase: GamePhase;
  players: PublicPlayer[];
  table: Card[];
  currentPlayerId: string;
  dealerPlayerId: string;
  deckCount: number;
  handCounts: Record<string, number>;
  capturedCounts: Record<string, number>;
  matchScore: Record<string, number>;
  targetScore: number;
  stateVersion: number;
  handNumber: number;
  handScores: HandScore[];
  /**
   * Stanje ruke u toku (traka rezultata na stolu): karte, trefovi i ko drži malu
   * i veliku. Javno, jer svi vide šta je odneseno. `pointsByPile` je međustanje i
   * ulazi u `matchScore` tek na kraju ruke. Opciono: stariji server ga ne šalje.
   */
  liveHand?: HandScore;
  myPlayerId: string;
  myHand: Card[];
  /** Zadnji odigrani potez — vidi `LastMove`. null na početku ruke. */
  lastMove?: LastMove | null;
  /**
   * Rok trenutne faze prekida (epoch ms) — klijent iz njega crta odbrojavanje
   * pauze/glasanja. Postoji samo u `paused_for_reconnect` i `abandon_vote`.
   */
  pauseEndsAt?: number;
  /**
   * Kad sljedeća ruka kreće sama (epoch ms) — samo na rezultatu ruke za stolom
   * sa bar dva čovjeka; klijent crta brojčanik. Opciono: stariji server ga ne šalje.
   */
  nextHandAt?: number;
  /** Glasovi o prekidu. Javni po dizajnu — modal prikazuje ko je kako glasao. */
  abandonVotes?: Record<string, AbandonVote>;
};

/**
 * Zadnji odigrani potez (javno — odigrana/pokupljene karte su otkrivene).
 * Za vizuelni prikaz "ko je šta odigrao i šta je pokupio" (žandar/capture/trail).
 * Žandar-sweep: playedCard.rank === "J" && capturedCards.length > 0.
 *
 * Oblik je nepromijenjen od kad je bio inline u PrivateGameStateView — imenovan
 * je da ga prezentacijske komponente mogu tipizirati bez indexed-access trika.
 */
export type LastMove = {
  moveId: string;
  playerId: string;
  playedCard: Card;
  capturedCards: Card[];
  isAutoPlay: boolean;
};
// ====================================================
// IGRE „U PLANU?" + PRIJAVE ZA OBAVJEŠTENJE
// ====================================================

/**
 * Buduće igre koje imaju teaser stranicu i prijavu. Runtime vrijednost, ne samo
 * tip: server je koristi za validaciju `POST /api/signups`, web za rute
 * (`generateStaticParams`) — pa ne mogu da se raziđu.
 */
export const UPCOMING_GAME_SLUGS = ["poker", "remi", "bela", "raub", "tablic", "lora"] as const;

export type UpcomingGameSlug = (typeof UPCOMING_GAME_SLUGS)[number];

export function isUpcomingGameSlug(value: unknown): value is UpcomingGameSlug {
  return (
    typeof value === "string" &&
    (UPCOMING_GAME_SLUGS as readonly string[]).includes(value)
  );
}

/**
 * Teme prijave: buduće igre i iOS lista čekanja (SPEC_IOS_LISTA). Odvojeno od
 * `UPCOMING_GAME_SLUGS`, jer taj spisak pravi stranice `/igre/[slug]`.
 */
export const IOS_WAITLIST_TOPIC = "ios-app";
export type SignupTopic = UpcomingGameSlug | typeof IOS_WAITLIST_TOPIC;

export function isSignupTopic(value: unknown): value is SignupTopic {
  return value === IOS_WAITLIST_TOPIC || isUpcomingGameSlug(value);
}

/** Gdje je iOS list prikazan: dolazak na početnu ili kraj prve završene partije. */
export type IosWaitlistPlace = "landing" | "match_end";

export function isIosWaitlistPlace(value: unknown): value is IosWaitlistPlace {
  return value === "landing" || value === "match_end";
}

/**
 * Tekstovi saglasnosti, po id-ju. Prijava upisuje ID, pa se uvijek zna na koji
 * je TAČAN tekst igrač pristao.
 *
 * ⚠ Izmjena teksta = NOVI id. Stari unos ostaje u mapi zauvijek — prijave
 * upisane pod njim moraju i dalje da pokazuju na tekst koji je igrač vidio.
 * Server odbija nepoznat id, pa ustajao klijent ne može da tvrdi saglasnost na
 * tekst koji ne postoji.
 */
export const CONSENT_TEXTS = {
  "signup-consent-2026-09":
    "Pristajem da mi pošaljete obavještenje o ranom pristupu u ovu igru.",
  // Bez kvačice: tekst stoji uz dugme (odluka vlasnika 29.11.2026).
  "ios-app-consent-2026-11":
    "Dodirom na „Javi mi“ pristaješ da ti pošaljemo jedan mejl kad aplikacija izađe.",
} as const;

export type ConsentTextId = keyof typeof CONSENT_TEXTS;

/** Tekst koji forma trenutno prikazuje. */
export const CURRENT_CONSENT_TEXT_ID: ConsentTextId = "signup-consent-2026-09";

/** Tekst iOS lista čekanja. */
export const IOS_CONSENT_TEXT_ID: ConsentTextId = "ios-app-consent-2026-11";

/** Saglasnost važi samo za ono za šta je data: iOS tekst za iOS, ostali za igre. */
export function consentCoversTopic(id: ConsentTextId, topic: SignupTopic): boolean {
  return (id === IOS_CONSENT_TEXT_ID) === (topic === IOS_WAITLIST_TOPIC);
}

export function isConsentTextId(value: unknown): value is ConsentTextId {
  return typeof value === "string" && Object.hasOwn(CONSENT_TEXTS, value);
}

export type SignupRequest = {
  game: SignupTopic;
  email: string;
  consentTextId: ConsentTextId;
  /** Za atribuciju u analitici (PostHog distinctId). Nikad e-adresa. */
  guestId?: string;
  /** Web ili APK — parametar analitike, isti kao na klijentskim događajima. */
  platform?: "web" | "native";
  /** Samo iOS lista: mjesto na kojem je adresa ostavljena. */
  source?: IosWaitlistPlace;
};

/** Najduža adresa koju SMTP dozvoljava (RFC 5321). */
export const MAX_EMAIL_LENGTH = 254;

/**
 * E-adresa za prijavu: `trim` + mala slova, ili `null` ako očigledno nije adresa.
 *
 * Namjerno LABAVO — jedno @, nešto ispred, domen sa tačkom, bez razmaka. Stroži
 * obrazac odbija ispravne adrese (`ime+tag@…`, novi TLD-ovi), a jedina prava
 * provjera je poruka koja stigne. Bez skidanja tačaka i `+tag` dijela: to je
 * Gmail-specifično i tiho bi spojilo dvije različite adrese u jednu prijavu.
 *
 * Dijele ga forma (poruka prije slanja) i server (odluka), pa ne mogu da tvrde
 * različito o istoj adresi.
 */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > MAX_EMAIL_LENGTH) return null;
  if (email.split("").some((ch) => ch.trim() === "")) return null;
  const at = email.indexOf("@");
  if (at < 1 || at !== email.lastIndexOf("@")) return null;
  if (at > 64) return null;
  const labels = email.slice(at + 1).split(".");
  if (labels.length < 2 || labels.some((label) => label.length === 0)) return null;
  return email;
}

/** `created: false` = ista adresa već prijavljena za istu igru (idempotentno). */
export type SignupResponse = { created: boolean };

// ====================================================
// UTISCI („Pošalji utisak" — greška, prijedlog, pohvala)
// ====================================================

export const FEEDBACK_KINDS = ["bug", "idea", "praise"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export function isFeedbackKind(value: unknown): value is FeedbackKind {
  return typeof value === "string" && (FEEDBACK_KINDS as readonly string[]).includes(value);
}

/** Granice koje dijele forma (prije slanja) i server (odluka). */
export const FEEDBACK_LIMITS = {
  textMax: 2000,
  imagesMax: 3,
  /** Po slici, poslije dekodiranja. Klijent je smanjuje mnogo ispod ovoga. */
  imageBytesMax: 1_500_000,
  /** Snimak stanja partije, serijalizovan (JSON). */
  snapshotBytesMax: 16_000,
  /** Poruka kraća od ovoga dobija ponuđene teme (spec C2). */
  topicHintBelow: 20,
} as const;

/**
 * Tema kratke prijave sa stola (spec C2): ide u naslov mejla, npr.
 * „[Kartaonica · Greška · Bela] ne mogu pozvat".
 */
export const FEEDBACK_TOPICS = ["bela", "zvanja", "adut", "prijatelji", "remi", "tablic", "drugo", "liga"] as const;
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export function isFeedbackTopic(value: unknown): value is FeedbackTopic {
  return typeof value === "string" && (FEEDBACK_TOPICS as readonly string[]).includes(value);
}

/**
 * Snimak stanja partije uz prijavu sa stola (spec C1). Klijent ga sastavlja iz
 * SVOG pogleda (vlastite karte + javno stanje, nikad tuđe karte); server ga
 * samo čuva i šalje kao prilog. `summary` su redovi za tijelo mejla.
 */
export type FeedbackSnapshot = { summary?: string[] } & Record<string, unknown>;

export type FeedbackRequest = {
  kind: FeedbackKind;
  text: string;
  /** Adresa za odgovor; nije obavezna. */
  email?: string;
  /** Data-URL-ovi (`data:image/jpeg;base64,…`), najviše `FEEDBACK_LIMITS.imagesMax`. */
  images?: string[];
  appVersion?: string;
  userAgent?: string;
  guestId?: string;
  platform?: "web" | "native";
  /**
   * Gdje je prijava poslata — za prijavu sa stola (Bela beta): igra, sto, ruka,
   * faza. Jedan red, bez tuđih karata. Stari klijenti ga ne šalju.
   */
  context?: string;
  /** Tema kratke prijave (spec C2). Stari klijenti je ne šalju. */
  topic?: FeedbackTopic;
  /** Snimak stanja partije (spec C1), samo sa stola. Stari klijenti ga ne šalju. */
  snapshot?: FeedbackSnapshot;
};

export type FeedbackResponse = { ok: true };

// ====================================================
// ANALITIKA (docs/analytics.md)
// ====================================================

/** Platforma u analitici. `android` = Capacitor APK; iOS stiže kao nova vrijednost. */
export type AnalyticsPlatform = "web" | "android";

export type MatchMode = "quick_play" | "private_room";

/**
 * Odakle je poslat zahtjev za prijateljstvo (SPEC_PRIJATELJI_SA_STOLA R0).
 * `search` pretraga po nadimku, `table` tuđi profil za stolom, `room` lobi,
 * `match_end` rezultat na kraju partije, `recent` „Nedavno za stolom".
 */
export const FRIEND_REQUEST_SOURCES = ["search", "table", "room", "match_end", "recent", "league"] as const;
export type FriendRequestSource = (typeof FRIEND_REQUEST_SOURCES)[number];
export function parseFriendRequestSource(v: unknown): FriendRequestSource | null {
  return FRIEND_REQUEST_SOURCES.find((s) => s === v) ?? null;
}
/** Gdje je igrač prvi put uzeo nadimak (profil nastaje). */
export const PROFILE_CLAIM_SOURCES = ["match_end", "friends_tab", "profile", "invite", "register", "player_profile"] as const;
export type ProfileClaimSource = (typeof PROFILE_CLAIM_SOURCES)[number];
export function parseProfileClaimSource(v: unknown): ProfileClaimSource | null {
  return PROFILE_CLAIM_SOURCES.find((s) => s === v) ?? null;
}
/** Odakle je blokada/prijava: tuđi profil za stolom, kraj partije, lista prijatelja. */
export const PLAYER_ACTION_SOURCES = ["table", "match_end", "friends", "league", "unknown"] as const;
export type PlayerActionSource = (typeof PLAYER_ACTION_SOURCES)[number];
export function parsePlayerActionSource(v: unknown): PlayerActionSource {
  return PLAYER_ACTION_SOURCES.find((s) => s === v) ?? "unknown";
}
type AnalyticsGameId = "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
/** Gdje je ponuda za dijeljenje niza (SPEC_NIZ_POBJEDA). */
export type StreakTouchpoint = "post_match";

/**
 * Kako se meč završio. Samo dvije vrijednosti jer server više ne zna: izlaz iz
 * partije je klijentski `router.push`, pa napuštanje i pad veze izgledaju isto
 * (grace → pauza/prekid). Razdvajanje traži `game:leave` događaj — kasnije.
 */
export type MatchEndReason = "completed" | "abandoned";

type NoProps = Record<string, never>;

/**
 * JEDINA lista događaja. Oba `track()` omotača su tipizirana preko nje, pa
 * događaj ili parametar koji nije ovdje ne kompajlira. Bez nadimaka, e-adresa
 * i bilo čega što je igrač ukucao.
 */
/** `GET /api/signups` (samo uz `ADMIN_TOKEN`): pregled prijava za vlasnika. */
export type SignupListItem = { game: SignupTopic; email: string; createdAt: number; source?: IosWaitlistPlace };
export type SignupListResponse = { signups: SignupListItem[] };

/** Odakle je igrač došao, iz adrese ili Play referrera. Samo vrijednosti iz našeg linka, nikad lični podaci. */
export type InstallCampaign = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  /** Izazov niza (SPEC_NIZ_POBJEDA): `share_id`, da preživi put web → Play → aplikacija. */
  utm_term?: string;
};

/** Mjesto ponude aplikacije na webu. `home_open` je traka „Otvori", kad je aplikacija već na telefonu; `home_strip` je stalna traka „Igraj u aplikaciji" na web početnoj (15.11.2026). */
export type AppOfferPlace = "home_top" | "home_open" | "match_end" | "home_strip";

export type AnalyticsEvents = RaubAnalyticsEvents & {
  tutorial_exposed: { experiment: "game-help-v1"; arm: "control" | "tutorial"; subject: string; played_games_before: number };
  tutorial_activity: { experiment: "game-help-v1"; arm: "control" | "tutorial"; subject: string };
  tutorial_action: { experiment: "game-help-v1"; arm: "control" | "tutorial"; subject: string; game: GameId;
    action: "opened" | "started" | "answer" | "completed" | "closed" | "play" | "rules";
    step?: string; correct?: boolean };

  // — klijent —
  first_open: NoProps;
  /** Čovjek je vidio stranicu: prvi dodir ili 5 s vidljivosti. Jednom po guest ID-u. */
  landing_engaged: InstallCampaign & { trigger: "visible_5s" | "tap" };
  /** Ponuda aplikacije je prikazana. Jednom po posjeti pregledača. */
  app_offer_shown: { place: AppOfferPlace };
  /** Dodir na „Preuzmi", „Google Play" ili „Otvori". Vodi van weba; instalacija tu još nije desila. */
  app_offer_click: InstallCampaign & { place: AppOfferPlace };
  /** Dodir na × (7 dana mira). */
  app_offer_dismiss: { place: AppOfferPlace };
  /** Aplikacija je prvi put pročitala Play referrer. Nosi kampanju web klika pod novim guest ID-em. */
  app_install_attributed: InstallCampaign & { has_room: boolean };
  /** `game` od pokera (6.11.2026); bez njega je Žandar. */
  /** `guest`: igrač je preskočio ime i ide kao „Gost NN" (web, 16.11.2026). */
  /** `start_score`: Raub brza igra, od koliko se kreće (11 ili 21) — SPEC_PROFIL_POSTAVKE §7. */
  /** `target_score`: Bela brza igra, do koliko se igra (501 ili 1001, od 1.5.2). */
  play_requested: {
    mode: MatchMode;
    game?: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    guest?: true;
    play_request_id?: string;
    start_score?: number;
    target_score?: number;
  };
  /** Profil i Postavke (SPEC_PROFIL_POSTAVKE §7, D9/D14). */
  settings_opened: { from: "profile_pill" };
  /** SPEC_POZIV_LINKOM F0: meni za stolom otvoren (izloženost za red „Preporuči igru", O1). */
  table_menu_opened: { game: GameId };
  /** SPEC_STATISTIKA §10 (C1): kartica statistike prikazana; `matches` = partije u toj igri. */
  stats_viewed: { game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic"; source: "profile" | "other_profile"; matches: number };
  stats_game_switched: { from: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic"; to: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic" };
  /** C2: red na kraju partije prikazan (veza sa „Igraj ponovo"). */
  match_end_stats_shown: { game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic"; outcome: "win" | "loss"; streak: number };
  /**
   * SPEC_NIZ_POBJEDA: dodir je stvarno vidljiv (jednom po nizu i mjestu).
   * `achievement_id` = `matchId` partije u kojoj je niz zarađen.
   */
  streak_achievement_viewed: { achievement_id: string; game: AnalyticsGameId; touchpoint: StreakTouchpoint };
  /** Dodir na „Izazovi prijatelje"; `share_id` ide i u link (`utm_term`). */
  streak_share_initiated: { achievement_id: string; game: AnalyticsGameId; touchpoint: StreakTouchpoint; share_id: string };
  /** Sistemski meni se zatvorio: predat (`shared`), kopiran link ili odustao. Predaja nije dostava. */
  streak_share_completed: {
    achievement_id: string;
    game: AnalyticsGameId;
    touchpoint: StreakTouchpoint;
    share_id: string;
    outcome: "shared" | "copied" | "cancelled";
  };
  /** × na traci na početnoj; niz se ne mijenja. */
  /**
   * Server, jednom po zarađenom nizu od tri, u OBJE grupe (`arm`). Jedino mjesto
   * gdje se vidi sastav stola (`vs_humans` = ljudi među protivnicima) — nikad
   * klijentu (HARD RULE 3).
   */
  /**
   * Sedmična Raub liga (server). `distinctId` je `guestId` igrača; `league_id`
   * nikad ne nosi uid ni nadimak. Sastav stola ne ide ni ovdje.
   */
  league_viewed: { surface: "home_strip" | "page" | "final"; state: "none" | "scheduled" | "active" | "closing" | "finished"; participant: boolean };
  league_rules_opened: { source: "join" | "signup" | "page" };
  league_join_started: { action: "join" | "signup"; guest: boolean };
  league_feedback_opened: { league_id: string; state?: "live" | "final" };
  league_joined: { league_id: string; source: "active" | "scheduled" | "advance"; platform?: AnalyticsPlatform };
  league_next_signup: { previous_league_id?: string; email_consent: boolean; platform?: AnalyticsPlatform };
  league_attempt_settled: {
    league_id: string;
    outcome: "win" | "loss" | "abandon" | "void";
    points: number;
    used: number;
    cap_reached: boolean;
    platform?: AnalyticsPlatform;
  };
  winning_streak_achieved: {
    achievement_id: string;
    game: AnalyticsGameId;
    mode: MatchMode;
    players: number;
    vs_humans: number;
    arm: "treatment" | "holdout";
    platform?: AnalyticsPlatform;
  };
  /**
   * SPEC_PRIJATELJI_SA_STOLA R0: rezultat na kraju partije prikazan sa bar
   * jednim drugim igračem sa profilom (`eligible_count` ≥ 1). Jednom po partiji.
   */
  friend_offer_viewed: { game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic"; mode: MatchMode; eligible_count: number; viewer_has_profile: boolean };
  game_settings_opened: { game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic"; from: "profile" | "home_raub" | "match_end" };
  game_setting_changed: {
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    setting: "players" | "target" | "start_score" | "deck" | "table" | `house_${string}`;
    value: string | number;
    previous_value?: string | number;
    from?: "profile" | "home_raub" | "match_end";
    copy_version?: string;
  };
  /** Dodir na „Napravi nalog" / „Prijavi se" u kartici „Sačuvaj napredak" (D14). */
  account_cta_tapped: { action: "register" | "login"; from: "profile_card" | "friends_strip" };
  teaser_opened: { game: string };
  upcoming_games_viewed: NoProps;
  /** Dodir na pločicu najavljene igre na početnoj, bez obzira na to da li je ostavljena adresa. */
  upcoming_game_tapped: { game: string };
  /**
   * Lažna vrata (Tablić, Remi): igra izgleda kao prava na početnoj, a dodir
   * otvara „dolazi uskoro". `viewed` = kartica u vidnom polju, jednom po prikazu
   * početne; `tapped` = dodir na Igraj/Napravi sto; `signup` = ostavljen e-mail
   * iz tog lista (server uz to šalje `signup_succeeded` samo za novu adresu).
   */
  fake_door_viewed: { game: UpcomingGameSlug };
  fake_door_tapped: { game: UpcomingGameSlug; action: "play" | "create" };
  fake_door_signup: { game: UpcomingGameSlug };
  /**
   * iOS lista čekanja (samo web, SPEC_IOS_LISTA). `shown` = list je na ekranu,
   * jednom po mjestu po pregledaču; `submitted` = server potvrdio adresu;
   * `dismissed` = zatvoren bez prijave. Adresa NIKAD ne ide u analitiku.
   */
  ios_waitlist_shown: { place: IosWaitlistPlace };
  ios_waitlist_dismissed: { place: IosWaitlistPlace };
  ios_waitlist_submitted: { place: IosWaitlistPlace };
  /** Gost je postao nalog (isti `uid`). Prijava na postojeći nalog NIJE ovo. */
  account_registered: { method: "password" | "google" };
  /**
   * Prijava na POSTOJEĆI nalog (SPEC_IDENTITET T10). Gost na uređaju se tada
   * napušta, a njegovi prijatelji prelaze na nalog (SPEC_PRIJATELJI_SA_STOLA R6).
   */
  login_completed: { method: "password" | "google" };
  /** Host je poslao link: sistemski meni (`share`) ili kopiranje (`copy`). Odustajanje nije ovo. */
  invite_shared: { room_id: string; method: "share" | "copy" };
  /** Prazan tab Prijatelji: opšti link na Kartaonicu (nije lični poziv iz SPEC_POZIV_LINKOM). */
  friends_invite_shared: { outcome: "shared" | "copied" | "cancelled" };
  /** Gost otvorio link sobe u kojoj nema sjedište. Jednom po sobi u sesiji pregledača. */
  invite_opened: { room_id: string; seats_left: number };
  /**
   * Play In-App Updates (samo Android). `offered` = traka prikazana, `accepted` /
   * `declined` = Ažuriraj / Ne sada, `restarted` = instalacija preuzetog,
   * `forced` = Play ekran obaveznog ažuriranja otvoren. `version_code` je verzija na Play-u.
   */
  app_update: {
    action: "offered" | "accepted" | "declined" | "restarted" | "forced";
    version_code?: number;
  };
  /**
   * Ekran koji čeka prvo stanje stola („Miješamo špil" ili „Učitavanje stola…")
   * stoji duže od roka, a `game:state` nije stigao (prijava 18.11.2026, changelog 224).
   * Jednom po sobi u posjeti. `subscribe_error` je kod koji je server vratio
   * na `room:subscribe` (`INVALID_TOKEN`, `UPDATE_REQUIRED`…), ako ga je bilo.
   */
  table_load_stuck: {
    room_id: string;
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    phase: "shuffle" | "loading";
    room_status: string;
    is_public: boolean;
    socket_connected: boolean;
    subscribe_error?: string;
    ms_on_screen: number;
  };
  /**
   * Pokrenuta Google Play kartica za ocjenu (SPEC_OCJENE). Play ne javlja da li
   * je prikazana ni šta je ocijenjeno; `launched: false` = poziv nije prošao,
   * prilika se ne troši.
   */
  review_requested: {
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    days: number;
    matches: number;
    ask_no: number;
    launched: boolean;
  };
  /** Igrač ispunjava dane, partije i pobjedu u brzoj igri, a nije pitan. Jednom po kraju partije. */
  review_skipped: {
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    reason:
      | "max_asks"
      | "cooldown"
      | "version"
      | "bug"
      | "friction"
      | "disabled"
      | "not_ready"
      | "moved_on"
      | "push_prompt";
  };
  /** Postavke → „Ocijeni na Google Play-u". */
  store_rate_tapped: NoProps;
  /**
   * Oglasi u Android aplikaciji (docs/Specs/PLAN_ANALITIKA_OGLASA.md). `variant` je
   * A/B grupa sa servera (`control` nikad ne vidi automatske oglase; `off` = igrač
   * nije u testu). `placement`: `IN-01` oglas preko cijelog ekrana poslije brze
   * partije, `BN-01` banner na početnoj, `RW` nagrade (na produkciji ugašene).
   * Prihod je Googleova procjena u mikro-jedinicama; izvor istine je AdMob.
   */
  ad_assignment: { experiment_id: string; variant: AdVariant; completed_matches?: number; $set?: { ads_variant: AdVariant; ads_experiment: string } };
  ad_consent_result: {
    can_request_ads: boolean;
    consent_required: boolean;
    shown: boolean;
    consent: AdConsent;
    $set?: { ads_consent: AdConsent };
  };
  ad_impression: { placement: AdAnalyticsPlacement; variant: AdVariant; game?: string; match_id?: string };
  ad_click: { placement: AdAnalyticsPlacement; variant: AdVariant; ms_since_impression: number };
  ad_closed: { placement: AdAnalyticsPlacement; variant: AdVariant; duration_ms: number; impression: boolean; game?: string };
  ad_show_failed: { placement: AdAnalyticsPlacement; variant: AdVariant; reason: "not_loaded" | "no_fill" | "show_error" | "no_consent"; error_code?: number };
  ad_revenue: { placement: AdAnalyticsPlacement; variant: AdVariant; value_micros: number; currency: string; precision: string };
  ad_banner_summary: { variant: AdVariant; impressions: number; clicks: number; value_micros: number; currency: string };
  // — server —
  /** Zahtjev za ulazak je primljen (lijevak pozivnice). Odbijen na serveru (sto pun) nije ovo. */
  join_requested: { room_id: string; platform?: AnalyticsPlatform };
  /** Host odobrio ulazak. `wait_ms` = koliko je gost čekao; rok zahtjeva je 2 min. */
  join_approved: { room_id: string; wait_ms: number; platform?: AnalyticsPlatform };
  /** Host pozvao prijatelje iz liste: nova soba (`new_room`) ili iz lobija (`lobby`). Ide pozivaocu. */
  friend_invite_sent: {
    room_id: string;
    invited_count: number;
    source: "new_room" | "lobby";
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    platform?: AnalyticsPlatform;
  };
  /** Pozvani prijatelj ušao u sobu (bez odobrenja hosta). `wait_ms` = od poziva do ulaska. */
  friend_invite_accepted: {
    room_id: string;
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    wait_ms: number;
    platform?: AnalyticsPlatform;
  };
  /**
   * Pozvani nije ušao (SPEC_IDENTITET T10 `room_invite_resolved`): poziv je
   * istekao ili ga je host povukao (`expired`), ili je sto u međuvremenu pun
   * (`full`). Ide POZVANOM. Uspjeh je `friend_invite_accepted`.
   */
  friend_invite_failed: {
    reason: "expired" | "full";
    game?: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    platform?: AnalyticsPlatform;
  };
  /**
   * Zahtjev za prijateljstvo je UPISAN (SPEC_PRIJATELJI_SA_STOLA R0). Ide
   * pošiljaocu. Tiho odbijen zahtjev (blokada) ili obostran (odmah prijatelji)
   * nije ovo. `game` samo kad izvor zna igru (kraj partije, nedavno za stolom).
   */
  friend_request_sent: {
    source: FriendRequestSource;
    game?: AnalyticsGameId;
    sender_registered: boolean;
    platform?: AnalyticsPlatform;
  };
  /**
   * Prihvaćen zahtjev (i obostran zahtjev koji odmah pravi prijatelje); ide
   * PRIHVATIOCU. `source` je izvor prvog zahtjeva (stari zahtjev bez izvora =
   * `unknown`), `wait_ms` od slanja do prihvatanja.
   */
  friend_request_accepted: {
    source: FriendRequestSource | "unknown";
    wait_ms: number;
    receiver_registered: boolean;
    platform?: AnalyticsPlatform;
  };
  /** Prvi nadimak na ovom `uid`-u (gost ili nalog): profil je nastao. */
  profile_claimed: { from: ProfileClaimSource | "unknown"; registered: boolean; platform?: AnalyticsPlatform };
  /** Blokada (§6.9); odblokiranje nije ovo. */
  player_blocked: { source: PlayerActionSource; registered: boolean; platform?: AnalyticsPlatform };
  player_reported: { source: PlayerActionSource; registered: boolean; platform?: AnalyticsPlatform };
  match_started: Partial<RaubMatchTelemetry> & {
    mode: MatchMode;
    match_id: string;
    /**
     * Ljudi za stolom sa profilom (nadimak), SPEC_PRIJATELJI_SA_STOLA cilj 1 i
     * granica iluzije (§4.1). Bez polja = događaj prije 12.2026.
     */
    profiled_humans?: number;
    /** Igra (od pokera). Događaji bez polja su Žandar. */
    game?: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    player_count: number;
    human_count: number;
    bot_count: number;
    /** Samo Žandar (poker i raub nemaju izbor cilja). */
    target_score?: number;
    is_rematch: boolean;
    platform?: AnalyticsPlatform;
  };
  match_ended: Partial<RaubMatchTelemetry & RaubEndTelemetry> & {
    mode: MatchMode;
    match_id: string;
    game?: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    end_reason: MatchEndReason;
    hands_played: number;
    duration_ms?: number;
    is_winner?: boolean;
    /** Poker i raub: konačan plasman igrača (1 = pobjednik). */
    placement?: number;
    /**
     * Poker, raub, bela: igrač je sam napustio meč prije kraja (od 21.11.2026).
     * Tada je `end_reason` `abandoned` za njega, iako se meč za ostale završio.
     */
    left?: boolean;
    /**
     * Od 27.11.2026: igrač je sam odigrao manje od pola svojih poteza (ostalo je
     * odigrao server kad mu je istekao sat). Tada je `end_reason` `abandoned`
     * za njega, iako se meč završio.
     */
    afk?: boolean;
    /** Potezi koje je igrač odigrao sam / koje je server odigrao umjesto njega. */
    manual_moves?: number;
    auto_moves?: number;
    /**
     * Niko nije pritisnuo „Sljedeća ruka" u roku (ili je sto zatekao sweeper u
     * čekanju); `duration_ms` je tada do kraja zadnje ruke, ne do zatvaranja.
     */
    stalled?: boolean;
    /**
     * Sam čovjek sa botovima: veza je pukla usred ruke i nije se vratio u roku
     * (10 min, sto je stajao). `duration_ms` je tada do pucanja veze.
     */
    away?: boolean;
    platform?: AnalyticsPlatform;
  };
  hand_finished: {
    roomId: string;
    matchId: string;
    handNumber: number;
    playerCount: number;
    isPublic: boolean;
    humansAtTable: number;
    botsAtTable: number;
    botSeatShare: number;
  };
  signup_succeeded: { game: SignupTopic; platform: AnalyticsPlatform };
  /** Igrač je poslao utisak. Tekst i adresa NIKAD ne idu u analitiku. */
  feedback_sent: {
    kind: FeedbackKind;
    platform: AnalyticsPlatform;
    has_attachments: boolean;
    has_email: boolean;
  };
  /** PRD §51 push. `type` je namjerno string, ne `PushType` — taj tip živi u apps/server/src/push. */
  push_sent: {
    type: string;
    game?: GameId;
    notification_id?: string;
    sequence_id?: string;
    experiment_version?: string;
    /** Samo podsjetnici (SPEC_PUSH_V2 B9). */
    step?: string;
    reason?: string;
    arm?: string;
  };
  /**
   * SPEC_PUSH_V2 B7/B8: podsjetnik je bio na redu, ali nije poslat — kontrolna
   * grupa, isključen `PUSH_REMINDERS` ili uređaj sa paketom bez kanala
   * podsjetnika (`capable: false`). Poređenje grupa ide na istom skupu igrača.
   */
  reminder_would_send: {
    game?: GameId;
    notification_id?: string;
    sequence_id?: string;
    experiment_version?: string;
    step: string;
    reason: string;
    arm: string;
    capable: boolean;
    enabled: boolean;
  };
  /** Before FCM, for BOTH arms, including attempts that subsequently fail. */
  reminder_eligible: {
    game: GameId;
    step: string;
    reason: string;
    arm: string;
    capable: boolean;
    enabled: boolean;
    notification_id: string;
    sequence_id: string;
    experiment_version: string;
  };
  /** FCM acceptance is not confirmed delivery to a phone. No raw errors/tokens. */
  push_send_result: {
    type: string;
    notification_id: string;
    game?: GameId;
    step?: string;
    reason?: string;
    arm?: string;
    sequence_id?: string;
    experiment_version?: string;
    outcome: "sent" | "unregistered" | "failed" | "disabled" | "error";
  };
  /**
   * „Vrati se za sto" (QA 10-24 P2): dodir na traku na početnoj (`bar`) ili
   * na „Vrati se za sto" u listu „Već igraš X" (`sheet`). `other_device` = sjedište
   * prelazi sa drugog uređaja istog naloga.
   */
  table_resume_click: {
    game: "zandar" | "poker" | "raub" | "bela" | "remi" | "tablic";
    phase: "lobby" | "playing" | "finished";
    my_turn: boolean;
    place: "bar" | "sheet";
    other_device: boolean;
  };
};

export type ClientAnalyticsEvent =
  | "friend_offer_viewed"
  | "tutorial_exposed"
  | "tutorial_activity"
  | "tutorial_action"
  | "raub_hand_review"
  | "raub_continue_requested"
  | "raub_continue_result"
  | "raub_presence_changed"
  | "first_open"
  | "landing_engaged"
  | "app_offer_shown"
  | "app_offer_click"
  | "app_offer_dismiss"
  | "app_install_attributed"
  | "play_requested"
  | "teaser_opened"
  | "upcoming_games_viewed"
  | "upcoming_game_tapped"
  | "fake_door_viewed"
  | "fake_door_tapped"
  | "fake_door_signup"
  | "ios_waitlist_shown"
  | "ios_waitlist_dismissed"
  | "ios_waitlist_submitted"
  | "account_registered"
  | "login_completed"
  | "invite_shared"
  | "friends_invite_shared"
  | "invite_opened"
  | "app_update"
  | "table_resume_click"
  | "table_load_stuck"
  | "settings_opened"
  | "table_menu_opened"
  | "game_settings_opened"
  | "game_setting_changed"
  | "account_cta_tapped"
  | "stats_viewed"
  | "stats_game_switched"
  | "match_end_stats_shown"
  | "league_viewed"
  | "league_rules_opened"
  | "league_join_started"
  | "league_feedback_opened"
  | "streak_achievement_viewed"
  | "streak_share_initiated"
  | "streak_share_completed"
  | "review_requested"
  | "review_skipped"
  | "store_rate_tapped"
  | "ad_assignment"
  | "ad_consent_result"
  | "ad_impression"
  | "ad_click"
  | "ad_closed"
  | "ad_show_failed"
  | "ad_revenue"
  | "ad_banner_summary";

/** A/B grupa oglasa kako je server dodijeli (`AdsSnapshot.variant`). */
export type AdVariant = "off" | "control" | "a" | "b";
/** Ishod saglasnosti: `not_required` van EU/UK/CH. */
export type AdConsent = "accepted" | "declined" | "not_required" | "unknown";
export type AdAnalyticsPlacement = "IN-01" | "BN-01" | "RW";

export type ServerAnalyticsEvent = Exclude<keyof AnalyticsEvents, ClientAnalyticsEvent>;

// ====================================================
// IZGLED STOLA
// ====================================================

/**
 * Podloge stola. Bira ih onaj ko pravi sto (`/igraj`, `/create`), a vide ih svi
 * za tim stolom. Čista kozmetika — pravila i stanje igre ih ne poznaju.
 *
 * PRVA je podrazumijevana. Nova podloga = red ovdje + slika i izmjeren obod u
 * `apps/web/app/felt.css` + naziv u `sr.ts`.
 */
export const TABLE_THEMES = ["classic", "wood", "cloth"] as const;
export type TableTheme = (typeof TABLE_THEMES)[number];
export const DEFAULT_TABLE_THEME: TableTheme = TABLE_THEMES[0];

/**
 * Bilo šta → podloga. Sve što nije prepoznato pada na podrazumijevanu: stari
 * klijenti polje ne šalju, stari snapshoti soba ga nemaju, a localStorage može
 * nositi podlogu koju više ne nudimo. Nijedno od toga nije greška.
 */
export function parseTableTheme(value: unknown): TableTheme {
  return TABLE_THEMES.find((t) => t === value) ?? DEFAULT_TABLE_THEME;
}

// ====================================================
// NADIMAK (docs/Specs/SPEC_IDENTITET.md §3, §6.4)
// ====================================================

export const NICKNAME_MIN_LENGTH = 3;
export const NICKNAME_MAX_LENGTH = 16;
/** Nadimak se mijenja najviše jednom u ovom razmaku. */
export const NICKNAME_CHANGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Dozvoljeni znakovi: latinična slova sa č, ć, ž, š i đ, cifre, donja crta i
 * tačka. Namjerno NE `\p{L}`: ćirilično „а" i latinično „a" izgledaju isto, pa
 * bi dva naloga mogla nositi nadimak koji igrač ne razlikuje — a jedinstvenost
 * postoji baš da se to ne desi.
 */
const NICKNAME_PATTERN = /^[A-Za-zČĆŽŠĐčćžšđ0-9_.]+$/;

const NICKNAME_CHAR = /[A-Za-zČĆŽŠĐčćžšđ0-9_.]/;

export type NicknameProblem = "too_short" | "too_long" | "invalid_chars";

export type NicknameCheck =
  | {
      ok: true;
      /** Kako se nadimak prikazuje. */
      nickname: string;
      /** Ključ jedinstvenosti — mala slova, pa „Marko" i „MARKO" su isti nadimak. */
      key: string;
    }
  | {
      ok: false;
      problem: NicknameProblem;
      /** Prvi nedozvoljeni znak, za poruku K5 („Znak @ nije dozvoljen."). */
      char?: string;
    };

/**
 * Oblik nadimka: `trim`, skup znakova, dužina. Dijele ga forma (poruka prije
 * slanja) i server (odluka), pa ne mogu da tvrde različito o istom nadimku.
 * Nedozvoljen znak ima prednost pred dužinom: „a b" treba poruku o razmaku,
 * ne o dužini.
 *
 * NE provjerava zabranjene riječi ni zauzetost — to zna samo server.
 */
export function checkNickname(raw: unknown): NicknameCheck {
  if (typeof raw !== "string") return { ok: false, problem: "invalid_chars" };
  // NFC: „č" ukucano kao c + kombinovana kvačica postaje jedan znak, pa ga
  // obrazac prepoznaje i dužina se broji kako je igrač vidi.
  const nickname = raw.trim().normalize("NFC");
  if (nickname !== "" && !NICKNAME_PATTERN.test(nickname)) {
    // Po kodnim tačkama, da emoji ne bude prepolovljen.
    const char = Array.from(nickname).find((c) => !NICKNAME_CHAR.test(c));
    return { ok: false, problem: "invalid_chars", ...(char !== undefined && { char }) };
  }
  if (nickname.length < NICKNAME_MIN_LENGTH) return { ok: false, problem: "too_short" };
  if (nickname.length > NICKNAME_MAX_LENGTH) return { ok: false, problem: "too_long" };
  return { ok: true, nickname, key: nickname.toLowerCase() };
}

/** Srpska i makedonska ćirilica → latinica (Q8). Ostala slova ćirilice ne postoje u imenima. */
const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "đ", е: "e", ж: "ž", з: "z", и: "i",
  ј: "j", к: "k", л: "l", љ: "lj", м: "m", н: "n", њ: "nj", о: "o", п: "p", р: "r",
  с: "s", т: "t", ћ: "ć", у: "u", ф: "f", х: "h", ц: "c", ч: "č", џ: "dž", ш: "š",
  ѓ: "gj", ќ: "kj", ѕ: "dz",
};

function transliterateCyrillic(text: string): string {
  return Array.from(text, (c) => {
    const lower = c.toLowerCase();
    const latin = CYRILLIC_TO_LATIN[lower];
    if (latin === undefined) return c;
    if (c === lower) return latin;
    // Veliko slovo: „Љ" → „Lj", ne „LJ" — ime se piše kao ime.
    return latin.charAt(0).toUpperCase() + latin.slice(1);
  }).join("");
}

export type NicknameSuggestion = {
  /** Prijedlog za polje A5; prazan string kad od imena ne ostane dovoljno. */
  nickname: string;
  /** Šta je promijenjeno — za poruku ispod polja (K7). */
  changes: ("cyrillic" | "space" | "removed" | "shortened")[];
};

/**
 * Ime gosta (`/ime`, bez pravila) → prijedlog nadimka (K7): ćirilica u
 * latinicu, razmak u `_`, ostali nedozvoljeni znakovi izbačeni, rez na 16.
 * Ako ostane kraće od 3 znaka, polje stiže prazno (K4).
 */
export function suggestNicknameFromGuestName(name: string): NicknameSuggestion {
  const changes: NicknameSuggestion["changes"] = [];
  let text = name.trim().normalize("NFC");

  const latin = transliterateCyrillic(text);
  if (latin !== text) changes.push("cyrillic");
  text = latin;

  const spaced = text.replace(/\s+/g, "_");
  if (spaced !== text) changes.push("space");
  text = spaced;

  const kept = Array.from(text).filter((c) => NICKNAME_CHAR.test(c)).join("");
  if (kept !== text) changes.push("removed");
  text = kept;

  if (text.length > NICKNAME_MAX_LENGTH) {
    text = text.slice(0, NICKNAME_MAX_LENGTH);
    changes.push("shortened");
  }
  return { nickname: text.length >= NICKNAME_MIN_LENGTH ? text : "", changes };
}

// ====================================================
// AVATAR NALOGA (SPEC_IDENTITET §3) — 10 životinja, svi igrači vide svih 10.
// Id je stabilan string (ide u Firestore i `PublicPlayer`) i ime crteža u
// `apps/web/public/avatars/<id>.svg`. Redoslijed = redoslijed u mreži izbora.
// Nije isto što i avatari botova u game-core: bot se prikazuje kao gost (slovo).
// ====================================================

export const PROFILE_AVATARS = [
  "lisica",
  "sova",
  "jez",
  "medvjed",
  "zec",
  "macka",
  "jelen",
  "pijetao",
  "zaba",
  "ovan",
] as const;
export type ProfileAvatar = (typeof PROFILE_AVATARS)[number];

export function parseProfileAvatar(value: unknown): ProfileAvatar | null {
  return PROFILE_AVATARS.find((a) => a === value) ?? null;
}

/** Od kada nadimak smije opet da se promijeni; `null` = odmah. */
export function nicknameChangeAllowedAt(
  lastChangedAt: number | null | undefined,
  now: number,
): number | null {
  if (typeof lastChangedAt !== "number") return null;
  const allowedAt = lastChangedAt + NICKNAME_CHANGE_INTERVAL_MS;
  return allowedAt > now ? allowedAt : null;
}

// Poker (Texas Hold'em) — tipovi stanja, pogleda i identitet igre.
export * from "./poker";

// Raub — tipovi stanja i pogleda.
export * from "./raub";

// Bela — tipovi stanja i pogleda (motor; server i web još ne znaju za nju).
export * from "./bela";

// „Vrati se za sto" na početnoj (QA 10-24 P2).
export * from "./activeTable";

// Statistika igrača po igri (SPEC_STATISTIKA).
export * from "./stats";

export * from "./ads";
// Remi — tipovi stanja i pogleda (docs/remi-spec.md).
export * from "./remi";
export * from "./remiHouse";
// Tablić — tipovi stanja i pogleda (docs/tablic-spec.md).
export * from "./tablic";
// Sedmična Raub liga — javni oblik tabele i ličnog stanja.
export * from "./league";

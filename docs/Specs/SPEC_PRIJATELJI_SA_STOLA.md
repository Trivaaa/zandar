# Prijatelji sa stola — i za goste · Specifikacija v0.1 (nacrt)

> 10.12.2026 · nacrt, čeka odluke vlasnika (§9, blokirajuća pitanja O1–O4).
> Nadovezuje se na `SPEC_IDENTITET.md` (tok d, §6.5, §6.6, T10) i ga mijenja
> tamo gdje se razlikuju: **gost smije imati nadimak, avatar i prijatelje**.
> Porijeklo: brainstorm „social loop" 10.12.2026 i radni dokument vlasnika
> „Kartonica - Social media loop" (Outcome 1, Opportunity 2 i 3).

---

## 1. Problem

Igrači koji su odigrali partiju sa drugim čovjekom nemaju kako da ga ponovo nađu.
Sloj prijatelja postoji od 1.2.0, ali je zatvoren za većinu: **samo nalog sa
nadimkom** može dodati prijatelja, a gost i bot za stolom izgledaju isto (HARD
RULE 3), pa se gost ne može ni dodati.

Brojke (PostHog, zadnjih 30 dana do 10.12.2026, brza igra):

| | Partije | Ljudi |
|---|---|---|
| Brza igra sa ≥ 2 čovjeka za stolom | 688 | 592 |
| … za stolom ≥ 2 igrača sa nalogom (danas mogu postati prijatelji) | **15** | — |
| … tačno 1 sa nalogom (gost ga vidi, ali ga ne može dodati) | 138 | — |
| … nijedan sa nalogom | 535 | — |
| Udio ljudi sa nalogom među njima | — | 85 / 592 ≈ 14 % |

Sve igre i režimi, ≥ 2 čovjeka: Android 356 ljudi, web 300 — oba kanala su
podjednako važna.

Uz to: pozive na partiju iz liste prijatelja šalje **31 čovjek mjesečno**, a
kad ih pošalje, 77 % soba dobije pozvanog za stolom. Lijevak radi; fali mreža.
Nemamo ni osnovicu za zahtjeve za prijateljstvo: događaji iz SPEC_IDENTITET T10
(`friend_request_sent`, `friend_request_accepted`…) nikad nisu napravljeni.

**Cijena nerješavanja:** igranje sa drugim ljudima ostaje slučajnost. Nema
mreže koja vraća igrače (D7/D30), a pozivi na partiju ostaju na 31 pozivaču.

## 2. Ciljevi

1. **Bazen:** udio ljudi sa javnim profilom (nadimak) za stolovima sa ≥ 2
   čovjeka raste sa 14 % na **≥ 30 %** za 8 sedmica od objave.
2. **Ponuda radi:** na kraju partije sa bar jednim igračem koji se može dodati,
   **≥ 10 %** igrača pošalje zahtjev (cilj iznad očekivanja: 20 %).
3. **Zahtjevi se prihvataju:** ≥ 40 % zahtjeva poslatih sa kraja partije
   prihvaćeno u roku od 7 dana.
4. **Mreža se koristi:** broj ljudi koji mjesečno pošalju poziv na partiju
   prijatelju raste sa 31 na **≥ 60**.
5. **Bez gubitka zaštite:** prijave i blokade po 100 zahtjeva ne rastu iznad
   osnovice iz F0.

## 3. Van opsega

| Šta | Zašto |
|---|---|
| Spisak svih igrača / „drugi aktivni igrači" (Opportunity 1 iz radnog dokumenta) | Nema dokaza da je problem; otkriva koliko je ljudi stvarno na mreži (HARD RULE 5); javni spisak traži opt-in i pravni pregled. Parkirano. |
| „Dodaj" pored igrača bez profila (gost bez nadimka, bot) | Otkrilo bi ko je bot (HARD RULE 3). Profil igrača se vidi samo ako ga ima. |
| Botovi sa lažnim profilima (da bi mogli „primiti" zahtjev) | Zahtjev nikad ne bi bio prihvaćen, a poziv na partiju bi vodio u prazno. Bot danas glumi igrača samo za stolom (objavljeno u uslovima korištenja); lažan profil bi pravio lažan društveni odnos i morao bi se širiti na pretragu, tuđi profil i statistiku. Bot se u redu R3 ne pojavljuje, isto kao gost bez profila. |
| „Pozovi sve, ko prvi dođe" (Outcome 2) | Zaseban spec; zavisi od toga da mreža prvo postoji. |
| Status „na mreži" | Ostaje van opsega kao u SPEC_IDENTITET Q4. |
| Spajanje rezultata i statistike pri prijavi gosta na postojeći nalog | Ostaje kako je (T6). Spajaju se samo prijateljstva (R6). |

## 4. Ključna odluka: profil bez registracije

Danas: **gost** = anonimni Firebase nalog, ime za stolom, bez profila.
**Nalog** = e-mail ili Google + nadimak + avatar + prijatelji.

Novo: profil (jedinstven nadimak + avatar + prijatelji) se odvaja od
registracije.

| | Gost bez profila | **Gost sa profilom (novo)** | Nalog |
|---|---|---|---|
| Za stolom | ime, bez avatara (kao bot) | nadimak + avatar | nadimak + avatar |
| Može se dodirnuti i dodati | ne | **da** | da |
| Dodaje prijatelje, poziva na partiju | ne | **da** | da |
| Profil preživi novi telefon / brisanje aplikacije | — | **ne** | da |

- Drugi igrači **ne vide razliku** između gosta sa profilom i naloga. Prijatelji
  nisu kategorija ljudi.
- Registracija postaje „sačuvaj profil i prijatelje". Isti `uid` se povezuje
  (već tako radi), pa se ništa ne prenosi.
- HARD RULE 3 ostaje netaknut: igrač bez avatara je i dalje gost ili bot, kao danas.

### 4.1 Rizik: što više profila, to se bot lakše prepozna

Danas ~86 % ljudi za stolom nema profil, pa „bez avatara" ne govori ništa o
tome ko je bot. Ovaj feature taj udio namjerno smanjuje. Što više ljudi ima
avatar, to „bez avatara" sve češće znači bot, i igrači će to s vremenom
primijetiti (HARD RULE 5). Ciljevi od 30–40 % su sigurni, jer je i tada većina
ljudi bez avatara. Na 70–80 % iluzija puca.

- **Praćenje:** isti broj kao cilj 1, `profiled_humans ÷ human_count` na
  `match_started` sa `human_count ≥ 2` (R0), sedmično.
- **Prag:** kad pređe **50 %** dvije sedmice zaredom, otvara se odluka O8.
  Do tada se ništa ne mijenja.
- **Ne rješava se lažnim profilima botova** (vidi §3).

## 5. Korisničke priče

**Gost koji je igrao sa čovjekom**
1. Kao gost koji je upravo odigrao partiju sa igračem koji ima avatar, želim da
   ga dodam jednim dodirom, bez pravljenja naloga, da bih ga sutra mogao pozvati.
2. Kao gost bez nadimka, kad dodam nekoga, želim da izaberem nadimak u istom
   koraku, da me drugi igrač prepozna kad dobije zahtjev.
3. Kao gost sa profilom, želim da primam i prihvatam zahtjeve i pozive kao
   svako drugi.

**Igrač (gost sa profilom ili nalog)**
4. Kao igrač koji je odigrao partiju sa drugim igračem sa profilom, želim na
   kraju partije vidjeti koga mogu dodati, bez traženja po meniju.
5. Kao igrač koji dobije zahtjev, želim znati odakle se znamo („igrali ste
   Belu"), da bih odlučio da li prihvatam.
6. Kao igrač koji ne želi kontakt, želim i dalje moći blokirati i prijaviti, i
   ne dobijati ponovljene zahtjeve.

**Gost sa prijateljima**
7. Kao gost koji ima prijatelje, želim da me aplikacija upozori da ću ih
   izgubiti ako promijenim telefon, i ponudi da sačuvam profil.
8. Kao gost koji se prijavljuje na postojeći nalog, ne želim izgubiti
   prijatelje koje sam stekao kao gost.
9. Kao gost, želim moći obrisati svoj profil (nadimak, avatar, prijatelje) i bez naloga.

## 6. Zahtjevi

### P0 — bez ovoga se ne objavljuje

**R0 · Mjerenje (faza F0, ide prije svega ostalog).** Napraviti događaje iz
SPEC_IDENTITET T10 koji fale, plus nove:

| Događaj | Gdje | Svojstva |
|---|---|---|
| `friend_request_sent` | server | `source`: `search` \| `table` \| `room` \| `match_end` \| `recent`, `game?`, `sender_registered` (bool) |
| `friend_request_accepted` | server (ide pozvanom) | `source` (sa zahtjeva), `wait_ms`, `receiver_registered` |
| `friend_offer_viewed` | klijent | `game`, `mode`, `eligible_count`, `viewer_has_profile` |
| `profile_claimed` | server | `from`: `match_end` \| `friends_tab` \| `profile` \| `invite`, `registered` (bool) |
| `player_blocked`, `player_reported` | server | `source` |

- `source` se čuva na dokumentu zahtjeva (opciono polje; stari zahtjevi = bez izvora).
- `match_started` dobija `profiled_humans` (broj ljudi sa profilom za stolom).
  Iz njega se čita cilj 1, bez pogađanja preko osobina osobe.
- Bez e-maila, nadimka i `uid`-a u svojstvima. Šalje samo produkcija (postojeći gate).
- *Prihvatanje:* u stagingu se svaki događaj pojavi tačno jednom po radnji;
  `friend_request_accepted.source` odgovara izvoru zahtjeva.

**R1 · Gost može uzeti nadimak i avatar.** Ukloniti `accountRequired` sa
`PUT /api/me/nickname` i `PUT /api/me/avatar`. Pravila nadimka K1–K7 i brava od
30 dana važe isto. Gost koji uzme nadimak a ne izabere avatar dobija nasumičan
iz postojećih 10 (može ga promijeniti).
- *Prihvatanje:* anonimni nalog uzme nadimak → za stolom ga drugi vide sa
  avatarom i mogu ga dodirnuti (`profileId` u `PublicPlayer`). Gost bez nadimka
  i bot i dalje imaju `avatar: null, profileId: null`, i to isto.

**R2 · Gost sa profilom ima prijatelje.** `member()` u `friendRoutes.ts` više ne
odbija anonimne naloge; traži samo nadimak. Važi za zahtjeve, prihvatanje,
listu, uklanjanje, blokadu, prijavu i pozive na partiju.
- *Prihvatanje:* dva gosta sa nadimkom postanu prijatelji, pozovu se na partiju,
  i drugi uđe bez odobrenja hosta (postojeći tok e).

**R3 · „Dodaj" u rezultatu na kraju partije** (tabla, dio 6, V1–V5; odluka
vlasnika 10.12.2026, zamjenjuje poseban blok „Za stolom"). Na ekranu kraja
**partije** (ne ruke), u svih šest igara, rezultat dobija ispred svakog imena
sliku (igrač sa profilom) ili slovo (svako bez profila: gost i bot, isto).
Uz igrača sa profilom, osim sebe, stoji jedna radnja prema odnosu:

| Odnos | Radnja u redu |
|---|---|
| nema | **Dodaj** |
| zahtjev poslat | „Poslato" (neaktivno, kvačica) |
| dolazni zahtjev | **Prihvati** (ispod imena „želi da budete prijatelji") |
| prijatelji | „Prijatelj" (bez radnje) |
| blokiran | bez dugmeta |

- Jedna lista, svi su u njoj: niko ne „nedostaje", pa ništa ne treba
  objašnjavati. Uz igrača bez profila nema ničega, ni sivog dugmeta ni teksta.
- Igre u parovima (Bela, Žandar 4P, Tablić 2 na 2): red tima sa bodovima, ispod
  njega oba igrača sa slikom/slovom i radnjom (V4).
- Poker nema bodove na kraju: dugme stoji na mjestu broja (V2).
- Natpisi su skraćeni da stanu u red: „Poslato", „Prijatelj". Dugme 44 px, red 56 px.
- Važi za brzu igru i privatni sto, sve režime i broj igrača.
- Dodir na sliku otvara postojeći tuđi profil (`usePlayerInfo`); dodir na slovo
  ništa ne otvara (kao T3 za stolom).
- *Prihvatanje:* Raub 4P sa 1 čovjekom sa profilom + 1 gostom bez profila + 1
  botom → tačno jedno dugme; gost i bot izgledaju isto (slovo). Sto bez ijednog
  profila → samo slova, nijedno dugme (V5). Snimak stanja (`game:state`) i dalje
  ne nosi ništa novo o botovima.

**R4 · Gost bez nadimka dodaje.** Gost bez profila vidi isti red (R3). Na
**Dodaj** otvara se jedan list: „Izaberi nadimak da te {nadimak} prepozna",
polje nadimka (predloženo ime za stolom ili njegova varijanta ako je zauzeto),
**Pošalji zahtjev**. Uspjeh = nadimak uzet + zahtjev poslat u istom koraku.
Zatvaranje lista ne šalje ništa.
- *Prihvatanje:* gost od dodira do poslatog zahtjeva ima najviše jedan list i
  jedno polje; ime za stolom je već upisano kao prijedlog.

**R5 · Tab Prijatelji za gosta.** F1 („Prijatelji su za igrače s nalogom")
se mijenja:
- gost bez nadimka: „Izaberi nadimak i dodaj društvo" + **Izaberi nadimak**
  (+ manje: Registruj se / Prijavi se);
- gost sa nadimkom: puna lista kao nalog + traka „Sačuvaj profil i prijatelje"
  (R7).
- **Broj na tabu (D4) i za gosta sa nadimkom.** Danas `user:subscribe` na
  serveru odbija anonimni nalog, a klijent (`lib/userChannel.ts`) gostu nulira
  broj, pa gost ne bi vidio da ga neko čeka. Novo: kanal prima anonimni nalog
  koji ima nadimak; klijent ne nulira gosta sa nadimkom.
- **Push za zahtjev već radi i za gosta.** Uređaj se veže za uid iz tokena i kad
  je anonimni (`optionalUid`), a `onRequestSent` šalje na sve uređaje tog uid-a
  („{nadimak} želi da budete prijatelji", kanal „Prijatelji", tap → Prijatelji).
  Samo aplikacija, uz datu dozvolu i uključenu preklopku obavještenja; web nema
  push, tamo je samo broj na tabu.
- *Prihvatanje:* gost sa nadimkom na drugom telefonu dobije zahtjev → u roku od
  par sekundi broj 1 na tabu Prijatelji na bilo kom glavnom ekranu; aplikacija u
  pozadini → push, tap otvara Prijatelje.

**R6 · Prijava gosta na postojeći nalog ne briše prijatelje.** Danas
`abandonGuest` briše anonimni nalog bez spajanja (T6). Novo: prije brisanja,
prijateljstva i zahtjevi gosta prelaze na nalog na koji se prijavio (osim sa
samim sobom i sa onima koje nalog blokira). Nadimak gosta se oslobađa.
Rezultati se i dalje ne spajaju.
- *Prihvatanje:* gost sa 2 prijatelja se prijavi na nalog sa 1 drugim
  prijateljem → nalog ima 3; drugi igrači u listi vide nadimak naloga, ne
  gostov.

**R7 · Podsjetnik da se profil sačuva.** Gost sa ≥ 1 prijateljem vidi traku
„Prijatelji ti ostaju samo na ovom telefonu. Sačuvaj profil" u tabu Prijatelji
i Profil. Isključuje se registracijom; „Ne sada" = 14 dana.

**R8 · Gost može obrisati profil.** U Profilu gosta sa nadimkom: „Obriši
profil" → potvrda → briše nadimak (rezervacija 30 dana kao kod naloga), avatar,
prijateljstva, zahtjeve, pozive. Gost ostaje gost. Ponovna autentifikacija nije
moguća ni potrebna. `/privatnost` i `/delete-account` dopuniti.

**R14 · „Nedavno za stolom" u tabu Prijatelji** (tabla, dio 7, F1–F2;
premješteno iz P1 u P0 10.12.2026, odluka vlasnika). Igrači sa profilom sa
kojima si završio partiju u zadnjih 7 dana, a nisu prijatelji ni blokirani;
najviše 5, najnoviji prvi; ispod imena igra i kad („Bela · juče"); radnja
„Dodaj" / „Poslato". Druga prilika za one koji su propustili kraj partije:
bez nje „Dodaj" postoji samo u jednom trenutku. Bez prijatelja, a sa nedavnima,
ova lista zamjenjuje prazan ekran (F2). `friend_request_sent.source = recent`.
- *Izvor:* `profiles/{uid}.recent` — zadnjih 12 ljudi (`uid`, igra, vrijeme)
  iz `opponents` i `partner` ishoda partije; upisuje se u istom commitu kao
  statistika (F0), pa ne košta nijedno čitanje više ni Firestore indeks.
  Ishod se upisuje samo igračima sa `uid`-om, a bot (`bot:N`) i igrač bez
  naloga (`human`) se preskaču, pa nikad nisu u listi. Partije prije ovog
  izdanja nisu u listi.
- *Prihvatanje:* dva gosta sa nadimkom završe partiju zajedno → kod oba u tabu
  Prijatelji stoji onaj drugi pod „Nedavno za stolom"; poslije zahtjeva red
  pokazuje „Poslato"; poslije prihvatanja prelazi u Prijatelji i nestaje iz
  nedavnih; blokiran igrač se ne pojavljuje; partija stara 8 dana se ne vidi.

**R9 · Platforme.** Web **i** aplikacija (izuzetak od „samo web", O3).
Aplikacija dobija R3–R8 i R14 tek novim paketom; server (R0–R2, R6, R14) ide prvi i mora
raditi sa starim paketom.
- *Prihvatanje:* stari APK sa gostom koji dobije zahtjev (od servera) ne puca;
  tab Prijatelji pokazuje stari F1 ekran.

### P1 — brzo poslije

- **R10 · Odakle se znate.** Push i red zahtjeva nose kontekst: „{nadimak} želi
  da budete prijatelji · igrali ste Belu danas". Kontekst iz `source` + `game` +
  vremena zahtjeva.
- **R11 · Nadimak u toku igre.** Gost bez profila, poslije 3. završene partije
  sa drugim čovjekom koji ima profil, vidi jednom: „Igraš sa ljudima. Izaberi
  nadimak da te mogu dodati." Bez ponavljanja.
- **R12 · „Igrali ste zajedno N puta".** U redu R3, kad je N ≥ 2 (iz `results/`
  na serveru, samo za igrače sa profilom).
- **R13 · Ponuda poziva poslije prihvatanja.** Pošiljalac kome je zahtjev
  prihvaćen dobija u pushu i u listi **Pozovi na partiju**.
- **R15 · „Čekaju odgovor"** (dio 7, F4). Na dnu taba: tvoji poslati zahtjevi
  sa vremenom slanja i „Povuci" (tiho, bez obavještenja).
- **Redoslijed taba:** Zahtjevi → Prijatelji (abecedno) → Nedavno za stolom →
  Čekaju odgovor; prazna sekcija se ne prikazuje. Prazan tab bez nedavnih (F3):
  „Na kraju partije dodaj igrače sa slikom. Ako znaš nečiji nadimak, nađi ga
  ovdje." + **Traži po nadimku** (mijenja D1 iz SPEC_IDENTITET).

### P2 — dizajnirati tako da ne smeta kasnije

- Pozovi sve prijatelje, ko prvi dođe (Outcome 2): zahtjev za prijateljstvo i
  poziv dijele isti identitet (`profileId`), ne vezivati ništa za e-mail.
- Kod/link profila za dodavanje van stola (Viber): `profileId` je već javan i
  stabilan dok se nadimak ne promijeni.
- Rang i Liga: `opponents` u `results/` već bilježi sa kim je igrano.

## 7. Mjerenje uspjeha

Osnovica se uzima **2 sedmice poslije F0**, prije F1. Ocjena: 2 i 8 sedmica
poslije objave F1.

| Indikator | Definicija (PostHog) | Danas | Cilj | Iznad očekivanja |
|---|---|---|---|---|
| Ponuda → zahtjev | `friend_request_sent{source=match_end}` ÷ `friend_offer_viewed{eligible_count≥1}`, po osobi | — | 10 % | 20 % |
| Prihvatanje | `friend_request_accepted{source=match_end}` ÷ `friend_request_sent{source=match_end}`, 7 dana | — | 40 % | 60 % |
| Gost → nadimak | `profile_claimed{from=match_end, registered=false}` ÷ dodiri na Dodaj gosta bez profila | — | 60 % | 80 % |
| Bazen | prosjek `profiled_humans ÷ human_count`, `match_started` sa `human_count≥2` | ~14 % | 30 % (8 sed.) | 40 % |
| Pozivači | unique osobe sa `friend_invite_sent` / mjesec | 31 | 60 | 100 |
| Zaštita | (`player_blocked` + `player_reported`) ÷ 100 `friend_request_sent` | F0 | ≤ osnovica | — |
| Granica iluzije | isto kao Bazen | ~14 % | < 50 % (iznad → O8, §4.1) | — |
| Zadržavanje (sporo) | D30 igrača sa ≥ 1 prijateljem vs bez, ista kohorta `first_open` | — | samo praćenje | — |

Zadržavanje je korelacija, ne dokaz: igrači koji imaju društvo bi se vraćali i
bez feature-a. Presuda se donosi na prva četiri reda.

**Kriterij pada:** ako je poslije 8 sedmica ponuda → zahtjev < 5 % **ili**
prihvatanje < 20 %, R3 se gasi i problem se vraća u istraživanje. Najrizičnija
pretpostavka je da ljudi **žele** nastaviti sa strancem iz brze igre.

## 8. Faze

| Faza | Sadržaj | Uslov za sljedeću |
|---|---|---|
| **F0** | R0 (samo server + postojeći tokovi), na produkciji | 2 sedmice osnovice |
| **F1 server** | R1, R2, R6, R8, R14 (nedavni iz `results/`) server; testovi; staging; stari APK provjeren | E2E: dva gosta → prijatelji → poziv |
| **F1 klijent** | R3, R4, R5, R7, R8, R14 na webu i u aplikaciji (`versionCode` sljedeći) | uređaj (S10e) + web |
| **F2** | P1 po rezultatima F1 | ocjena poslije 2 sedmice |

Server ide na deploy prije weba i paketa (postojeće pravilo).
Back-compat: novo polje `source` na zahtjevu je opciono; profil gosta je isti
dokument kao profil naloga, pa hidracija i stari klijenti ne vide promjenu
oblika.

## 9. Otvorena pitanja

| # | Pitanje | Ko | Blokira |
|---|---|---|---|
| **O1** | Napušten profil gosta: osloboditi nadimak poslije **90 dana** bez igranja? Njegovi prijatelji ga onda više ne vide u listi. Preporuka: da, 90 dana, tiho. | vlasnik | F1 server |
| **O2** | ~~R6 spajanje ili samo upozorenje?~~ **Odlučeno 10.12.2026: spajanje** — prijateljstva, zahtjevi i blokade gosta prelaze na nalog. | vlasnik | — |
| **O3** | ~~Web i aplikacija?~~ **Odlučeno 10.12.2026: web i aplikacija** (izuzetak od „samo web"). | vlasnik | — |
| **O4** | Pravni: nadimak, avatar i prijatelji gosta su lični podaci bez e-maila. Politika privatnosti, Play Data safety, brisanje bez naloga (R8). | pravni pregled | objava F1 |
| O5 | Vidi li igrač da je njegov prijatelj gost (bez naloga)? Preporuka: ne. | dizajn | ne |
| O6 | Statistika gosta sa profilom vidljiva prijateljima (SPEC_STATISTIKA v0.3)? Preporuka: isto kao nalog. | vlasnik | ne |
| O7 | Tihi limit 100 zahtjeva/dan važi i za goste; treba li niži (npr. 30), jer se anonimni nalozi lako prave? | inženjering | ne |
| O8 | Kad udio ljudi sa profilom za stolom pređe **50 %** (vidi §4.1), kako sakriti da „bez avatara" znači bot? Kandidat: gost bez nadimka dobija avatar za stolom (bez profila i bez „Dodaj"), botovi isto po istom pravilu. Odluka se otvara tek na pragu. | vlasnik | ne (prag) |

## 10. Dizajn

Tabla **`UI_PrijateljiSaStola`** na platnu „Kartaonica · identitet"
(https://claude.ai/artifact/1DkTrJNEv2148shhQUC3de#artboard-UI_PrijateljiSaStola):

| Dio | Sadržaj | Stanje |
|---|---|---|
| 1 | R3a–R3f, poseban blok „Za stolom" | **zamijenjeno dijelom 6** |
| 2 | R4a–c, nadimak iz „Dodaj" | važi |
| 3 | R5a–c, Prijatelji i Profil za gosta, traka R7 | važi |
| 4 | R8 brisanje profila, R6 prijava na nalog (čeka O2) | važi |
| 5 | B1–B3, bot i gost bez profila za stolom i na kraju | važi (B3 prikazuje stari blok; pravilo isto) |
| 6 | V1–V5 „Dodaj" u rezultatu; V6 blok sa novim naslovom (poređenje) | **V1–V5 važe** |
| 7 | F1–F4 tab Prijatelji: nedavno za stolom, čekaju odgovor, prazna stanja | važi (R14 je P0, R15 je P1; broj na tabu i push u pravilima, R5) |

Ekrani kraja partije su različiti po igri; rezultat sa slikom/slovom i radnjom
je jedna zajednička komponenta reda koja se ugrađuje u svaki.

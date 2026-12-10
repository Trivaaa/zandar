# Kartaonica — Tablić modul (Spec v0.1, nacrt)

Dec 9, 2026 · @Igor · v0.1: odluke 1–4 iz razgovora sa vlasnikom · v0.2: prijedlozi P-1…P-9 prihvaćeni („ok idi dalje“, 9.12.2026) kao odluke 5–13

> Status: pravila potvrđena (odluke 1–13); motor na `feat/tablic-core` (faza F2), server na `feat/tablic-server` (faza F3, iza `TABLIC_ENABLED`); pravila, tutorijal i SEO vodič već su u webu, ali skriveni dok je igra `door`. Lažna vrata za Tablić su živa na početnoj od 21.11.2026 (`status: "door"` u `apps/web/lib/games.ts`, `ComingSoonSheet`, `tablic` u `UPCOMING_GAME_SLUGS`).
> Dizajn: tabla „UI · Tablić" (`UI_Tablic`) na Claude Design platnu „Kartaonica · identitet" još ne postoji. Pravi se u fazi 1, poslije potvrde pravila.
> Jezik interfejsa: ijekavica, obraćanje na „ti", rodno neutralno. Riječi „bot", „računar" i „AI" se ne pojavljuju nigdje u UI-ju (HARD RULE 5).
> Svako pravilo koje vlasnik treba da potvrdi nosi oznaku **(P-n)**. Kad se potvrdi ili promijeni, postaje **(odluka N)** u sekciji „Odluke", kao u `docs/remi-spec.md` i `docs/bela-spec.md`.

## Problem

Tablić je kartaška igra koju ljudi u regionu znaju iz kafane, sa porodičnog stola i iz školskih odmora. Kartaonica ga danas nema. Najbliži nam je Žandar, koji ljudi često zovu „tablić“, a i aplikacija se nekad zvala „Tablić - Žandar“. Igrač koji traži pravi Tablić zato očekuje da ga nađe kod nas.

Interes je izmjeren lažnim vratima, za 30 dana do 9.12.2026 (PostHog, samo produkcija):

| | Vidjelo | Dodirnulo | Prijavilo se |
| --- | --- | --- | --- |
| Tablić | 2.424 | 382 (16 %) | 32 |
| Remi (prije izdanja) | 1.655 | 433 (26 %) | 56 |

Tablić je drugi po interesu, poslije Remija. Ljudi ga dodiruju rjeđe, ali je kartica viđena kod najviše igrača.

Konkurencija postoji (Tablić Masters, Tablić by Milivojević, Tablic.io; vidi `docs/KONKURENCIJA_MONETIZACIJA.md`). Prednost prvog na tržištu ovdje nemamo (`docs/BUSINESS_CASE.md`). Razliku mogu napraviti tri stvari: **pravila kakva ljudi igraju kod kuće**, žive partije sa prijateljima preko linka i osjećaj stola koji već imaju ostale naše igre.

Rizik je, po važnosti:

1. **Pravila.** Tablić ima malo pravila, ali se ona razlikuju od društva do društva: kome ide ostatak stola, kako se broje table, da li je nošenje obavezno, koliko vrijedi as. Igrač koji zna Tablić pogrešno pravilo vidi već u prvoj ruci i ne vraća se.
2. **Biranje nošenja.** Jedna karta u Tabliću nosi više grupa odjednom (9 nosi 4+5 i 6+3). U Žandaru se bira jedna grupa. Ekran mora pokazati najbolje nošenje odmah, a izmjenu omogućiti bez muke.
3. **Osjećaj.** Tablić je brza igra puna malih trenutaka („tabla!"). Ako potez izgleda kao obična tabela, igra je dosadna. Prelazi su dio proizvoda, ne ukras.

## Ciljevi

| # | Cilj | Kako znamo |
| --- | --- | --- |
| G1 | Igrač koji zna Tablić ne nailazi na pogrešno pravilo | < 3 utiska sa temom pravila na 100 odigranih partija u prve 2 sedmice (Pošalji utisak sa stola i QA); 0 odbijenih legalnih poteza u simulaciji |
| G2 | Prijavljeni kroz lažna vrata probaju igru | ≥ 30 % prijavljenih za Tablić (32 u PostHogu, plus adrese u `_signups`) započne partiju u 14 dana od mejla (`utm_campaign=tablic_launch`) |
| G3 | Partije se završavaju | ≥ 70 % započetih brzih partija završi (`match_ended`, `end_reason: completed`, bez `left`/`afk`) |
| G4 | Brza partija traje koliko obećava kartica (15 min) | Medijan brze partije do 51 je 12–18 min: prvo u simulaciji, pa iz stvarnog `match_ended` |
| G5 | Tablić zadržava igrače | Pragovi iz `docs/PMF_PLAN.md` za kohortu kojoj je prva igra Tablić: D1 35 % / D7 15 % / D30 6 %, n ≥ 100, odvojeno po platformi |

## Van opsega (V1)

- **3 igrača** **(odluka 2)**. Rjeđe se igra, a zadnje dijeljenje je po 4 karte (4 + 6 + 6 + 4 = 52). Motor ga ne smije onemogućiti (`playerCount` je parametar), ali se ne nudi.
- **Proglašenje pobjede usred ruke** („dosta, imam 101"; netačna tvrdnja gubi). Rezultat se gleda samo na kraju ruke. Lokalno postoji, ali traži brojanje u glavi, što aplikacija radi umjesto igrača.
- **Ograničavanje tabli pri kraju partije** (ne broje se od 7. ruke ili samo do 90) **(odluka 4)**.
- **Tablić sa 40 karata** (slovenska varijanta bez slika) i druge varijante. Jedna pravila, ona iz ovog speca.
- **Kućna pravila koja bira igrač**, osim cilja partije. Ostali parametri ostaju u konfiguraciji, ali se izbor ne nudi (kao Remi prije odluke 13). Ako utisci pokažu da društva igraju drugačije, sljedeći korak je `TablicHouse`.
- **Rang, Liga, žetoni i ulozi.** Statistika (F0) bilježi i Tablić od prvog dana. Žetoni ostaju kozmetički (HARD RULE 8).
- **Preuzimanje mjesta botom kad igrač ode** (PRD §38.4). Važe postojeća pauza i glasanje, kao u Raubu, Beli i Remiju.
- **Novi događaji analitike.** Dovoljni su postojeći, uz `game: "tablic"`.

## Korisničke priče

**Igrač koji zna Tablić (glavna publika)**
- Kao igrač koji Tablić igra u društvu, hoću da pravila budu ona koja znam, da ne moram učiti „aplikacijsku" verziju.
- Kao igrač, hoću da jednom kartom nosim više grupa odjednom, kao za stolom, da ne gubim karte zato što ekran zna samo jednu grupu.
- Kao igrač, hoću da mi igra odmah pokaže najbolje nošenje za kartu koju sam izabrao, a da ga mogu promijeniti ako hoću drugačije.
- Kao igrač, hoću da se tabla vidi i proslavi, jer je to vrhunac poteza.
- Kao igrač, hoću da vidim koliko tabli ima ko i koliko je bodova ostalo do cilja.
- Kao igrač, hoću da na kraju ruke vidim kako su se bodovi skupili (karte, velika, mala, slike i desetke, table), da mogu provjeriti račun.

**Nov igrač**
- Kao igrač koji Tablić zna samo površno, hoću kratko objašnjenje sa primjerima (zbir, as, više grupa, bodovi) prije prve partije, da ne gubim zato što ne znam pravila.
- Kao nov igrač, hoću da me igra ne pusti da odigram neispravno nošenje i da mi kaže zašto („3 + 5 nije 9").

**Društvo (privatni sto)**
- Kao domaćin, hoću da biram 2 ili 4 igrača i cilj 51 ili 101, da igramo kao kod kuće.
- Kao igrač u paru, hoću da partner sjedi naspram mene i da se naše karte i table broje zajedno.

**Prijavljeni kroz lažna vrata**
- Kao igrač koji je ostavio adresu za Tablić, hoću da dobijem javljanje kad igra izađe i da me link vodi pravo do igre.

**Rubni slučajevi**
- Kao igrač kome istekne vrijeme, hoću da igra odigra umjesto mene po pravilima, bez kazne mimo izgubljenog poteza.
- Kao igrač kome se prekine veza, hoću da se vratim za isti sto i nastavim sa istom rukom.
- Kao igrač, kad oba para pređu cilj ili su izjednačeni, hoću da jasno piše ko je pobijedio ili da se igra još jedna ruka.

## Pravila igre (nacrt)

Izvor je Pagat (Srbija, Bosna i Hercegovina, Makedonija: ista pravila), uz lokalne odluke vlasnika. Sve vrijednosti su parametri u `DEFAULT_TABLIC_RULES` (HARD RULE 7), sa komentarom `// odluka N` ili `// P-n`.

### Karte i igrači

- Francuski špil, 52 karte, bez džokera. Slike karata su već u `apps/web/public/cards/` (Žandar i Poker).
- 2 igrača, ili 4 u dva para, sa partnerom naspram **(odluka 2)**. Par ima jednu gomilu nošenih karata i jedan rezultat.

### Dijeljenje

- Djelilac miješa, 4 karte idu otvoreno na sto, a svaki igrač dobija po 6.
- Kad svi odigraju svih 6, djelilac dijeli novih 6, sve dok se špil ne potroši: kod 2 igrača 4 dijeljenja (4 + 8 × 6 = 52), kod 4 igrača 2 dijeljenja (4 + 8 × 6 = 52). Sto se između dijeljenja ne dira.
- Igra ide na desno, kao u ostalim našim igrama. Prvi igra igrač desno od djelioca **(odluka 5)**.
- Prvog djelioca bira server nasumično, a poslije djelilac kruži na desno, jednom po ruci.
- Nema ponovnog dijeljenja zbog izgleda početnog stola, ni kad su na stolu dvije ili više istih karata **(odluka 6)**.

### Vrijednost karata

| Karta | Vrijednost za nošenje |
| --- | --- |
| 2–10 | po broju |
| Žandar (J) | 12 |
| Dama (Q) | 13 |
| Kralj (K) | 14 |
| As (A) | 1 ili 11 |

Boja ne igra ulogu u nošenju. As vrijedi 1 ili 11 i za kartu iz ruke i za as na stolu. Vrijednost se bira **za svaku grupu posebno**, ali jedna karta u istom potezu ima samo jednu vrijednost **(odluka 7)**.

### Potez

Na potezu igrač igra jednu kartu iz ruke.

- **Nošenje:** karta nosi sa stola kartu iste vrijednosti ili grupu karata čiji je zbir jednak njenoj vrijednosti. Primjer: Dama (13) nosi damu, ili 8 + 5, ili 10 + 3, ili 6 + 4 + 3.
- **Više grupa odjednom:** jedna karta nosi više odvojenih grupa u istom potezu, a svaka karta stola ide u najviše jednu grupu. Primjer (Pagat): sa A, 3, 6, 7, 8, D na stolu, 9 nosi (A + 8) i (3 + 6). Sa 2, 3, 4, 7 na stolu, 9 nosi 2 + 3 + 4 ili 2 + 7, ali ne oboje, jer bi se dvojka brojala dvaput.
- Odigrana karta i sve nošene karte idu na gomilu igrača (ili para).
- **Spuštanje:** karta koja ništa ne nosi ostaje otvorena na stolu.
- **Nošenje nije obavezno.** Igrač smije nositi samo dio mogućih grupa, ili spustiti kartu i kad bi mogao nositi **(odluka 8)**. Tako se igra po tradiciji (na primjer, karta se spusti da se partneru sačuva druga ista). **Ovo je razlika od Žandara**, gdje je nošenje obavezno, pa je tutorijal i pravila kažu izričito.

### Tabla

- Ko jednim potezom odnese sve karte sa stola pravi **tablu**, koja nosi +1 bod.
- Tabla se ne broji kad sto očisti zadnja karta ruke, tj. zadnja karta posljednjeg dijeljenja **(odluka 4)**. Karte se nose normalno, samo nema +1.
- Table se broje do kraja partije, bez ograničenja pri kraju **(odluka 4)**.
- Table se upisuju u trenutku kad se naprave i vide se u traci rezultata.

### Kraj ruke

- Ruka je gotova kad se špil potroši i svi odigraju sve karte.
- Karte koje ostanu na stolu dobija **zadnji koji je nosio** (igrač ili par), bez table **(odluka 1)**. To je najčešće lokalno pravilo, a ovako radi i Žandar (`finishHand`, `lastCapturePlayerId`).
- Ako u cijeloj ruci niko nije nosio, ostatak dobija djelilac **(odluka 9)**. U stvarnoj igri se to praktično ne dešava, ali motor mora imati odgovor.

### Bodovanje ruke

| Šta | Bodova |
| --- | --- |
| Svaki as, kralj, dama i žandar | 1 (ukupno 16) |
| 10 ♠, 10 ♥, 10 ♣ | po 1 (ukupno 3) |
| 10 ♦ („velika") | 2 |
| 2 ♣ („mala") | 1 |
| Najviše karata (27 ili više) | 3; kod 26:26 niko |
| Svaka tabla | 1 |

U jednoj ruci se podijeli 25 bodova (16 + 3 + 2 + 1 + 3), plus table.

### Kraj partije

- Cilj: brza igra **do 51**, privatni sto **51 ili 101** po izboru domaćina **(odluka 3)**. Podrazumijevano za privatni sto je 101, jer društvo koje pravi sto igra „pravu" partiju **(odluka 12)**.
- Rezultat se gleda samo na kraju ruke. Ako je bar jedan igrač (ili par) na cilju ili preko, pobjeđuje najviši zbir.
- Ako su najviši zbirovi jednaki, igra se još jedna ruka, dok neko ne bude ispred **(odluka 10)**.

### Pravila za potvrdu

| # | Pravilo | Prijedlog | Alternativa | Odluka |
| --- | --- | --- | --- | --- |
| P-1 | Smjer igre i ko prvi igra | Na desno, kao ostale igre; prvi je desno od djelioca | Na lijevo (Pagat, Srbija: suprotno od kazaljke) | Prijedlog prihvaćen (odluka 5) |
| P-2 | Ponovno dijeljenje zbog početnog stola | Nikad | Ponovo ako su na stolu 3 ili 4 iste karte | Prijedlog prihvaćen (odluka 6) |
| P-3 | As u zbiru | 1 ili 11, birano po grupi; jedna karta jedna vrijednost po potezu | As je uvijek 1 u zbiru, a 11 samo kad nosi as | Prijedlog prihvaćen (odluka 7) |
| P-4 | Nošenje obavezno? | Nije: smiješ nositi dio ili spustiti kartu | Obavezno kao u Žandaru | Prijedlog prihvaćen (odluka 8) |
| P-5 | Ostatak kad u ruci niko nije nosio | Djeliocu | Ostaje na stolu za sljedeću ruku | Prijedlog prihvaćen (odluka 9) |
| P-6 | Izjednačenje na cilju | Još jedna ruka | Pobjeđuje onaj ko je više nosio u zadnjoj ruci | Prijedlog prihvaćen (odluka 10) |
| P-7 | Parovi u brzoj igri 2 na 2 | Nasumično; na privatnom stolu po redu ulaska (kao Bela, odluka 15), domaćin može zamijeniti | Uvijek po redu ulaska | Prijedlog prihvaćen (odluka 11) |
| P-8 | Podrazumijevani cilj privatnog stola | 101 | 51 | Prijedlog prihvaćen (odluka 12) |

## Tok meča i stanja

1. **Ulazak:** Quick Play (jedan dodir sa početne; ekran „Miješamo špil" kao ostale igre) ili privatni sto (`/create?game=tablic`, lobi, poziv prijateljima). Brza igra popunjava prazna mjesta botovima.
2. **Dijeljenje:** 4 karte na sto, po 6 u ruke.
3. **Potezi:** igrač na potezu ima rok, kao u Žandaru. Kad rok istekne, `autoplay` odigra po pravilima (najbolje nošenje, inače spuštanje najslabije karte).
4. **Novo dijeljenje** kad se ruke isprazne, dok traje špil.
5. **Kraj ruke:** ostatak stola ide zadnjem koji je nosio, pa slijedi obračun ruke.
6. **Sljedeća ruka:** dugme hosta „Sljedeća ruka" sa odbrojavanjem, kao Žandar, Raub i Bela. Sam sa botovima ide automatski, a rok od 10 min za sto bez reakcije važi po `afk.ts` (`stallApplies`).
7. **Kraj partije:** pobjednik, konačni rezultat, red statistike (`MatchStatsRow`), Igraj ponovo / Revanš.
- **Prekid veze:** pauza i glasanje kao u ostalim igrama. Jedan čovjek sa botovima: pauza do 10 min (`soloWithBots`), pa prekid bez glasanja.
- **Izlazak:** potvrda „Napusti partiju?", ostalima odmah pauza. U analitici `abandoned` + `left: true`.

## UI i prelazi

Tablić ne uvodi nov vizuelni jezik. Sve stoji na istim temeljima kao Žandar, Raub, Bela i Remi:

- `.felt-stage` sa podlogama iz `TABLE_THEMES` (bira ih onaj ko pravi sto), `PlayerSeat` (avatar, ime, pilula roka iznad avatara), `PlayerHand` (lepeza, prevlačenje `useCardDrag`), sto u stilu `TableSurface`, `DeckPile`, `GameMenuSheet` (dugme gore lijevo, crveno „Napusti partiju"), `TableSoundButton`, `ReactionFab`.
- Traka rezultata gore, kao `ScoreBar`: zbir po igraču ili paru, cilj („do 51") i table kao crtice (II, III…).
- Uspravno na telefonu (6 karata u ruci staje kao u Žandaru). Desktop dobija centriran sto sa tamnim okvirom.
- CSS je blok `.felt-stage[data-game="tablic"]` na kraju `apps/web/app/felt.css`, u `layer(components)`, bez novih tokena. Boja igre `--game-tablic-1/2` već postoji.
- Pregled `/dev/tablic?s=…&n=2|4` sa stanjima iz pravog motora, kao `/dev/remi`.

### Biranje nošenja (glavni UX problem)

1. **Dodir karte u ruci** podigne kartu. Klijent izračuna nošenja istom funkcijom koju koristi server (`tablicCaptureOptions`) i **odmah označi najbolje**: najviše bodova, pa najviše karata, pa tabla. Svaka grupa dobija svoj obrub, a red uputstva kaže šta će se desiti („Nosiš 4 + 5 i 6 + 3 · Tabla!").
2. **Dodir karte na stolu** dodaje ili skida tu grupu. Ako karta može u više grupa, ponudi se sljedeća ispravna podjela, kao kod biranja opcije u Žandaru.
3. **Drugi dodir iste karte ili prevlačenje na sto** odigra potez sa označenim nošenjem. Kad ništa nije označeno, karta se spušta.
4. **Neispravan izbor** se ne šalje. Karta se kratko trese, a red uputstva kaže zašto („3 + 5 nije 9").
5. Kad karta ništa ne može nositi, red uputstva kaže „Ostaje na stolu".

Odziv na dodir je ≤ 100 ms, bez skoka rasporeda. Na 360×640 i 390×844 mjeri se CDP-om, pa provjerava na uređaju.

### Prelazi (glatko i zabavno)

Animiraju se samo `transform` i `opacity`, trajanja su tokeni `--t-*`/`--d-*`, a reduced-motion ih skraćuje. Duhovi karata lete na `document.body` (`apps/web/lib/flyAnimation.ts`).

| Trenutak | Šta se vidi | Postojeći dio |
| --- | --- | --- |
| Dijeljenje | Karte lete iz špila jedna po jedna, 4 na sto pa u ruke | `dealFromDeck` |
| Potez | Karta leti iz ruke (ili sa sjedišta protivnika) na sto | `flyCardFromHand` |
| Nošenje | Karta sleti na grupu, grupe zasvijetle jedna za drugom, kratko zadržavanje, pa sve klizi na gomilu nosioca | `useTableBeat` (land → hold → collect), `collectCardsToSeat` |
| **Tabla** | Zlatni talas preko sukna, natpis „TABLA!" iznad nosioca, +1 skoči u traku, zvuk i kratka vibracija | nov efekat; zvuk kroz postojeći zvučni sloj |
| Novo dijeljenje | Kratka pauza, pa dijeljenje bez praznog ekrana | `dealFromDeck` |
| Ostatak | Preostale karte lete zadnjem koji je nosio, uz natpis „Ostatak → Ime" | `collectCardsToSeat` |
| Obračun ruke | Redovi se broje jedan po jedan (Karte 3, Velika 2, Mala 1, Slike i desetke, Table), zbir raste do novog rezultata | obrazac `ScoreDetails` |
| Pobjeda | Kraj partije sa istaknutim pobjednikom | postojeći završni ekrani |

Tempo je `TABLIC_PACE` u `packages/game-core/src/tablic/pace.ts`, a dijele ga server i klijent (obrazac `REMI_PACE` / `resolveRemiPace`). Server pokreće sat sljedećeg igrača tek kad se prikaz poteza završi, pa botov potez nikad ne „preskoči" animaciju. Tempo se podešava na serveru (`TABLIC_PACE_PERCENT`) i klizačima na `/dev/tablic?tune=1`.

## Tutorijal

Isti sistem kao ostale igre (`docs/Specs/SPEC_TUTORIALS_AB.md`): ⓘ na kartici igre, 4 interaktivne vježbe, objašnjenje za svaki izbor, pokušaj ponovo, preskakanje, puna pravila i „Igraj" u pravu partiju. Unos `tablic` ide u `apps/web/lib/tutorials.ts`, a primjeri se u `tutorials.test.ts` provjeravaju pravim motorom (`tablicCaptureOptions`, `scoreTablicHand`).

**Cilj:** „Nosi karte zbirom, čisti sto i skupi više bodova."

**Tri osnove:** (1) karta nosi istu vrijednost ili zbir; (2) Ž 12, D 13, K 14, as 1 ili 11; (3) bodove nose slike, asovi, desetke, mala i velika, najviše karata i table.

| # | Vježba | Situacija | Tačan izbor | Šta uči |
| --- | --- | --- | --- | --- |
| 1 | Zbir i slike | U ruci dama; na stolu 8, 5, 3, 9 | 8 + 5 | Dama vrijedi 13. Pogrešni izbori: 9 + 3 (12, to bi nosio žandar), samo 8 |
| 2 | As je 1 ili 11 | U ruci as; na stolu 6, 5, 2 | 6 + 5 | As kao 11 nosi 6 + 5. Kao 1 ovdje ništa ne nosi |
| 3 | Više grupa i tabla | U ruci 9; na stolu 4, 5, 6, 3 (usred ruke) | 4 + 5 i 6 + 3 | Jedna karta nosi dvije grupe, sto je čist: tabla +1. Napomena: nošenje nije obavezno, ali ovdje se isplati |
| 4 | Koliko nosi gomila | Nošeno: 10 ♦, as, 2 ♣, 7 | 4 boda | Velika 2, as 1, mala 1, sedmica 0 |

**Sažetak poslije vježbi:** najviše karata nosi 3; ostatak na kraju ruke dobija zadnji koji je nosio; tabla zadnjom kartom ruke ne važi; partija ide do 51 (privatni sto 51 ili 101).

Tutorijal ulazi u A/B `game-help-v1` kao ostale igre: ⓘ samo u grani B. Test `findTutorial("tablic") === null` se mijenja, a test broja vježbi traži 4. Pregled: `/dev/tutorial?game=tablic`.

Puna pravila su `TablicRulesBody` u `RulesModal` i SEO stranica `/pravila/tablic` (`lib/seo.ts`, `components/seo/GameGuide.tsx`).

## Botovi

- `selectTablicBotMove(view)` prima samo `TablicPlayerView`: svoju ruku, sto, broj karata drugih, nošene karte (javne) i rezultat. Nikad tuđu ruku ni špil.
- Igra samo ispravne poteze (HARD RULE 2). Odluka ide po vrijednosti nošenja (bodovi, karte, tabla) minus rizik: koliko je vjerovatno da sljedeći igrač napravi tablu ili nosi bodove sa onoga što ostaje na stolu. Na primjer, ne ostavlja jednu kartu ili mali zbir koji se lako čisti.
- Viši nivo pamti odigrane karte (koliko je još dama u igri) i čuva kartu za partnera u 2 na 2.
- Težine su u `TABLIC_BOT_CONFIGS`: partner čovjeka igra pun bot bez namjernih grešaka (kao Bela, odluka 21), a protivnik je slabiji. Ne pamti odigrane karte i u 25 % poteza bira nasumično između tri najbolja **(odluka 14)**. Vrijeme razmišljanja je konfiguracija, 0,8–2,5 s. Bot nikad ne pokreće AFK ni sat poteza (HARD RULE 4).
- `isBot` i `botProfile` nikad ne idu klijentu (HARD RULE 3).

## Tehnička arhitektura

Tablić je **poseban modul**, kao Remi i Bela. **Žandar kod se ne mijenja** (HARD RULE 9): `capture.ts` ostaje sa jednom grupom po potezu i žandarom koji čisti sto.

| Sloj | Šta | Gdje |
| --- | --- | --- |
| Tipovi | `TablicRules`, `TablicGameState` (samo server), `TablicPlayerView`, `TablicAction { cardId, captureIds[] }`, `TablicPace`, `TablicGamePayload` | `packages/shared-types/src/tablic.ts` |
| Motor | `config`, `capture` (podjela izabranih karata u odvojene grupe sa istim zbirom, uz as 1/11; backtracking je dovoljan za ≤ ~14 karata na stolu), `match` (dijeljenje, potez, tabla, ostatak, obračun, cilj), `view`, `bot`, `pace`, `simulate`, `testkit` | `packages/game-core/src/tablic/` + `scripts/simulate-tablic.ts` (`simulate:tablic`) |
| Ponovna upotreba | `createDeck`, `shuffle`/seeded rng, `getCapturePileId`, `getPlayerLeftOfDealer`, `getNextPlayerWithCards`; obrazac iz `scoring.ts` (`getSingleWinner`, `findOwnerOfCard` danas nisu izvezene, pa se izvoze ili prepišu u modulu, bez promjene Žandara) | `packages/game-core/src/` |
| Server | `TablicTables` (`start`, `startIfFull`, `act`, `nextHand`, `rematch`, `leave`, `onDisconnect`, `rearm`), socket `tablic:action`, `LobbyRoom.tablic` (nikad `gameState`), `release.ts` (`TABLIC_ENABLED`) | `apps/server/src/tablic/` |
| Web | `TablicScreen`, `TablicParts`, `TablicRules`; `lib/tablicView.ts`, `tablicBeat.ts`, `useTablicBeat.ts`, `tablicRelease.ts` | `apps/web/components/tablic/`, `apps/web/lib/` |

**Mjesta za nov `GameId`:**
- `GAME_IDS`, `parseGameId`, `GAME_PROTOCOL` (`"tablic:1"`), `clientSupportsGame`. Stari klijent dobija 426 / `UPDATE_REQUIRED`.
- Unije igara u analitici (`shared-types`), `ads.ts`.
- Server: `/create`, quickplay, start, `activeTable`, `tableWatch`, `profile/*` (statistika i ishodi), `afk.ts`, `analytics.ts`.
- Web: `clientGames`, `liveGames`; `games.ts` (`status: "door"` → `"live"`, `hasRules: true`, `UPCOMING_GAMES` bez Tablića); `startQuickPlay`, `/create`, `RoomScreen`, `RulesModal`; `HomePage` (skinuti izuzetke za `tablic` u tutorijalu i Igraj); Profil → Moje igre (cilj 51/101); `FeedbackForm`; `AdsAdmin`; SEO.
- Lažna vrata se gase istim izdanjem: `tablic` izlazi iz `UPCOMING_GAME_SLUGS` tek kad su prijave izvezene, jer server mora i dalje primati stare klijente koji šalju prijavu.

**Izdanje:**
- Prekidač `tablicLive`: staging i dev uključeno, produkcija tek uz `NEXT_PUBLIC_TABLIC=1` (Vercel i `TARGETS.prod` u `build-mobile.mjs`). `TABLIC_ENABLED` na serveru blokira samo nove stolove.
- Oznaka BETA, prozor pri prvom ulasku i dugme za grešku na stolu, kao Bela i Remi.
- Web i aplikacija **(odluka 13)**: lažna vrata su već u aplikaciji, pa igrač tamo očekuje igru. Aplikacija je dobija sa sljedećim paketom (`versionCode` 22 ili veći).
- Back-compat: polje koje nedostaje u snapshotu znači podrazumijevano ponašanje (deploy = restart = hidracija).

## Edge caseovi

| Slučaj | Ponašanje |
| --- | --- |
| Karta nosi na više načina | Predloženo je najbolje; igrač mijenja dodirom; server prihvata svaku ispravnu podjelu |
| Isti as u dvije grupe ili kao 1 i 11 u istom potezu | Neispravno: jedna karta, jedna grupa, jedna vrijednost |
| Izabrane karte se ne mogu podijeliti u ispravne grupe | Server odbija (`INVALID_CAPTURE`), klijent ne šalje; log odbijenih akcija |
| Prazan sto | Karta se samo spušta |
| Zadnja karta ruke čisti sto | Karte se nose, tabla ne |
| Niko nije nosio cijelu ruku | Ostatak djeliocu (P-5) |
| 26:26 karata | Niko ne dobija 3 |
| Oba igrača ili para preko cilja | Pobjeđuje viši zbir |
| Jednak zbir na cilju | Još jedna ruka (P-6) |
| Rok poteza istekne | `autoplay`: najbolje nošenje, inače spuštanje najslabije karte |
| Prekid veze usred leta karte | Stanje je serversko; povratak crta sto bez ponavljanja animacije |
| Restart servera usred ruke | Hidracija iz snapshota, `rearm` botova i sata |
| Stari APK bez `"tablic:1"` | Ne vidi Tablić kao živu igru; pozivnica traži ažuriranje |
| Izlazak u 2 na 2 | Pauza i glasanje; partneru se ne pripisuje napuštanje |

## Metrike

**Rani pokazatelji (prva sedmica, PostHog, samo produkcija):**
- Dodir kartice → `match_started` (ranije `fake_door_tapped` 16 %).
- Tutorijal: otvoren / završen / „Igraj" iz tutorijala (`tutorial_action`, `game: "tablic"`).
- Vrijeme od dodira do prvog poteza.
- Udio završenih brzih partija (G3) i medijan trajanja (G4).
- Odbijene akcije po partiji (serverski log; cilj ≈ 0).

**Kasni pokazatelji (2–6 sedmica):**
- D1 / D7 / D30 kohorte kojoj je Tablić prva igra (G5), po platformi i izvoru.
- Partije po igraču u 7 dana, udio Tablića u svim partijama.
- Prijavljeni koji su igrali (G2, `utm_campaign=tablic_launch`).
- Utisci sa temom pravila na 100 partija (G1).

Čita se po pravilima iz `docs/PMF_PLAN.md` (n ≥ 100 po kohorti, bez zaključaka na manjem uzorku).

## Faze i vremenski okvir

| Faza | Šta | Gotovo kad |
| --- | --- | --- |
| F0 | Pravila: ovaj spec, potvrda P-1…P-9 | Sve P-n imaju odluku |
| F1 | Tabla `UI_Tablic` (sto 2P i 4P, biranje nošenja, tabla, obračun, kraj partije) | Vlasnik odobrio tablu |
| F2 | Motor + bot + simulacija | 10.000 mečeva × 2P/4P × 51/101: 0 grešaka u kartama, 0 odbijenih akcija, 25 bodova + table po ruci, medijan trajanja izmjeren |
| F3 | Server | Testovi + E2E (Quick Play → ruke → restart usred ruke → kraj partije) |
| F4 | Web ekran + prelazi | `/dev/tablic`, CDP 360×640 / 390×844 / desktop, E2E u pregledaču, 0 grešaka u konzoli |
| F5 | Tutorijal, pravila, SEO | `tutorials.test.ts` prolazi sa pravim motorom, `/dev/tutorial?game=tablic` |
| F6 | Paket aplikacije | AAB sa `"tablic:1"`, staging APK na uređaju |
| F7 | Izdanje | Staging BETA → uređaj → produkcija → mejl prijavljenima (Resend, `utm_campaign=tablic_launch`, **tek uz odobrenje vlasnika**) |

F1 i F2 idu paralelno, a F4 čeka obje.

## Otvorena pitanja

| Pitanje | Ko | Blokira |
| --- | --- | --- |
| Ulazi li Tablić u A/B `game-help-v1` ako test na produkciji već traje (nova igra mijenja test) | podaci | F5 |
| Zvuk i vibracija za tablu: nov zvuk ili postojeći | dizajn | F4 |
| Stopa pobjeda ljudi protiv protivnika iz brze igre poslije izdanja (cilj: igra je izazov, ali se dobija; simulacija daje 65 % za bota „početnika") | podaci | poslije F7 |
| Redoslijed na početnoj kad Tablić postane živ (`WEB_FIRST_VISIT_ORDER`) | vlasnik | F7 |

## Odluke

| # | Datum | Odluka | Zašto |
| --- | --- | --- | --- |
| 1 | 9.12.2026 | Ostatak stola na kraju ruke dobija zadnji koji je nosio, bez table | Najčešće lokalno pravilo (BiH, Srbija, Hrvatska); ovako radi i Žandar. Pagat navodi djelioca, ali se to po kućama rjeđe igra |
| 2 | 9.12.2026 | Prva verzija: 2 igrača i 4 u parovima (partner naspram); 3 igrača kasnije | Klasični oblici; 3 igrača se rjeđe igra i traži drugačije dijeljenje |
| 3 | 9.12.2026 | Brza igra do 51; privatni sto 51 ili 101 | Brza partija blizu 15 minuta koje obećava kartica; 101 ostaje za „pravu" partiju |
| 4 | 9.12.2026 | Table se broje uvijek, osim kad sto očisti zadnja karta ruke | Najjednostavnije i najčešće; Pagatova ograničenja pri kraju se ne rade |
| 5 | 9.12.2026 | Igra na desno; prvi je desno od djelioca (P-1) | Dosljedno sa ostalim igrama u aplikaciji |
| 6 | 9.12.2026 | Nema ponovnog dijeljenja zbog početnog stola (P-2) | Opšte pravilo ga ne traži |
| 7 | 9.12.2026 | As 1 ili 11, birano po grupi; jedna karta ima jednu vrijednost u potezu (P-3) | Pagat; ovako se igra |
| 8 | 9.12.2026 | Nošenje nije obavezno (P-4) | Tradicija; razlika od Žandara se objašnjava u tutorijalu |
| 9 | 9.12.2026 | Ako u ruci niko nije nosio, ostatak dobija djelilac (P-5) | Motor mora imati odgovor |
| 10 | 9.12.2026 | Jednak najviši zbir na cilju: još jedna ruka (P-6) | Pagat |
| 11 | 9.12.2026 | Parovi u brzoj igri nasumično; privatni sto po redu ulaska (P-7) | Kao Bela |
| 12 | 9.12.2026 | Privatni sto podrazumijevano do 101 (P-8) | Društvo igra „pravu“ partiju |
| 13 | 9.12.2026 | Web i aplikacija (P-9) | Lažna vrata su već u aplikaciji |
| 14 | 10.12.2026 | Brza igra je 1 na 1, a 2 na 2 igrač bira u Profil → Moje igre → Tablić (cilj ostaje 51). Protivnik u brzoj igri je slabiji: protiv početnika pobjeđuje 65 % (1 na 1) i 67 % (2 na 2), umjesto 85–87 % | 1 na 1 je najbrži sto, a izbor stoji tamo gdje i cilj Bele. Protivnik koji gotovo uvijek pobjeđuje tjera nove igrače (Žandar, changelog 216) |
| 15 | 10.12.2026 | Brza igra i privatni sto su podrazumijevano 2 na 2; 1 na 1 igrač bira (Profil → Moje igre → Tablić, odnosno na `/create`). Zamjenjuje „brza igra je 1 na 1" iz odluke 14; oslabljen protivnik ostaje | Odluka vlasnika: Tablić se kod nas najčešće igra u četvoro |

## Izvori

- Pagat, „Tablić, Tabinet" — https://www.pagat.com/fishing/tablic.html (Srbija detaljno; BiH i Makedonija „ista pravila"; varijante za table, 3 igrača i 40 karata).
- Wikipedia, „Tablanette" (srodna igra, ista osnova).
- PostHog, `fake_door_viewed` / `fake_door_tapped` / `fake_door_signup` po igri, 30 dana do 9.12.2026.
- `docs/KONKURENCIJA_MONETIZACIJA.md`, `docs/BUSINESS_CASE.md`, `docs/remi-spec.md`, `docs/Specs/SPEC_TUTORIALS_AB.md`, `docs/CHANGELOG.md` (unos 212, lažna vrata).

## Nalaz simulacije (9.12.2026, samo botovi, faza F2)

`pnpm --filter @zandar/game-core simulate:tablic -- --matches 10000 --players 2|4 --target 51|101`. Trajanje je model: prikaz po `TABLIC_PACE`, razmišljanje botova i jedan čovjek sa 5 s po potezu i 8 s po ruci.

| | Ruke (medijan) | Table po ruci | Trajanje, medijan (p10–p90) |
| --- | --- | --- | --- |
| 1 na 1 do 51 | 4 | 1,7 | 14,9 min (11,2–15,0) |
| 1 na 1 do 101 | 8 | 1,7 | 29,6 min (26,0–30,0) |
| 2 na 2 do 51 | 4 | 2,1 | 12,2 min (9,2–12,4) |
| 2 na 2 do 101 | 7 | 2,1 | 21,6 min (21,3–24,6) |

- 40.000 mečeva: 0 grešaka u kartama, 0 grešaka u bodovima (svaka ruka 25 ili 22 + table), 0 odbijenih poteza, 0 zaglavljenih. Odluka bota u prosjeku traje 0,1 ms, a najduža 16 ms.
- Brza igra do 51 je u okviru G4 (12–18 min) i za 1 na 1 i za 2 na 2 (odluka 3 potvrđena mjerenjem). Partija do 101 traje 22–30 min.
- Strane pobjeđuju podjednako (49–51 %), pa prvi na potezu nema prednost.
- **Za odluku prije izdanja:** isti bot protiv „početnika" (pohlepan, bez straha od table, bez pamćenja; `--novice`) pobjeđuje u 85 % partija do 51. Pravi nov igrač je vjerovatno između ta dva. Protivnik u brzoj igri je zato oslabljen (odluka 14, changelog 282): 65 % / 67 % protiv početnika. Poslije izdanja to treba provjeriti utiscima i stopom pobjeda ljudi. Težine su u `TABLIC_BOT_CONFIGS`.

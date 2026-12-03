# Kartaonica — Remi modul (Spec v0.1, nacrt)

Nov 29, 2026 · @Igor · v0.1: odluke 1–8 iz razgovora sa vlasnikom, pravila P-1…P-24 čekaju potvrdu · v0.2: poređenje sa 5 izvora (sekcija „Izvori"), odluke 9–16, P-18 dopunjen, P-25 i P-26 dodati

> Status: nacrt, bez koda. Lažna vrata za Remi su živa na početnoj (`status: "door"` u `apps/web/lib/games.ts`).
> Dizajn: tabla „UI · Remi" (`UI_Remi`) na Claude Design platnu „Kartaonica · identitet" još ne postoji — pravi se u fazi 2, poslije potvrde pravila.
> Jezik interfejsa: ijekavica, obraćanje na „ti", rodno neutralno. Riječi „bot", „računar" i „AI" se ne pojavljuju nigdje u UI-ju (HARD RULE 5).
> Svako pravilo koje vlasnik treba da potvrdi nosi oznaku **(P-n)**. Kad se potvrdi ili promijeni, postaje **(odluka N)** u sekciji „Odluke", kao u `docs/raub-spec.md` i `docs/bela-spec.md`.

## Problem

Remi je jedna od najpoznatijih kartaških igara u regionu i igra se u društvu, porodično i u kafani. Kartaonica ga danas nema, a lažna vrata pokazuju najjači interes od svih najavljenih igara: tapnulo je 22 % onih koji su ih vidjeli (290/1.326), na Androidu 35 % (164/467), na webu 15 % (129/871). Tablić je za poređenje 13 %. Remi je zato i test za H12: da li nova igra dovodi nove ljude ili samo seli postojeće.

Konkurencija: ludara.com ima online Remi sa skoro istim pravilima i tokom poteza („Vuci › Spusti › Baci", dugme „Vrati"), igra se protiv 1–3 protivnika ili sa prijateljima preko linka. Nije u `KONKURENCIJA_MONETIZACIJA.md`.

Rizik je u dvije stvari, i ovim redom važnosti:

1. **Pravila.** Remi ima više varijanti od svih igara koje imamo (prag otvaranja, gomila, džoker, zatvaranje iz ruke, bodovanje, vrijednost asa). Igrač koji zna Remi pogrešno pravilo vidi u prvoj ruci i ne vraća se. Pravila moraju biti tačna prije nego što počne crtanje ekrana.
2. **Ekran.** U ruci je 14–15 karata (Bela 8, Žandar i Raub 4), a na stolu se gomilaju kombinacije svih igrača. Na 360 px uspravno to ne staje čitko. Zato je Remi prva igra koju igramo položeno (vidi „UI").

## Ciljevi

| # | Cilj | Kako znamo |
| --- | --- | --- |
| G1 | Igrač koji zna Remi ne nailazi na pogrešno pravilo | < 2 prijave „pogrešno pravilo" na 100 odigranih mečeva u prve 2 sedmice (Pošalji utisak sa stola + QA); 0 odbijenih legalnih poteza u simulaciji |
| G2 | Cijela ruka i sto staju na telefon | 15 karata, sve kombinacije na stolu, gomila, špil i rezultat bez skrola na 640×360 položeno (CDP mjerenje, pa uređaj) |
| G3 | Igra jednim dodirom, kao ostale igre | Od klika do prvog dijeljenja < 4,5 s, uključujući okretanje ekrana |
| G4 | Mečevi se završavaju | Stopa napuštanja prije kraja < 20 % (Remi je duži od Rauba) |
| G5 | Remi dovodi nove ljude (H12) | ≥ 50 % Remi igrača su novi ili neaktivni 7+ dana i D1 Android ≥ 35 %, n ≥ 100, uz oglas |

## Van opsega (V1)

- **Parovi (2 na 2).** Samo svako za sebe, 2–4 igrača **(odluka 1)**.
- **Druge varijante** (otvaranje 41, Remi kanasta, Remi sa 7 karata, „Tablić-remi"). Jedna pravila, ona iz ovog speca. Parametri ostaju u konfiguraciji, ali se izbor ne nudi igraču.
- **Uspravni raspored stola na telefonu.** Remi sto na telefonu je samo položen (vidi „UI", P-22). Uspravni raspored se radi samo ako mjerenje pokaže da igrači odustaju na okretanju.
- **Ekonomija, žetoni, rang-lista, Liga.** Kao ostale igre. Statistika (F0) bilježi i Remi od prvog dana.
- **Preuzimanje mjesta botom kad igrač ode** (PRD §38.4). Važe postojeća pauza i glasanje, kao u Raubu i Beli.
- **iOS.** Nema iOS aplikacije; Safari na iPhoneu dobija samo poruku „Okreni telefon".
- **Presječena karta.** U dijelu društava karta okrenuta ispod špila pri sječenju smije se uzeti samo za zatvaranje iz ruke (−120). Ne radimo je u V1 — dijeljenje i sječenje radi server, a pravilo nije opšte.
- **Posebna zatvaranja** („Remi" A–A u jednoj boji, „Slike", „Male karte"). Kućna pravila, nisu opšta.

## Korisničke priče

**Igrač koji zna Remi (glavna publika, Android)**
- Kao igrač koji Remi igra u društvu, hoću da pravila budu ona koja znam, da ne moram učiti „aplikacijsku" verziju.
- Kao igrač, hoću da vidim cijelu ruku od 15 karata odjednom i da je mogu složiti po boji ili po broju, da kombinacije vidim na prvi pogled.
- Kao igrač, hoću da sam premjestim karte u ruci, jer slažem ruku na svoj način.
- Kao igrač prije otvaranja, hoću da vidim koliko bodova imam označeno (npr. „37 / 51"), da znam da li mogu otvoriti.
- Kao igrač, hoću da potez složim (spuštanje, doložavanje, zamjena džokera) i vratim ako sam pogriješio, sve dok ne bacim kartu.
- Kao igrač, hoću da vidim koliko karata protivnici imaju u ruci, jer to odlučuje kad treba zatvoriti.
- Kao igrač koji zatvori iz ruke, hoću da se to jasno vidi i nagradi duplo, jer je to vrhunac igre.

**Nov igrač (dolazi iz oglasa)**
- Kao igrač koji Remi zna samo površno, hoću da me igra ne pusti da odigram nelegalan potez i da mi kaže zašto („Za otvaranje treba 51, imaš 43").
- Kao igrač na telefonu, hoću da mi igra sama okrene ekran ili kaže da ga okrenem, bez traženja po podešavanjima.

**Društvo (privatni sto)**
- Kao domaćin, hoću da biram 2, 3 ili 4 igrača i način završetka (5 ruku ili ispadanje), da igramo kako smo navikli.

**Rubni slučajevi**
- Kao igrač kome istekne vrijeme usred slaganja poteza, hoću da igra završi potez umjesto mene bez gubitka karata.
- Kao igrač kome se prekine veza, hoću da se vratim za isti sto i nastavim sa istom rukom.
- Kao igrač, kad se špil potroši, hoću da igra jasno pokaže šta se dešava.

## Pravila igre (nacrt)

Sve vrijednosti su parametri u `RemiRulesConfig` (`DEFAULT_REMI_RULES`), kao kod Bele (HARD RULE 7). Kad se pravilo potvrdi, mijenja se samo podrazumijevana vrijednost, a ne kod.

### Karte i dijeljenje

- Dva francuska špila po 52 karte i 4 džokera = 108 karata **(odluka 4)**.
- Igrač desno od djelioca dobija 15 karata, ostali 14 **(odluka 4)**. On počinje i u prvom potezu ne vuče, nego odmah igra pa baca kartu.
- Igra ide na desno, suprotno od kazaljke, kao Žandar, Raub i Bela (`lib/seating.ts`) **(P-1)**.
- Prvi djelilac je nasumičan, poslije svake ruke djelilac je sljedeći na desno **(P-2)**.
- Ostatak karata je špil, licem dolje. Gomila (bačene karte) na početku je prazna **(P-3)**.

### Kombinacije

- **Kenta (niz):** 3 ili više uzastopnih karata iste boje, npr. 5♥ 6♥ 7♥ **(P-4)**.
- **Grupa:** 3 ili 4 karte iste vrijednosti, svaka druge boje. Dvije iste karte (npr. dva 7♠ iz dva špila) ne smiju u istu grupu **(P-5)**.
- **As:** u kenti ide ili na početak (A-2-3) ili na kraj (Q-K-A), nikad preko kralja (K-A-2 nije kenta) **(P-6)**.
- **Džoker** zamjenjuje bilo koju kartu. Najviše jedan džoker po kombinaciji **(P-7)**. Igrač ne bira šta džoker predstavlja: ako popunjava rupu, to je karta u rupi (7♥ Dž 9♥ = 8♥); ako je na kraju kente, ide na donji kraj (7♥ 8♥ Dž = 6♥ 7♥ 8♥); ako dolje ne može (kenta počinje asom), ide na gornji (A♥ 2♥ Dž = A♥ 2♥ 3♥) **(odluka 12)**.

### Vrijednost karata

| Karta | Pri otvaranju | U ruci na kraju ruke (kazna) |
| --- | --- | --- |
| 2–10 | po broju | po broju |
| J, Q, K | 10 | 10 |
| As | 1 u A-2-3, 10 u Q-K-A i u grupi asova **(P-9)** | 10 **(P-9)** |
| Džoker | vrijednost karte koju predstavlja **(odluka 2)** | 20 **(odluka 4)** |

### Potez

1. **Vučenje.** Igrač uzima gornju kartu iz špila ILI gornju kartu sa gomile. Kartu sa gomile smije uzeti samo ako je u istom potezu iskoristi: spusti je u novu kombinaciju (i za otvaranje) ili je doloži na kombinaciju na stolu **(odluka 3)**. Uzima se samo gornja karta, nikad više njih **(P-10)**.
2. **Otvaranje** (dok igrač nije otvorio): spušta jednu ili više novih kombinacija iz svoje ruke čiji je zbir najmanje 51 **(odluka 2)**. Računaju se samo nove kombinacije, ne doložavanje na tuđe. Karta uzeta sa gomile ulazi u zbir ako je u jednoj od tih kombinacija **(P-11)**. Igrač ne mora otvoriti čim može **(P-12)**.
3. **Poslije otvaranja** (i u istom potezu u kojem je otvorio) igrač smije **(P-13)**:
   - spustiti nove kombinacije bez obzira na zbir,
   - doložiti karte na bilo koju kombinaciju na stolu, svoju ili tuđu,
   - zamijeniti džokera na stolu (vidi dolje).
   Prije otvaranja igrač ne smije doložavati ni mijenjati džokera.
4. **Bacanje.** Potez se uvijek završava bacanjem jedne karte na gomilu **(P-14)**. Karta uzeta sa gomile ne smije se baciti u istom potezu (to već slijedi iz odluke 3).
   - **Džoker se baca samo zajedno sa još jednom kartom** („sahranjivanje") **(odluka 10)**: igrač baca dvije karte odjednom, druga karta ide na vrh gomile, a džoker ispod nje, pa ga sljedeći igrač ne može uzeti **(P-26)**. Sam džoker smije samo kad u ruci nema nijedne prave karte — i kao zadnja karta pri zatvaranju **(P-26)**; bez toga bi se ruka od samih džokera zaglavila.
   - Uzimanje sa gomile se smije vratiti dok karta nije bačena: karta ide nazad na gomilu, igrač vuče iz špila **(P-25)**.

### Zamjena džokera

- Igrač koji je otvorio smije uzeti džokera iz kombinacije na stolu ako u nju stavi baš kartu koju džoker predstavlja (istu vrijednost i boju) **(odluka 5)**.
- Uzeti džoker mora iskoristiti u istom potezu: u novoj kombinaciji ili doložen. Ne smije ga zadržati u ruci ni baciti **(odluka 5)**.
- U grupi istih vrijednosti džoker se uzima tek četvrtom pravom kartom, kada su zastupljene sve četiri boje. Na J♠ J♣ Dž dodavanje J♦ ostavlja J♠ J♣ J♦ Dž; tek J♥ zamjenjuje džokera. Zamjena u nizu ostaje tačnom kartom na njegovom mjestu. **Ispravka vlasnika 3.12.2026, zamjenjuje ranije pravilo grupe iz odluke 12 / P-16.**

### Kraj ruke

- **Zatvaranje:** igrač koji spusti ili doloži sve karte osim jedne i tu zadnju baci, zatvara ruku **(P-14)**.
- **Zatvaranje iz ruke:** igrač koji u jednom potezu otvori i zatvori, a prije toga nije ništa spustio. Karta sa gomile je dozvoljena u tom potezu **(odluka 6, P-17)**.
- **Špil se potrošio:** gomila bez gornje karte se promiješa i postaje nov špil. Gornja karta ostaje na gomili. Ako se potroši i taj špil, ruka se završava bez pobjednika i svi pišu karte iz ruke (ko nije otvorio: 100) **(P-18)**.

### Bodovanje (kazneni bodovi — manje je bolje)

| Ko | Obično zatvaranje | Zatvaranje iz ruke |
| --- | --- | --- |
| Igrač koji je zatvorio | −40 | −100 **(odluka 9, zamjenjuje −80 iz odluke 6)** |
| Igrač koji je otvorio | zbir karata u ruci | zbir × 2 **(odluka 6)** |
| Igrač koji nije otvorio | 100, bez obzira na karte **(P-19)** | 200 **(P-19)** |

### Kraj meča

- **Podrazumijevano: 5 ruku.** Pobjeđuje igrač sa najmanjim zbirom poslije 5. ruke **(odluka 7)**. Jednak zbir = dijeljeno mjesto **(P-20)**.
- **Podešavanje: ispadanje.** Igrač koji pređe 1001 ispada; pobjeđuje zadnji preostali. Ako svi preostali pređu u istoj ruci, pobjeđuje onaj sa manjim zbirom **(odluka 7, P-21)**. Bira se u podešavanjima igre (Profil → Moje igre → Remi) i na `/create`, kao cilj u Raubu i Beli.

### Pravila za potvrdu

| # | Pravilo | Prijedlog | Alternativa | Odluka |
| --- | --- | --- | --- | --- |
| P-1 | Smjer igre | Na desno, kao ostale igre | Na lijevo | |
| P-2 | Djelilac | Nasumičan prvi, pa kruži na desno | Pobjednik prethodne ruke dijeli | |
| P-3 | Početna gomila | Prazna; prvi igrač ima 15 i odmah baca | Jedna karta okrenuta na gomilu, svi po 14 | |
| P-4 | Kenta | Najmanje 3, najviše 13 (A-2…K ili 2…K-A) | Dozvoljena i kenta od 14 (A-2…K-A) | |
| P-5 | Grupa | 3 ili 4, sve boje različite | Dozvoljene iste boje iz dva špila | |
| P-6 | As u kenti | A-2-3 i Q-K-A, ne preko kralja | I K-A-2 | |
| P-7 | Džokera po kombinaciji | Najviše 1 | Bez ograničenja, ali ne dva jedan do drugog | |
| P-8 | Džoker sa dva moguća značenja | ~~Igrač bira pri spuštanju~~ | Donji kraj kente, bez pitanja | odluka 12 |
| P-9 | As | 1 u A-2-3, inače 10; u ruci 10 | Svuda 11; u ruci 11 | |
| P-10 | Sa gomile | Samo gornja karta | Može i više karata odozgo | |
| P-11 | Karta sa gomile u zbiru otvaranja | Računa se | Ne računa se, otvaranje samo iz ruke | |
| P-12 | Obaveza otvaranja | Nije obavezno | Mora čim može | |
| P-13 | Doložavanje u potezu otvaranja | Smije, poslije 51 | Tek od sljedećeg poteza | |
| P-14 | Zatvaranje | Uvijek bacanjem zadnje karte (potvrđeno u 3 izvora) | Smije i bez bacanja (sve spušteno) | |
| P-15 | Bacanje džokera | ~~Dozvoljeno~~ | Samo uz još jednu kartu | odluka 10 |
| P-16 | Džoker u grupi od 3 | ~~Igrač bira boju pri spuštanju~~ | Mijenja ga bilo koja boja koja nedostaje | odluka 12 |
| P-17 | Iz ruke uz kartu sa gomile | Dozvoljeno | Samo sa kartom iz špila | |
| P-18 | Potrošen špil | Gomila se promiješa u nov špil; drugi put ruka se završava bez pobjednika i svi pišu karte iz ruke (ludara) | Ruka se završava odmah | |
| P-19 | Kazna ko nije otvorio | 100 (200 kad je zatvoreno iz ruke) | Zbir karata u ruci (× 2) | |
| P-20 | Neriješeno poslije 5 ruku | Dijeljeno mjesto | Igra se još jedna ruka | |
| P-21 | Svi preostali ispadnu u istoj ruci | Pobjeđuje manji zbir | Nastavlja se do jednog ispod 1001 | |
| P-22 | Telefon uspravno | Remi sto samo položeno | Oba rasporeda | |
| P-23 | Rok poteza | Čovjek: svaki potez dok sam ne otvori 120 s, nakon otvaranja 60 s (vučenje + slaganje + bacanje). U novoj ruci ponovo 120 s do otvaranja. Botovi zadržavaju postojeći tempo. | — | Dopunjeno 3.12.2026; staging server, web i postojeći staging APK |
| P-24 | Brza igra | 4 igrača, 5 ruku | 3 igrača (kraći meč) | |
| P-25 | Karta sa gomile koja ne može na sto | Smije se vratiti dok potez nije završen, pa vuče iz špila (ludara, onlinekazinosrbija) | Igra unaprijed ne dozvoli uzimanje | |
| P-26 | Džoker uz drugu kartu | Druga karta na vrh gomile, džoker ispod (ne može se uzeti); kao zadnja karta džoker smije sam (forestrummy) | Džoker na vrh; zadnja karta ne smije biti sam džoker | |

Prijedlog za potvrdu: prije faze 1 pravila provjeriti sa 2–3 igrača koji Remi igraju redovno (npr. oni koji su se prijavili kroz lažna vrata), pa tek onda zaključati.

## Tok meča i stanja

`dealing → turn (draw → compose → discard) → … → hand_end (rezultat ruke) → [sljedeća ruka | match_end]`

- Sljedeća ruka: dugme hosta, kao Raub i Bela; za stolom sa jednim čovjekom važi rok 10 min (`stallApplies`, changelog 234).
- Prekid: Žandar pauza i glasanje.
- Kraj meča: tabela svih ruku, mjesto, Igraj ponovo / Revanš, red statistike (S3).

## UI

### Dopuna 3.12.2026 — jasnoća poteza (web i staging aplikacija)

- „Složi · Po boji/Po broju“ ostaje dostupno i prije vučenja; ivice karata jasnije razdvajaju duplikate.
- Odvojene oznake „Bodovi“, broj karata u špilu i „Otvaranje: zbir / prag“. Uputa prati vučenje, slaganje, obaveznu upotrebu karte/džokera i bacanje.
- Privremene kombinacije i izmjene na stolu nose isprekidan okvir i „Ovaj potez“. „Vrati korak“ vraća posljednju korisničku radnju (i višestruko doložavanje), „Vrati potez“ cijeli nacrt.
- Potvrđena grupa od četiri prave karte ostaje kratko vidljiva, pa se skupi i skloni; više grupa se sklanja redom. Nizovi i grupe s džokerom ostaju dostupni. Server i bodovanje zadržavaju sve kombinacije.
- Dodir potvrđene kombinacije bez označenih karata, oznaka ruke ili meni otvaraju pregled; u njemu su i sklonjene grupe te rezultat.
- Razvojni scenario `/dev/remi?s=clarity` sadrži duplikate, dvije završene grupe, zamjenjivog džokera i otvaranje. Razvojni sat prati 120/60 i ne resetuje se vučenjem.
- Opseg ovog izdanja je samo staging web i zasebni APK `com.kartaonica.zandar.staging`. Produkcija nije predmet ove promjene.

Izvor dizajna će biti tabla `UI_Remi`. Ovdje su samo zahtjevi, ne raspored.

### Položeni sto (P-22)

- **Aplikacija:** Remi sto zaključava ekran u položeni položaj (Capacitor `@capacitor/screen-orientation`, `lock({ orientation: "landscape" })` pri ulasku, `unlock` → uspravno pri izlasku); ostatak aplikacije ostaje uspravan. Manifest zadržava `screenOrientation="portrait"` i `uses-feature … screen.portrait required="false"` (ne brisati, Play to traži). Traži nov paket (`versionCode 17+`).
- **Web, Android Chrome:** dodir na „Igraj" (korisnički gest) traži pun ekran i `screen.orientation.lock("landscape")`. Ako ne uspije, prikazuje se „Okreni telefon".
- **Web, iPhone i ostalo:** „Okreni telefon" dok je ekran uspravan.
- **Desktop:** sto je već položen; bez promjene.
- Immersive režim i `safe-area-inset-*` u položenom položaju treba ponovo izmjeriti (rupa kamere je tada lijevo ili desno, ne gore).

### Ruka

- Svih 15 karata u jednom redu, preklopljene, svaka sa vidljivim uglom; na 640×360 to je oko 40 px po karti.
- Dugme „Složi": po boji / po broju (naizmjenično). Ručno premještanje prevlačenjem (`useCardDrag`).
- Označavanje više karata dodirom → „Spusti" (nova kombinacija) ili dodir na kombinaciju na stolu (doloži).
- Brojač otvaranja „37 / 51" dok igrač nije otvorio.
- „Vrati potez": sve što je složeno u ovom potezu vraća se u ruku dok karta nije bačena.
- Klijent smije pokazati da je kombinacija neispravna radi pomoći, ali server odlučuje (HARD RULE 1).

### Sto

- Kombinacije grupisane po igraču koji ih je spustio, sabijene (kenta 3–13 karata kao preklopljen red).
- Špil i gomila u centru; gornja karta gomile uvijek vidljiva.
- Protivnici: ime, avatar, broj karata u ruci (u Remiju je to informacija, za razliku od Žandara), oznaka „otvorio".
- Rezultat: zbir po igraču i broj ruke („Ruka 3/5" ili „do 1001").

## Botovi

- Bot bira potez SAMO iz `RemiPlayerView` (svoja ruka, sto, gomila, broj tuđih karata), kao Bela i Raub.
- Teži dio: podjela ruke na kombinacije sa džokerima (pretraga sa ograničenjem), odluka kad otvoriti, šta baciti (ne hraniti sljedećeg igrača), kad zatvoriti iz ruke.
- Težine (koliko čeka sa otvaranjem, koliko pazi šta baca) su konfiguracija, ne kod (HARD RULE 7). Bot igra samo legalne poteze (HARD RULE 2).
- Simulacija `simulate:remi`: 10.000 mečeva × 2/3/4 igrača bez greške i bez odbijenih poteza; mjeri trajanje ruke i meča.

## Tehnička arhitektura

Isti okvir kao Bela (`docs/bela-spec.md`):

- `shared-types/src/remi.ts` — `GameId` + `remi`, `RemiGameState` (samo server), `RemiPlayerView`.
- `game-core/src/remi/` — motor, validacija kombinacija, bodovanje, `getRemiView`, bot.
- `apps/server/src/remi/table.ts` — `RemiTables`, socket `remi:action`, `LobbyRoom.remi` (nikad `gameState`), Quick Play, rok poteza, `rearm` poslije hidracije.
- Klijent mora javiti `"remi"` + `"remi:1"`, inače 426 / `UPDATE_REQUIRED`.
- `components/remi/`, prikaz u `lib/remiView.ts`, prekidač `remiLive` (staging/dev da, produkcija tek `NEXT_PUBLIC_REMI=1` + `TARGETS.prod`).
- Lažna vrata: `status: "door"` → `"live"` tek uz prekidač; `fake_door_*` događaji se gase za Remi.

**Oblik poteza (preporuka):** vučenje je zasebna akcija (iz špila igrač dobija skrivenu kartu). Sve ostalo — kombinacije, doložavanje, zamjene džokera i bacanje — klijent složi lokalno i šalje kao jednu akciju `commit`, koju server provjerava atomski. Ako se uzima sa gomile, uzimanje ide u isti `commit` (karta sa gomile nije skrivena, a uslov „mora je iskoristiti" se tako provjerava jednom). Tako „Vrati potez" ne treba server, a otvaranje od 51 se provjerava na cijelom potezu. Kad istekne rok: ako nije vukao — vuče iz špila; pa baca zadnju vučenu kartu; ništa se ne spušta.

## Edge caseovi

- Igrač drži džoker i kartu koju on predstavlja, a stavlja oba u istu kombinaciju — legalno samo ako su na različitim mjestima.
- Doložavanje na kentu koja ima džoker na kraju: džoker se ne pomjera sam (vrijedi P-8).
- Kombinacija od 13 karata + džoker — ne može dalje (P-4).
- Igrač ostane sa 1 kartom koju ne može baciti jer je uzeta sa gomile — ne može se desiti (mora je iskoristiti).
- Špil potrošen dva puta (P-18) — ruka se završava bez pobjednika; simulacija mjeri koliko se često dešava.
- Igrač sa samo džokerom i još jednom kartom u ruci, bez kombinacije — baca oba (odluka 10) i ostaje bez karata: to je zatvaranje ako je otvorio. Prije otvaranja ne može zatvoriti, pa „Baci" ne smije isprazniti ruku igraču koji nije otvorio.
- Igrač koji ode usred ruke — pauza i glasanje; kod ispadanja broji se kao ispao.
- Hidracija usred `compose` — server ne zna za lokalno složen potez; poslije restarta igrač je u istom potezu, ruka netaknuta.

## Metrike

| Vrsta | Metrika | Cilj | Kako |
| --- | --- | --- | --- |
| Rano | Prijave „pogrešno pravilo" | < 2 / 100 mečeva (G1) | Pošalji utisak sa stola, tema „pravila" |
| Rano | Od klika do prvog dijeljenja | < 4,5 s (G3) | Mjerenje u pregledaču i na uređaju |
| Rano | Odustanak na „Okreni telefon" | < 10 % onih koji ga vide | Novi događaj `remi_rotate_prompt` → `match_started` |
| Rano | Završeni mečevi | ≥ 80 % (G4) | `match_ended` `end_reason` |
| Kasnije | Novi ili neaktivni 7+ dana među Remi igračima | ≥ 50 % (H12) | PostHog, n ≥ 100, uz oglas |
| Kasnije | D1 Android Remi igrača | ≥ 35 % (H12, PMF prag) | Kohorta po prvoj igri, pravila iz `PMF_PLAN.md` |
| Kasnije | D7 Remi igrača | ≥ 15 % | Isto |

## Faze i vremenski okvir

Nema tvrdog roka. Napomena: `HIPOTEZE.md` kaže da nove igre prije PMF-a čekaju H1. Remi se može specificirati i potvrditi pravilima odmah, a početak koda je odluka vlasnika u odnosu na H1.

| Faza | Šta | Zavisi od |
| --- | --- | --- |
| 0 | Potvrda pravila P-1…P-24, provjera sa 2–3 igrača | — |
| 1 | Motor, validacija kombinacija, bodovanje, testovi | 0 |
| 2 | Tabla `UI_Remi` (položeno, 640×360 i desktop) | 0 (P-22) |
| 3 | Bot i simulacija `simulate:remi` | 1 |
| 4 | Server (`RemiTables`, Quick Play, privatni sto, hidracija) | 1, 3 |
| 5 | Web ekran + okretanje ekrana na webu | 2, 4 |
| 6 | Aplikacija: zaključavanje položaja, nov paket | 5 |
| 7 | Beta (oznaka BETA, prijava greške sa stola, kao Bela), staging, uređaj, izdanje | 6 |

Faze 1 i 2 mogu teći paralelno kad je faza 0 gotova. Najveći tehnički rizik je bot (faza 3), ne motor.

## Otvorena pitanja

| Pitanje | Ko | Blokira |
| --- | --- | --- |
| P-1…P-24 (tabela gore) | vlasnik | fazu 1 (P-22 fazu 2) |
| Početak koda prije presude H1? | vlasnik | fazu 1 |
| Da li `screen.orientation.lock` radi u Chrome-u na Androidu sa isključenim automatskim okretanjem i u WebView-u aplikacije bez ponovnog učitavanja stranice | inženjering (probni ekran) | fazu 2 |
| Kako izgleda 4 igrača × do 6 kombinacija na 640×360 | dizajn | fazu 5 |
| Remi na mađaricama ili samo francuske karte | vlasnik | fazu 2 (prijedlog: francuske; Remi se kod nas igra francuskim) |

## Odluke

| # | Datum | Odluka |
| --- | --- | --- |
| 1 | 29.11.2026 | 2–4 igrača, svako za sebe; bez parova |
| 2 | 29.11.2026 | Otvaranje 51 bod; džoker računa vrijednost karte koju predstavlja |
| 3 | 29.11.2026 | Karta sa gomile samo ako se iskoristi u istom potezu |
| 4 | 29.11.2026 | 108 karata (2 × 52 + 4 džokera), 14 karata, prvi igrač 15; džoker u ruci 20 |
| 5 | 29.11.2026 | Džoker na stolu se mijenja pravom kartom i mora se iskoristiti u istom potezu |
| 6 | 29.11.2026 | Zatvaranje iz ruke: ~~−80~~ zatvaraču (vidi odluku 9: −100), ostalima duplo |
| 7 | 29.11.2026 | Meč 5 ruku podrazumijevano; u podešavanjima ispadanje na 1001 |
| 8 | 29.11.2026 | Web i aplikacija (izuzetak od „samo web", kao Bela) |
| 9 | 29.11.2026 | Zatvaranje iz ruke −100 (umjesto −80 iz odluke 6), ostalima i dalje duplo. Izvori: −80, −100, −140 |
| 10 | 29.11.2026 | Džoker se baca samo zajedno sa još jednom kartom (zamjenjuje P-15) |
| 11 | 29.11.2026 | Kraj meča ostaje kako je u odluci 7 (5 ruku, ispadanje na 1001), iako izvori češće navode 501 |
| 13 | 29.11.2026 | Zamjenjuje 7 i 11: 5 ruku svuda. Ko pravi sto bira kućna pravila (`RemiHouse`: ruke 3/5/7, otvaranje 51/41, gomila, džoker, iz ruke −80/−100/−140, bacanje džokera); isto svaki igrač za brzu igru u podešavanjima. Ispadanje se ne nudi (ostaje parametar motora) |
| 14 | 29.11.2026 | Poslije otvaranja karta sa gomile smije u ruku (ubrzava igru); prije otvaranja mora biti dio otvaranja. Zamjenjuje odluku 3 za otvorenog igrača |
| 15 | 29.11.2026 | Uzet džoker ne mora odmah na sto (zamjenjuje drugi dio odluke 5) |
| 16 | 29.11.2026 | Remi izlazi kao BETA: oznaka, prozor pri prvom ulasku i prijava sa stola, kao Bela |
| 17 | 30.11.2026 | Svi protivnici su u gornjem redu (lijevi, srednji, desni); sto ide punom širinom, karta u ruci 64 px, kombinacije do 56 px |
| 12 | 29.11.2026 | Džoker bez izbora: rupa, inače donji kraj kente (gornji ako počinje asom); u grupi bilo koja boja koja nedostaje (P-8, P-16). Ekran za izbor džokera otpada |

## Izvori (provjereno 29.11.2026)

| Izvor | Vrsta | Šta je dao |
| --- | --- | --- |
| [ludara.com/igrice/remi](https://www.ludara.com/igrice/remi/) | online igra (konkurent) | Cijela pravila; vraćanje karte sa gomile, džoker na donji kraj, potrošen špil dva puta, iz ruke −100, kraj 1 ruka / 301 / 501 |
| [forestrummy.com/uputstvo_sr](https://www.forestrummy.com/uputstvo_sr) | online igra | Iz ruke −80 (presječena −120), džoker se baca samo uz drugu kartu, doložavanje u potezu otvaranja poslije 51, broj ruku = broj igrača |
| [onlinekazinosrbija.rs](https://onlinekazinosrbija.rs/remi-pravila-bodovanje/) | opis pravila (reklamna stranica) | „Najčešća verzija": iz ruke −140, jedan džoker po kombinaciji, džoker se ne baca, uvijek ostaje karta za bacanje, do 501 |
| [mycity.rs forum](https://www.mycity.rs/Drustvene-igre/Remi.html) | kućna pravila više igrača | Iz ruke −140, džoker u ruci 20 ili 25, 5 ruku za 4 igrača / 7 za 2–3 |
| [igra-razbibriga.blogspot.com](http://igra-razbibriga.blogspot.com/p/pravila-remija-ovdje-cemo-navesti.html) | opšti rummy | Grupa različitih znakova, kenta ≥ 3 |

Nedostupni: sportovi.me (404), grebgrebinfo.com, forum.klix.ba, forum.krstarica.com (403), zoki.com (bez sadržaja). net.hr opisuje indijski rummy (13 karata) i nije uzet u obzir.

Saglasni sa specom (bar dva izvora, bez suprotnog): 108 karata, 14/15, prvi ne vuče; 51 sa džokerom kao kartom koju zamjenjuje; kenta A-2-3 / Q-K-A, bez K-A-2; −40, as i slike 10, nije otvorio 100 (200 kod iz ruke); doložavanje tek poslije otvaranja; uvijek ostaje karta za bacanje.

**Nije potvrđeno izvorima, ostaje odluka vlasnika (parametri u `RemiRules`):**
- Odluka 3 poslije otvaranja: „mora odmah na sto" kaže samo ludara; forestrummy tada dozvoljava slobodno uzimanje, onlinekazinosrbija uslov veže samo za igrača koji nije otvorio (`pileTakeMustUse`).
- Odluka 5: da se uzet džoker mora odmah iskoristiti ne kaže nijedan izvor (`swappedJokerMustUse`).
- Džoker u ruci: 20 u većini, 25 kod dva igrača na mycity, 50 ponegdje. Grupa sa istim znakom dozvoljena je u jednoj varijanti na mycity.

## Nalaz simulacije (29.11.2026, samo botovi)

Ispadanje na 1001 se praktično ne završava. Prosjek bodova po ruci po igraču je −8,3 (2 igrača), +5,8 (3) i +17,3 (4), jer zatvaranje nosi −40, a otvoren gubitnik u prosjeku piše samo 10–13. U dvoje zbir opada, pa zadnja dvojica nikad ne pređu granicu. Motor zato ima osigurač `maxHands` (30) i varijantu `first_over` (meč se završava čim iko pređe granicu; tako rade ludara i onlinekazinosrbija). Zato odluka 13.

### Pomoć pri izboru poteza — staging, 3.12.2026
Dozvoljene mete nose oznaku „Dodaj“ ili „Uzmi džokera“, zasnovanu na provjeri cijelog nacrta. Tekstualni razlog odbijanja razlikuje vrijednost, boju i mjesto u kombinaciji; otvaranje navodi broj nedostajućih bodova. Isto ponašanje za web i staging aplikaciju.

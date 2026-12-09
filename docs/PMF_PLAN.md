# Kartaonica — plan: PMF → GTM → business case

> **Verzija 1.0, 22.11.2026.** Pragovi su odluka vlasnika od 21.11.2026, donesena poslije poređenja sa industrijom. Ovaj dokument je izvor istine za ciljeve i za čitanje metrika. `docs/analytics.md` opisuje događaje i upite, a `docs/KONKURENCIJA_MONETIZACIJA.md` podlogu za monetizaciju.
> Mijenja stare orijentire u `analytics.md` (D1 30–35 / D7 12–15) i kriterij u PRD §46.3 (`human_only D7 ≥ 20 %`).

---

## 1. Ciljevi i redoslijed

| # | Cilj | Pitanje | Čime se mjeri |
|---|---|---|---|
| 1 | **Prove PMF** | Da li se ljudi koji zaigraju vraćaju? | Aktivacija i povratak (retention) |
| 2 | **Prove GTM** | Može li se do takvih igrača doći po cijeni koja ima smisla, i to više puta? | Cijena po aktiviranom igraču, rast |
| 3 | **Prove business case** | Da li igrač donese više nego što košta? | Prihod po igraču naspram cijene sticanja |

**Redoslijed je obavezan.** Nema skaliranja kampanja prije PMF-a (plaćamo za curenje). Nema monetizacije u igri prije PMF-a (reklama kvari baš povratak koji mjerimo).

---

## 2. Prove PMF

### 2.1 Pragovi

| Metrika | Prag | Napomena |
|---|---|---|
| **D1** | **≥ 35 %** | Industrija: medijan ~22 %, top 10 % ~40 % |
| **D7** | **≥ 15 %** | Medijan ~4 %, top 10 % 11–12 %. Kartaške igre i igre na tabli drže najbolje od svih žanrova (GameAnalytics 2025) |
| **D30** | **≥ 6 %** | Medijan < 1 % |
| Oblik krive | D30/D7 ≥ 0,5 | Kriva se mora izravnati, a ne padati ka nuli |
| DAU/MAU | ≥ 20 % | Mjeri se van perioda kampanje, jer nalet napumpa MAU |

**Samo stvarno ponašanje (odluka vlasnika 29.11.2026):** PMF se presuđuje isključivo iz onoga što igrači rade (povratak, angažman). Ankete (Sean Ellis i slične) se ne rade i nisu uslov.

#### Podloga za pragove (istraživanje 23.11.2026)

Brojke posebno za kartaške igre niko ne objavljuje. GameAnalytics samo rangira kartaške, društvene i kazino igre kao najbolje po srednjem i dugom povratku, bez procenata. Za konkurente (Bela Online, Belot.BG, Tablić) javnih podataka nema; imaju ih samo plaćeni Sensor Tower i AppMagic. Sve brojke ispod su klasičan povratak (tačno N-ti dan), računat **od instalacije**.

| Izvor (godina podataka) | D1 | D7 | D30 |
|---|---|---|---|
| GameAnalytics, medijan (2025, ~16.000 igara) | ~22 % | ~4 % | 0,7–0,8 % |
| GameAnalytics, Evropa medijan | 22,2 % | 4,1 % | 0,9 % |
| GameAnalytics, gornjih 25 % | ~30 % | 6–7 % | 1,6–1,8 % |
| GameAnalytics, gornjih 10 % | ~40 % | 11–12 % | 2,5–5 % po regiji |
| GameAnalytics, gornji 1 % | 64–68 % | 25 %+ | 13–15 % |
| GameAnalytics, gornjih 25 % po platformi (2024) | Android 25–27 %, iOS 31–33 % | — | — |
| Sensor Tower, top 25 casual (2025) | 31 % | 15,2 % | 7,5 % |
| Sensor Tower, top 25 midcore (2025) | 42 % | 21 % | 11,5 % |
| AppsFlyer, društvene igre, SAD (2023–24) | — | — | iOS 8,1 %, Android 5,1 % |
| Adjust, sve igre (2025) | 27 % | 13 % | 5 % |
| Igre u pregledaču (anegdota, bez skupa podataka) | 10–20 % | — | — |

Procjene za kartaške igre koje kruže po blogovima (D1 28–35 / D7 8–12 / D30 4–8 %) su procjena jednog studija, ne mjerenje.

**Gdje su naši pragovi:** D1 35 % je između gornjih 25 % i 10 %; D7 15 % je iznad gornjih 10 %, nivo top 25 casual igara; D30 6 % je oko gornjih 10 % i malo iznad društvenih igara na Androidu; D30/D7 0,5 odgovara top casual (0,49) i midcore (0,55) igrama. Pragovi su, dakle, nivo **gornjih 10 % igara**.

**⚠ Baza nije ista.** Industrija računa od instalacije, a naša PMF presuda od onih koji su zaigrali, što je lakše. Za poređenje sa industrijom uz svako očitanje se navodi i povratak od `first_open`, **po danima**. PostHog Retention po sedmicama nije uporediv: kohorte su kalendarske sedmice, pa Week 1 hvata povratak od 1. do 13. dana. Izmjereno 23.11. (tačan dan, od prvog `first_open` od 1.11., vlasnik izdvojen):

| | D1 (kohorte 1.–21.11.) | D7 (kohorte 1.–16.11.) | D1 kohorte 22.11. |
|---|---|---|---|
| Android | 29 % (20/68) — iznad gornjih 25 % za Android | 16 % (5/31) — nivo gornjih 10 % | 46 % (12/26) |
| Web, regija i dijaspora | 2,1 % (20/945) | 0,6 % (4/649) | 14 % (26/181) |

Android je potcijenjen: igrači iz rupe 1.4.5 nemaju `first_open`. Na webu je zaigralo samo 11 % otvaranja (107/945) od 1.–21.11., pa povratak od otvaranja ovdje mjeri kvalitet saobraćaja, ne igru. Web nema uporediv benchmark; poredi se sam sa sobom kroz kohorte. Otvaranja van regije i dijaspore (42, Metini pregledi) se izbacuju.

Izvori: [GameAnalytics 2025](https://www.gameanalytics.com/reports/2025-mobile-gaming-benchmarks), [GameAnalytics 2026](https://www.gameanalytics.com/reports/2026-mobile-pc-gaming-benchmarks), [GameDev Reports](https://gamedevreports.substack.com/p/gameanalytics-mobile-and-pc-game), [Innovecs](https://www.innovecsgames.com/blog/mobile-game-retention-benchmarks/) (prenosi Sensor Tower, AppsFlyer/Mistplay, Adjust), [Playio](https://blog.playio.co/d1-d7-d30-retention-benchmarks-2026), [Elite Game Developers](https://elitegamedevelopers.substack.com/p/entering-the-golden-age-of-mobile). Sekundarni izvori nisu provjereni prema originalima.

**Aktivacija (definicija, odluka vlasnika 30.11.2026.):** Aktiviran je novi korisnik koji na istoj platformi, u prva 24 sata od prvog zabilježenog `first_open`, započne najmanje dvije različite partije. Svaka partija mora imati svoj `match_id`. Revanš se računa ako ima novi `match_id`. Završetak partije nije uslov. Stopa aktivacije je udio takvih korisnika među svim novim korisnicima kojima su prošla puna 24 sata od `first_open`, odvojeno za Android i web. Upit: `analytics.md`, „Aktivacija". Zamjenjuje privremenu („bar jedan `match_started`"), koja se od sada zove **start**.

| Uloga | Metrika (kohorte 22.–28.11.2026.) | Android | Web |
|---|---|---|---|
| **KPI** | Aktivacija: dvije započete u 24 h | 71 % (325/459) | 29 % (446/1.520) |
| Brzi signal (isti dan) | Dvije započete u 3 h | 53 % (245/459) | 23 % (349/1.520) |
| Dokaz | Igrao 48–96 h od `first_open`, svi novi 22.–25.11. | 52 % (118/225) | 14 % (113/815) |

Podloga (kohorte 22.–25.11., povratak 48–96 h): aktivirani 62 % Android (102/164) i 40 % web (98/247); samo jedna partija u 24 h: 24 % (11/45) i 5 % (12/228). Definicija hvata 86 % i 87 % svih koji su se vratili. Prozor od 3 h hvata samo 64 % i 66 %, jer igrač koji drugu partiju započne poslije 3–24 h drži jednako (63 % i 42 %). Na danima 6–7 smjer je isti uz mali n (web 13/49 naspram 2/66, Android 11/17 naspram 2/10). To je veza, ne uzrok.

Kako se čita: test proizvoda prolazi samo ako aktivacija poraste, a povratak 48–96 h ne padne; računa se na svim dodijeljenim korisnicima. Automatski pokrenuta partija se ne broji kao druga. Na webu se uz lijevak gleda i klik na ponudu aplikacije (od 669 web korisnika bez partije u 3 h njih 145 ga je imalo). Ponovna provjera definicije na D7: ~10.12. Orijentiri „aktivacija 50–60 %" u očitanjima prije 30.11. odnose se na start, ne na ovu definiciju, i ne porede se.

Prateće metrike (bez praga, prate se): mečevi po aktivnom danu, udio završenih mečeva (≥ 70 %), udio mečeva sa 2+ prava čovjeka i da li takvi igrači drže bolje (hipoteza B).

### 2.2 Kako se računa i čita

- **Povratak se računa klasično:** igrač se broji samo ako je odigrao (`match_started`) **tačno** N-ti dan poslije prvog dana, ne „N-ti dan ili kasnije". Dan je po `Europe/Sarajevo`.
- **Početak kohorte** je `first_open`. Povratak se računa i na bazi svih koji su otvorili (to je mjera za GTM) i na bazi onih koji su zaigrali (to je mjera za PMF). Za PMF presudu važi druga.
- **Uvijek odvojeno** po prvoj igri (Raub / Žandar / Poker / Bela), platformi (web / Android) i izvoru (plaćeno po kampanji / organsko / pozivnica).
- **Presuda tek sa n ≥ 100** stvarnih igrača u grupi. Uz svaki procenat ide n. Sa 30–40 igrača interval je ±15 p.p., pa se takav broj čita kao trend, ne kao rezultat.
- **PMF je potvrđen** kad bar jedna igra na jednoj platformi pređe D1, D7 i D30 na n ≥ 100, i to na **dvije uzastopne kohorte** (da nije slučaj), uz D30/D7 ≥ 0,5.

### 2.3 Šta se isključuje (čistoća podataka)

- Metin automatski pregled oglasa: `first_open` iz US/IE/SE u naletima bez igranja.
- Play pre-launch roboti (npr. 9.10.2026 oko 09:07–09:13, PH/BR/IN/VN).
- Lokalni razvoj: `$host = localhost` bez `platform`. **Kohorta `$internal_or_test_user` (137009) NIJE filter za testere:** dobija je svaki Android igrač.
- Vlasnikovi uređaji i testni nalozi, kad budu izdvojeni.
- Serverski događaji nemaju zemlju, pa se geografski filter primjenjuje samo na `first_open`.

### 2.4 Poznate rupe u podacima

| Period | Rupa | Posljedica |
|---|---|---|
| do 1.11.2026 | `match_ended` nedostaje na ~31 % mečeva | Meč bez kraja se računa kao nezavršen |
| ~18.11 noć – 20/21.11.2026 | APK 1.4.5 ne šalje klijentske događaje | Android `first_open` i pripisivanje nedostaju (19.–20.11: 11 igrača bez `first_open`). Aktivacija i D1 kampanje 2 su **donja granica** |
| do 22.11.2026 | Izlazak iz pokera, Rauba i Bele brojao se kao `completed` | Završetak pokera prije 22.11 nije pouzdan (changelog 214) |
| 28.11.2026, 19:16:42 – 22:18:22 | PostHog nije primio nijedan događaj sa weba, iz aplikacije ni sa servera. Najvjerovatnije potrošena besplatna kvota od 1 M događaja (oko 90 % je bio `$autocapture`); događaji su se vratili kad je počela plaćena pretplata. Autocapture je isključen tek poslije, u 22:23. Snimci sesija postoje | Trajno izgubljeno. Dan 28.11. se ne poredi sa drugima (isti prozor 27.11: 431 započeta partija, 82 `first_open`). Ko je igrao samo tada izgleda kao da se nije vratio: D1 kohorte 27.11, D3 kohorte 25.11 i D7 kohorte 21.11 su **donja granica** (i svaki drugi Dn koji pada na 28.11). Kohorta 28.11 je nepotpuna, a igrač koji je prvi put došao u prozoru može biti pripisan kasnijem danu |
| uvijek | Isti čovjek na webu i u aplikaciji ima dva ID-a | „Nije se vratio" na webu može značiti „prešao u aplikaciju" |

---

## 3. Prove GTM

| Metrika | Definicija | Prag |
|---|---|---|
| **Cijena po aktiviranom igraču** | Potrošnja kampanje ÷ broj aktiviranih (§2.1) iz te kampanje | Određuje se u fazi 4, iz očekivanog prihoda po igraču (LTV) |
| Cijena po otvaranju / instalaciji | Potrošnja ÷ `first_open` | Samo dijagnostika, nikad cilj |
| Start po kampanji | Započeli bar jednu partiju ÷ `first_open` iste kampanje | Orijentir 50–60 % |
| Aktivacija po kampanji | Aktivirani (§2.1) ÷ `first_open` iste kampanje kojima su prošla 24 h | Bez praga; osnova 71 % Android, 29 % web (22.–28.11.) |
| Rast | Novi aktivirani sedmično: plaćeni, organski i preko pozivnica, odvojeno | Organski i pozivnice moraju rasti i kad je kampanja ugašena |
| Viralnost | Udio igrača koji šalju pozivnice, otvaranja po pozivnici, D7 igrača iz pozivnice naspram ostalih | — |

Kampanja se čita iz `utm_campaign`/`utm_content` na `first_open`, nikad iz osobina osobe (`$initial_utm_*` je prazan). Za Android se pripisivanje čita iz `app_install_attributed`.

---

## 4. Prove business case

Ide tek poslije PMF presude. Model je u `docs/KONKURENCIJA_MONETIZACIJA.md` (nacrt): prvo lažna vrata za plaćanje, pa reklame sa nagradom samo za kozmetiku i rijetka reklama između partija, zatim „Bez reklama" i kozmetika, a VIP tek uz veliku bazu. HARD RULE 8 važi uvijek.

| Metrika | Definicija |
|---|---|
| ARPDAU | Prihod ÷ DAU, po platformi |
| LTV (180 dana) | ARPDAU × očekivani broj aktivnih dana iz krive povratka |
| **Business case** | **LTV > cijena po aktiviranom igraču** (§3), sa rezervom za Play proviziju i porez |
| Zaštita | D7 grupe sa reklamama naspram kontrolne grupe: pad ne smije biti veći od 2 p.p. |

---

## 5. Kako — faze

Svaka faza ima ulazni uslov, rad i izlaz. Iznose budžeta određuje vlasnik; ovdje stoji samo koliko podataka treba.

### Faza 0 — čisti podaci (sada)
- [x] 1.4.6 šalje klijentske događaje (od 20.11.2026).
- [x] `/?igra=<slug>` stavlja igru na vrh web početne (Push v2, produkcija 22.11.2026).
- [ ] Svaka kampanja po igri vodi na `https://kartaonica.com/?igra=<slug>`.
- [ ] Izdvojiti vlasnikove uređaje i testne naloge (spisak ID-eva u `analytics.md`).
- [ ] Sačuvan upit „kohorta po kampanji": aktivacija, D1, D7 i izbor igre.

### Faza 1 — koja igra nosi (ulaz: Faza 0)
- Odvojena kampanja po igri (Raub, Žandar, Poker, Bela), isti format oglasa, link sa `?igra=`.
- Svaka igra se vrti dok **n ≥ 100 igrača** nije zaigralo tu igru kao prvu i dok nije prošlo 7 dana od najmlađeg.
- **Izlaz:** D1 i D7 po igri, aktivacija i cijena po zaigranom igraču po igri. Igra koja jedina ili najbliže prelazi pragove postaje **glavna igra** kampanja i početne.
- Stanje 22.11.2026 (n < 100, orijentir): D1 među igračima Raub 38 % (17/45), Žandar 21 % (12/57), Poker 16 % (8/50).

### Faza 2 — povratak na glavnoj igri (ulaz: izabrana glavna igra)
- [x] Definicija aktivacije izvedena iz podataka (§2.1, 30.11.2026.); ponoviti na D7.
- Smanjiti napuštene mečeve (22.11.2026: Raub 41 %, Žandar 38 %). Razložiti ih na izlazak, vezu i tajmer.
- Push v2 podsjetnici (`PUSH_REMINDERS=1`) sa kontrolnom grupom. **Dopuna 4.12.2026:** [plan mjerenja](PUSH_RETENTION_MJERENJE.md) definiše primarni povratak igranju u 24h od prve kvalifikovane prilike, na svim dodijeljenim korisnicima, uz kasniji retention. Sam n ≥ 100 nije dovoljan za dokaz malog efekta; potreban uzorak odrediti unaprijed. PMF D7 ostaje zaseban cilj. Test trenutka pitanja (prva/druga partija ili naredni dan) ide poslije zaključivanja direct/soft testa.
- Prvi dan igrača: tempo botova i težina za nove igrače (DDA i kriva pobjeda su u PRD-u, nisu urađene).
- **Izlaz:** D1 ≥ 35 % i D7 ≥ 15 % na glavnoj igri, n ≥ 100.

### Faza 3 — PMF presuda (ulaz: Faza 2 ispunjena)
- Druga uzastopna kohorta potvrdi D1 i D7. D30 ≥ 6 % i D30/D7 ≥ 0,5.
- Bez ankete (odluka 29.11.2026): presuda je samo iz ponašanja. Razgovori sa igračima (npr. iz prijava) služe za razumijevanje, ne za presudu.
- **Ako PMF nije potvrđen** posle dvije iteracije faze 2: preispitati glavnu igru (vratiti se na fazu 1 sa drugom igrom) ili proizvod (npr. živi stolovi sa ljudima umjesto botova). Ne skalirati.

### Faza 4 — GTM (ulaz: PMF potvrđen)
- Kanali: Meta po igri, Play (ASO, listing po igri), pozivnice (lijevak pozivnice), e-mail baza (prijave za buduće igre).
- Postepeno povećavati budžet i pratiti da cijena po aktiviranom ne raste brže od budžeta.
- **Izlaz:** stabilna cijena po aktiviranom igraču na rastućem budžetu, organski i pozivnice ≥ 30 % novih aktiviranih.

### Faza 5 — business case (ulaz: Faza 4 daje cijenu po aktiviranom)
- Monetizacija po fazama iz `KONKURENCIJA_MONETIZACIJA.md` §7, svaka uz kontrolnu grupu.
- **Izlaz:** LTV > cijena po aktiviranom igraču.

---

## 6. Očitanja (dnevnik)

Svako čitanje se dodaje kao novi red ili blok, a stara se ne brišu. Baza za povratak su igrači sa bar jednim `match_started`, povratak se broji tačno N-ti dan, uz n. Vizualizacija plana sa zadnjim očitanjem: https://claude.ai/artifact/Thf4yQbSPrcohoeZe8bNtK (privatna). Izvor je `docs/vizualizacije/pmf-plan.html`. Osvježavanje: izmijeniti brojke i datum „osvježeno" u tom fajlu, pa ga objaviti Artifact alatom na isti URL (`url` = link iznad), uz prethodno čitanje artefakta. Bez `url` nastaje novi link.

### 22.11.2026. u 15:46 — faza 0 → 1

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| D1, prva igra Raub | 38 % | 17/45 | 35 % | iznad, n < 100 |
| D1, prva igra Žandar | 21 % | 12/57 | 35 % | ispod |
| D1, prva igra Poker | 16 % | 8/50 | 35 % | ispod |
| D1, Android (organsko) | 43 % | 18/42 | 35 % | iznad, n < 100 |
| D1, kampanja 2 (web) | 16 % | 13/79 | 35 % | ispod, donja granica (rupa 1.4.5) |
| D7 tačno 7. dan | 0 % | 0/14 Android, 0/9 web | 15 % | nečitljivo |
| Aktivacija, Android | 69 % | 45/65 | 50–60 % | iznad |
| Aktivacija, organski web | 49 % | 31/63 | 50–60 % | blizu |
| Aktivacija, kampanja 2 | ≥ 18 % | 80/446 | 50–60 % | ispod, donja granica |
| Aktivacija, Raub oglas (IG, 22.11. od 14:31, 5 €) | 41 % | 9/22 | 50–60 % | prvi sat; prva igra Raub 4, Bela 3, Poker 2 |
| DAU/MAU | 19 % | DAU 39 (15.–21.11.) / MAU 204 | 20 % | na pragu, napumpano kampanjom |
| Završeni mečevi, Raub | 58 % | 245/421 (od 8.11.) | 70 % | ispod |
| Završeni mečevi, Žandar | 61 % | 164/268 (od 8.11.) | 70 % | ispod |

Zaključak: Raub je jedini kandidat za glavnu igru, ali bez n ≥ 100. Sljedeće čitanje 29.11.2026 (prve D7 kohorte kampanje 2). Raub oglas treba da vodi na `/?igra=raub`.

### 22.11.2026. — start faze 1 (period mjerenja)

**Zamrzavanje (od 22.11. do presude, ~10–14 dana):** na produkciji se ne mijenja ništa što vidi nov igrač: početna, prvi sto, botovi, dužina partije, pravila Rauba i Bele. Dozvoljeno: popravke pravih grešaka (uz datum u ovom dnevniku, da se zna od kad kohorta važi), popravke mjerenja, rad na granama i stagingu, izmjene koje nov igrač ne vidi.

**Kampanje:**

| Oglas | Link | Cilj | Mjeri se |
|---|---|---|---|
| Raub („Konačno, Raub online!", kampanja `52534136443729`, start 22.11. u 14:31) | danas `kartaonica.com/`, sljedeći oglas `?igra=raub` | ~250 aktiviranih | aktivacija, D1, D7 |
| Bela za ekipu (DE/AT/CH/SE) | `?igra=bela` | ~250 aktiviranih | D1, D7, pozivnice po aktiviranom igraču |

**Veličina uzorka:** cilj je 150–200 igrača po igri koja je kandidat (D1 ±7 p.p., D7 ±5 p.p., razlika među igrama od 15 p.p. vidljiva). Stanje 22.11.: Raub ~65, Bela ~20.

**Prva 4 sata Raub oglasa:** 72 otvaranja na webu, 39 je zaigralo (54 %), 5 Android instalacija pripisano oglasu. Prva igra: Raub 17, Bela 12, Poker 6, Žandar 4. 0 pozivnica. Raub napušten 13 od 22 započeta meča, uzrok se čita iz `left` od 23.11.

**Cijena po igraču (22.11. u 18:57, Meta „Today"):** Raub oglas 2,29 €, 1.975 prikaza, 87 posjeta stranici (0,03 €) → 95 otvaranja, 8 instalacija, **62 zaigralo (≈ 0,04 € po igraču)**, 28 završilo bar jedan meč (≈ 0,08 €). Poređenje: „Ajmo jednu?" (kampanja 2) 24,98 € / ≥ 80 igrača = ≤ 0,31 €; „Ko dijeli?" (kampanja 1) 24,92 € / 6 igrača = 4,15 €. Cijena klika je ista (0,03–0,05 €) u sve tri; razliku pravi poruka.

### 23.11.2026. u 7:42 — Raub oglas, prvih 17 sati (Meta + PostHog)

Kampanja `52534136443729` (`utm_content=52534136459329`), od 22.11. u 14:31. Meta Lifetime: **4,59 €**, 4.377 prikaza, 3.599 ljudi (frekvencija 1,2), 272 klika na link (CTR 6,2 %), 227 učitanih stranica (0,02 €). Ciljanje: BiH, HR, RS, muškarci 18+, Advantage+ uključen. Web (`first_open` sa `utm_campaign`) i Android (`app_install_attributed`) se broje odvojeno; isti čovjek ima dva ID-a.

| Korak | Broj | Cijena |
|---|---|---|
| Otvorili (web 180 + Android 16) | 196 | 0,023 € |
| **Zaigrali** (web 102 + Android 15) | **117** | **0,039 €** |
| Završili bar jedan meč (49 + 8) | 57 | 0,081 € |
| 3+ meča (26 + 5) | 31 | 0,15 € |
| Android instalacija | 16 | 0,29 € |

Aktivacija na webu: 57 % (102/180), u rasponu 50–60 %. Kampanja 2 je imala ≥ 18 %.

**Po prvoj igri (web, kohorta 22.11.):**

| Prva igra | n | Završili meč | 3+ meča | Završeno od započetih |
|---|---|---|---|---|
| Raub | 46 | 18 (39 %) | 9 | 39/88 (44 %) |
| Bela | 28 | 18 (64 %) | 8 | 49/72 (68 %) |
| Poker | 12 | 8 | 4 | 35/43 (81 %) |
| Žandar | 11 | 3 | 3 | 6/28 (21 %) |

Android, Raub: n = 8, 5 završilo meč, 21/25 mečeva završeno (84 %).

**Publika (Meta):** ~87 % muškarci 35+ (45–54 ~29 %, 55–64 ~23 %, 35–44 ~21 %, 65+ ~13 %). 98 % muškaraca je posljedica ciljanja, a ne nalaz: žene nisu testirane. Prikazi: Facebook ~80 % (Reels i feed). Domet: BiH ~68 %, RS ~20 %, HR ~11 %. Otvaranja po dometu: HR ~8,5 %, BiH ~5,5 %, RS ~4,6 % (mali n).

**Društvo (svi igrači od 22.11. u 14 h):** 2 pozivnice, 0 poziva prijateljima, oko 4 igrača po igri za stolom sa drugim čovjekom.

**D1:** nečitljivo. Do 7:42 se od 97 sa weba koji su zaigrali 22.11. vratilo 7, a sa Androida 2 od 15. To je donja granica, jer se igra uglavnom popodne i uveče. Čitanje 24.11. ujutro.

Zaključak:
- Dolazak radi i jeftin je, a oglas nije zasićen.
- Raub na webu gubi ljude usred partije: prekinuto 49 od 88, a na Androidu 4 od 25. Dio prekida su prelasci u aplikaciju (23 klika na ponudu, 16 instalacija). Uzrok se čita iz `left` i snimaka sesija.
- Bela, koja nije reklamirana, drži bolje od Rauba (n mali). Kandidat za glavnu igru više nije samo Raub.
- Žandar sa weba: 22 od 28 mečeva prekinuto.
- Oglas vodi na `/`, pa je pola igrača otišlo na druge igre. Sljedeći Raub oglas neka vodi na `?igra=raub`.
- Budžet ostaje 5–10 € dnevno, a ciljanje se ne mijenja do presude.

### 23.11.2026. u 9:03 — prvi D7 signal

Baza: igrači sa bar jednim `match_started` od 1.11.; prvi dan i prva igra su dan i igra prvog meča (ne `first_open`, pa brojke nisu sasvim uporedive sa očitanjem od 22.11.). Vlasnikovi uređaji nisu izdvojeni.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| D1, prva igra Raub (kohorte 1.–21.11.) | 39 % | 23/59 | 35 % | iznad, n < 100 |
| D1, Žandar | 23 % | 14/62 | 35 % | ispod |
| D1, Poker | 22 % | 13/59 | 35 % | ispod |
| D1, Android | 44 % | 26/59 | 35 % | iznad, n < 100 |
| D1, web | 20 % | 24/121 | 35 % | ispod |
| D7 tačno 7. dan, svi (kohorte 1.–15.11.) | 14 % | 6/44 | 15 % | blizu, nečitljivo |
| D7, Raub | 42 % | 5/12 | 15 % | trend, n premalo |
| D7, web / Android | 16 % / 11 % | 4/25, 2/19 | 15 % | nečitljivo |
| D1 kohorte 22.11. (Raub oglas) do 9:03 | Raub 6/63, Bela 3/37 | — | — | donja granica, čitanje 24.11. |
| DAU/MAU | 18 % | DAU 59 (16.–22.11.) / MAU 332 | 20 % | napumpano kampanjom |
| Završeni mečevi od 8.11. | Raub 59 %, Žandar 61 %, Bela 63 %, Poker 92 % | 346/589, 190/310, 85/135, 368/400 | 70 % | ispod; poker prije 22.11. nepouzdan |

Zaključak: prvi D7 signal ide u prilog Raubu, ali na 12 igrača. Odluka ostaje za 29.11.

### 23.11.2026. u 20:17 — D1 kohorte 22.11. i uzrok prekida

Baza kao u očitanju od 9:03 (prvi `match_started` od 1.11., povratak tačno N-ti dan); vlasnikov S10e izdvojen. Dan 23.11. još traje, pa je D1 kohorte 22.11. donja granica.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| D1 kohorte 22.11., svi | 23 % | 30/132 | 35 % | ispod, dan nije gotov |
| D1 22.11., Raub web / Android | 20 % / 58 % | 10/51, 7/12 | 35 % | web ispod |
| D1 22.11., Bela web / Android | 13 % / 2 od 6 | 4/31, 2/6 | 35 % | ispod |
| D1 22.11., web / Android | 18 % / 46 % | 19/108, 11/24 | 35 % | razlika platforme veća od razlike igara |
| D7 tačno 7. dan, Raub (kohorte 1.–16.11.) | 32 % | 7/22 | 15 % | iznad, n premalo |
| D7, Poker | 18 % | 4/22 | 15 % | iznad, n premalo |
| D7, Žandar | 0 % | 0/32 | 15 % | ispod, i na webu i na Androidu |
| Završeni (po čovjeku) od 22.11. 14:31, Raub web / Android | 51 % / 68 % | 96/187, 104/154 | 70 % | ispod |
| Završeni, Bela web / Poker web / Žandar web | 73 % / 70 % / 45 % | 135/185, 73/104, 15/33 | 70 % | Žandar ispod |
| DAU | 160 (22.11.), 145 (23.11. do 20 h) | — | — | prije oglasa ~42 (16.–21.11.); Android 59 = najviše do sada |

**Raub oglas, web (`first_open` sa `utm_content`):** 22.11. 168 otvorilo → 98 zaigralo (58 %) → 50 završilo meč → 21 sa 3+; 23.11. do 20 h 86 → 44 (51 %) → 17 → 4. Prva igra Raub: 47 % prvog dana, 75 % drugog.

**Uzrok prekida Rauba na webu:** od 91 prekida samo 7 nosi `left` (dugme „Napusti", medijan 2 ruke). Ostalih 84 (68 ljudi) je zatvoren tab ili pad veze: medijan 6 ruka, polovina posle 6+ ruka, samo 3 su kliknula ponudu aplikacije, 31 se kasnije vratio. Završen Raub traje medijan 22 ruke / 26,5 min na webu (Android 20 / 23 min). Trajanje prekida nosi i čekanje 30 s + 10 min, pa minute prekida nisu vrijeme igre. Žandar ne šalje `left`.

Zaključak:
- Web je slaba karika, ne samo igra: Raub D1 20 % na webu naspram 58 % na Androidu. Dio „nepovratka" na webu je prelazak u aplikaciju (dva ID-a).
- Raub na webu se ne napušta dugmetom nego tabom, oko četvrtine partije. Kandidat-uzrok: dužina partije (~25 min) za igrača iz oglasa. Ovo se ne mijenja u zamrzavanju; mjeri se dalje.
- Žandar: D7 0/32 i 45 % završenih na webu — kandidat za izlazak iz izbora glavne igre.
- Sljedeće čitanje 24.11. ujutro (konačan D1 kohorte 22.11.), presuda ostaje 29.11.

### 24.11.2026. ujutro — konačan D1 kohorte 22.11.

Baza kao u očitanju od 23.11. (prvi `match_started` od 1.11., povratak tačno N-ti dan, `Europe/Sarajevo`); vlasnikov S10e izdvojen. Igra i platforma su igra i platforma prvog meča.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D1 kohorte 22.11., svi (konačno)** | 26 % | 34/131 | 35 % | ispod |
| D1 22.11., web / Android | 21 % / 46 % | 23/107, 11/24 | 35 % | Android iznad, web ispod |
| D1 22.11., Raub web / Android | 24 % / 58 % | 12/51, 7/12 | 35 % | web ispod |
| D1 22.11., Bela web / Poker web / Žandar web | 20 % / 27 % / 1 od 11 | 6/30, 4/15 | 35 % | ispod |
| **D1, prva igra Raub na webu, kohorte 1.–22.11.** | **28 %** | **27/97** | 35 % | **ispod, n ≈ 100 — prvo čitanje blizu presude** |
| D1, prva igra Raub na Androidu, kohorte 1.–22.11. | 63 % | 15/24 | 35 % | iznad, n premalo |
| D1 kohorte 1.–21.11. po igri: Raub / Poker / Žandar | 40 % / 23 % / 20 % | 23/58, 13/57, 12/59 | 35 % | samo Raub iznad |
| D7 tačno 7. dan (kohorte 1.–16.11.): Raub / Poker / Žandar | 29 % / 14 % / 0 % | 6/21, 3/21, 0/29 | 15 % | Raub iznad, n premalo |
| D7, Android / web | 19 % / 9 % | 5/27, 4/44 | 15 % | — |
| DAU | 160 (22.11.), **207 (23.11., rekord; Android 80)** | — | — | prije oglasa ~42 (16.–21.11.) |
| DAU/MAU | 18 % | prosjek DAU 83 (17.–23.11.) / MAU 454 | 20 % | napumpano kampanjom |
| Završeni (po čovjeku, od 22.11. 14:31), Raub web / Android | 56 % / 70 % | 145/260, 165/235 | 70 % | web ispod; od 111 prekida na webu samo 11 dugmetom |
| Završeni, Bela web / Poker web / Žandar web | 75 % / 67 % / 49 % | 198/264, 84/125, 21/43 | 70 % | Žandar ispod |

**Raub oglas, web (`first_open` sa `utm_content`):** 22.11. 168 → 98 zaigralo (58 %) → 51 završilo meč → 23 sa 3+; 23.11. 135 → 70 (52 %) → 39 → 14. Aktivacija drži u rasponu 50–60 %, završetak prvog meča ~30 % otvaranja oba dana. Potrošnja posle 23.11. 7:42 nije pročitana (Meta nije povezana).

Zaključak:
- Platforma razdvaja više od igre: ista igra (Raub) ima D1 24 % na webu i 58 % na Androidu. Raub na webu, n = 97, je 28 % — ispod praga, i to se sa kohortom 23.11. (60 igrača) neće popraviti na 35 %.
- Prelazak web → aplikacija (izmjereno istog jutra): od 83 Android instalacije 22.–24.11. njih 46 nosi `utm_content` Raub oglasa (fb 31, ig 15) — a oglas vodi na web, pa su sve prošle kroz ponudu aplikacije; još 2 `home_strip`, 20 organski Play, 15 bez referrera. Web igrači kohorti 22. i 23.11. koji su kliknuli ponudu: 15, od njih 0 vraćenih na webu (prešli su). Većina je kliknula prije prvog meča na webu, pa web D1 ispravljen za prelazak ide najviše na 28 % (23+7)/107, odnosno 23 % bez njih u bazi. Web je i dalje ispod praga; Android D1 46 % je uglavnom ISTA publika iz oglasa, ne organski lojalni igrači.
- Raub ostaje jedini kandidat po D1 i D7; Žandar je ispod na svemu (D7 0/29) — predlog: izbaciti ga iz izbora glavne igre na presudi 29.11.
- Kandidat za presudu 29.11.: „Raub na Androidu" umjesto „Raub" — tada oglas treba voditi na Play, a ne na web.

### 27.11.2026. uveče — Raub na Androidu prelazi D1 na n ≥ 100

Baza kao u očitanju od 24.11. (prvi `match_started` od 1.11., povratak tačno N-ti dan, `Europe/Sarajevo`, `app_env = production`); vlasnikov S10e izdvojen. Igra i platforma su igra i platforma prvog meča. D1 do kohorte 25.11. (zaključno), D7 do kohorte 19.11.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D1, prva igra Raub na Androidu, kohorte 1.–25.11.** | **71 %** | **91/129** | 35 % | **iznad, n ≥ 100; kohorte 22.–23. 64 % (25/39), 24.–25. 75 % (58/77)** |
| **D1, prva igra Raub na webu, kohorte 1.–25.11.** | **34 %** | **127/376** | 35 % | **tik ispod; kohorte 22.–23. 31 % (34/111), 24.–25. 36 % (78/219)** |
| D1 Bela, Android / web (22.–25.11.) | 57 % / 25 % | 30/53, 31/123 | 35 % | Android iznad, n < 100 |
| D1 Poker, Android / web | 43 % / 18 % | 18/42, 15/84 | 35 % | web ispod |
| D1 Žandar, Android / web | 41 % / 10 % | 18/44, 5/52 | 35 % | web jako ispod |
| D1 po dnevnoj kohorti, web | 21 / 31 / 35 / 31 % | 22., 23., 24., 25.11. (n 108, 93, 122, 191) | 35 % | raste, ispod |
| D1 po dnevnoj kohorti, Android | 46 / 54 / 61 / 71 % | 22., 23., 24., 25.11. (n 24, 48, 44, 94) | 35 % | raste |
| Provjera D1 bez igre preko ponoći (povratak tek poslije 6 h), kohorte 24.–25. | Raub Android 71 % / web 34 % | 55/77, 74/219 | — | povratak je stvaran |
| D7 tačno 7. dan, svi (kohorte 1.–19.11.) | 15 % | 23/158 | 15 % | na pragu |
| D7 Raub / Poker / Žandar | 24 % / 15 % / 5 % | 12/50, 8/53, 3/55 | 15 % | Raub iznad, n < 100 |
| DAU | 282 / 436 / 445 / 478 (24.–27.11.) | — | — | prije oglasa ~42; 27.11. web 296, Android 182 |
| DAU/MAU | 22 % | prosjek DAU 292 (21.–27.11.) / MAU 1.321 | 20 % | napumpano kampanjom, ne broji se |
| Završeni (po čovjeku, od 24.11.), Raub web / Android | 55 % / 68 % | 898/1.621, 1.019/1.503 | 70 % | web ispod |
| Završeni, Bela web / Android | 76 % / 79 % | 857/1.133, 429/544 | 70 % | iznad |
| Završeni, Poker web / Android | 72 % / 78 % | 344/475, 261/336 | 70 % | iznad |
| Završeni, Žandar web / Android | 44 % / 52 % | 68/154, 78/150 | 70 % | ispod |

**Oglasi, web (`first_open` sa `utm_content`, od 22.11.):**

| Oglas | Otvorili | Zaigrali | Prva igra (Raub / Bela / Poker / Žandar) | D1 (kohorte do 25.11.) |
|---|---|---|---|---|
| `52534743438329` (od 24.11.) | 665 | 396 (60 %) | 271 / 102 / 20 / 3 | 33 % (73/224) |
| `52534136459329` (prvi Raub oglas, 22.11.) | 350 | 201 (57 %) | 111 / 57 / 19 / 14 | 26 % (51/197) |
| bez `utm_content` | 167 | 101 (60 %) | 52 / 32 / 14 / 3 | 36 % (20/56) |
| `52535479664929` (od 26.11.) | 116 | 52 (45 %) | 14 / 33 / 5 / 0 | nečitljivo |

Sadržaj oglasa `…743438329` i `…479664929` nije provjeren; po izboru prve igre drugi je vjerovatno Bela. Potrošnja nije pročitana (Meta nije povezana), pa nema cijene po igraču.

**Android instalacije (`app_install_attributed`, 22.–27.11.):** oglas `…743438329` 12 / 47 / 29 / 28 (24.–27.11.); organski Play 7 / 11 / 13 / 25 / 14 / 24 (22.–27.11.) — raste, dio je vjerovatno ljudi koji su vidjeli oglas pa potražili aplikaciju.

**Push v2:** `push_sent` 46, `push_opened` 3, `reminder_would_send` 21 (od 22.11.) — nečitljivo.

Zaključak:
- Raub na Androidu je prva kombinacija igre i platforme koja prelazi D1 na n ≥ 100, na dvije uzastopne kohorte. D7 te publike stiže od 29.11.
- Android kohorta je samoizabrana: dobar dio su igrači iz web oglasa koji su prešli u aplikaciju (dva ID-a). „Raub na Androidu" zato još nije dokazan kao kanal — treba oglas koji vodi pravo na Play.
- Platforma razdvaja više od igre: sve četiri igre na Androidu imaju D1 41–71 %, na webu 10–34 %.
- Raub na webu i dalje gubi 45 % mečeva (uglavnom zatvoren tab, vidi 23.11.). Bela i Poker su iznad 70 % završenih.
- Oglas `…743438329` dovodi bolje igrače od prvog Raub oglasa (aktivacija 60 % naspram 57 %, D1 33 % naspram 26 %).
- Dva nova oglasa (24. i 26.11.) mijenjaju sastav kohorti u zamrzavanju; za presudu se čita po oglasu.
- Sljedeće: 29.11. D7 kohorte 22.11., posebno Raub na Androidu; Raub oglas direktno na Play; snimci prekinutih Raub partija na webu; upisati potrošnju sva tri oglasa; Žandar izbaciti iz izbora glavne igre.

**Dopuna 27.11. — „Vrati se za sto":** `table_resume_click` je na produkciji od 22.11.: 6 → 18 → 25 → 33 → 35 → 33 klikova dnevno, 31 osoba 27.11. Za sljedeće čitanje: koliko tih povrataka završi partiju.

**⚠ Lom serije „završeno" (grana `fix/afk-match-end`, changelog 234):** od deploya te grane `match_ended` računa partiju kao završenu samo ako je igrač sam odigrao bar 50 % poteza (ostalo `abandoned` + `afk`), sto koji 10 min čeka „Sljedeća ruka" protiv botova je `abandoned` + `stalled`, a Žandar sada šalje `left` kao ostale igre. Udio završenih i broj završenih na profilu zato **padaju poslije deploya bez promjene igre** — najviše Žandar na webu. Serije završenih mečeva se ne porede preko tog datuma; za poređenje unazad isključiti `afk`/`stalled` ili čitati odvojeno. Na produkciji najkasnije od **28.11.2026. u 9:11** (tip `b6867b3`); tačan trenutak prvog deploya je u Railway Deployments — za poređenje uzimati od 28.11. D1/D7 se ne mijenjaju (baza je `match_started`).

### 28.11.2026. — sedmični pregled (dan prije presude)

Baza kao 27.11. (prvi `match_started` od 1.11., tačan N-ti dan, `Europe/Sarajevo`, `app_env = production`, S10e izdvojen). D1 do kohorte 26.11., D3 kohorte 22.–24.11., D7 kohorte 1.–20.11. Dan 28.11. traje.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D1 Raub Android, kohorte 1.–26.11.** | **70 %** | 114/163 | 35 % | iznad; kohorta 26.11. 68 % (23/34) — treća uzastopna |
| D1 Raub web, 1.–26.11. | 33 % | 152/455 | 35 % | ispod; 26.11. 32 % (25/79) |
| D1 Bela Android / web, 22.–26.11. | 56 % / 28 % | 35/63, 45/160 | 35 % | web kohorta 26.11. 38 % (14/37) |
| D1 Žandar web, 1.–26.11. | 9 % | 5/53 | 35 % | jako ispod |
| **D3 Raub Android / web, kohorte 22.–24.11.** | **45 % / 16 %** | 26/58, 31/190 | — | rani signal za D7 kohorte iz oglasa |
| D3 Bela Android / web | 29 % / 18 % | 10/35, 15/85 | — | — |
| D7 svi, kohorte 1.–20.11. | 15 % | 25/171 | 15 % | na pragu |
| D7 Android: Raub / Poker / Žandar | 55 % / 40 % / 10 % | 6/11, 6/15, 3/29 | 15 % | n premalo |
| D7 web: Raub / Poker / Žandar | 16 % / 5 % / 3 % | 7/43, 2/43, 1/30 | 15 % | samo Raub na pragu |
| DAU | 445 / **546** (26., 27.11. — rekord; web 346, Android 200) | — | — | vraćenih 257 / 269 = ~50 % DAU (prije oglasa ~25) |
| Otvaranja (web + Android) | 271 / 415 (26., 27.11.) | — | — | aktivacija web 58 % / 54 %, Android 88 % / 78 % |
| Android instalacije 24.–27.11. | 49 / 100 / 60 / 89 | — | — | oglas `…743438329` 119, organski Play 80, bez referrera 62, `apps.facebook.com` 8 (prvi put, 27.11.) |
| Završeni (po čovjeku, 24.–27.11.) Raub web / Android | 55 % / 69 % | 960/1.735, 1.119/1.628 | 70 % | bez promjene |
| Završeni Bela / Poker / Žandar, web | 76 % / 73 % / 45 % | 959/1.264, 373/513, 75/165 | 70 % | — |
| Push v2 | 4 / 4 / 18 / 23 poslato, 0 / 0 / 1 / 3 otvoreno (24.–27.11.) | — | — | nečitljivo |
| `table_resume_click` | 25 / 33 / 35 / 37 (24.–27.11.) | 34 osobe 27.11. | — | raste |

**Oglasi, web (D1 kohorte 22.–26.11., D3 22.–24.11.):** `…743438329` D1 33 % (107/326), D3 21 % (14/66); `…136459329` D1 26 % (51/198), D3 14 % (27/195); bez `utm` D1 36 % (27/76).

**⚠ 28.11.:** udio završenih pada (Bela web 60 %, Poker web 65 %) — vjerovatno lom serije zbog `fix/afk-match-end` na produkciji 28.11. (`b6867b3`), ne promjena igre. Ne porediti sa 24.–27.11.

Zaključak:
- Raub na Androidu drži D1 ~70 % treću kohortu zaredom, a D3 45 % kohorti iz oglasa daje razlog da D7 pređe 15 %. Presuda 29.11. čita D7 kohorte 22.11. (Android n = 24 — premalo samo za sebe; skupno 22.–23. n ≈ 63 tek 30.11.).
- Web ne stiže prag ni na jednoj igri; Raub web D1 je ravan (31–36 %) sedmicu dana. Bela web je jedini web segment koji raste.
- Baza vraćenih se formira: polovina DAU-a su igrači koji su već igrali ranije.
- Žandar: D1 web 9 %, D7 web 3 % — izbaciti iz izbora glavne igre.
- Push je premalen da išta pomjeri; `table_resume_click` je jači povratni kanal od pusha.

### 28.11.2026. uveče — kriva po danima, društvo i plan do januara

Baza kao 28.11. (prvi `match_started` od 1.11., tačan N-ti dan, `Europe/Sarajevo`, `app_env = production`); vlasnikov S10e ovaj put **nije** izdvojen (razlika ≤ 1 igrač po kohorti). Dan 28.11. traje, pa su D1 kohorte 27.11., D5 kohorte 23.11. i D6 kohorte 22.11. donja granica.

| Metrika (kohorte iz oglasa) | Android | Web |
|---|---|---|
| D1, kohorte 22.–26.11. | **63 %** (167/266) | 30 % (197/646) |
| D3, kohorte 22.–25.11. | **37 %** (77/210) — 33 / 46 / 30 / 36 % po danu | 13 % (68/514) |
| D5, kohorta 22.11. | 33 % (8/24) | 15 % (16/108) |
| Prosječno aktivnih dana do sada (kohorte 22.–23.11.) | 2,9–3,1 | 1,8–1,9 |

| Metrika | Vrijednost | Napomena |
|---|---|---|
| Dugi rep: prvi meč prije 13.11., aktivni 24.–28.11. | 6 % (3/53) | mali n i slabiji proizvod, ali jedini podatak o D30 — upozorenje |
| Igrači sa 10+ / 50+ mečeva (od 1.10.) | 269 / 15 | baza za Sean Ellis anketu |
| Mečevi sa 2+ prava čovjeka, sedmica od 23.11. | 4,3 % (323/7.543) | privatni sto 243 meča |
| Pozivači (`invite_shared` ili `friend_invite_sent`), sedmica od 23.11. | 2,2 % (27/1.250) | 63 pozivnice |
| Registrovani nalozi, sedmica od 23.11. | 95 | — |
| Potrošnja u Sheetu troškova | 50 € (samo kampanje 31.10. i 15.11.) | Raub oglasi od 22.11. nisu upisani, pa nema CAC-a |

Zaključak:
- Raub na Androidu je vrlo blizu PMF-a za prvu sedmicu: D1 ~63–70 %, D3 37 % na n = 210. Formalni D7 kohorti 22.–25.11. stiže 30.11.–2.12.
- Nije dokazano: (1) Android publika je samoizabrana (prešla sa weba poslije igranja), pa hladna instalacija sa Play-a nije izmjerena; (2) D30 i oblik krive (dugi rep 3/53 je upozorenje); (3) Sean Ellis.
- Društva skoro nema (4 % mečeva sa ljudima, 2 % pozivača). Bez toga nema ekonomije žetona ni dugog povratka.
- Web je lijevak ka aplikaciji, a ne mjesto za PMF.
- Kohorte od 28.11. se čitaju odvojeno: 1.5.2 i AFK (`b6867b3`) mijenjaju ono što nov igrač vidi.

**Plan (preporuka, 28.11.2026):**

| Kad | Šta |
|---|---|
| 29.11.–1.12. | Railway postavke iz `railway.json` u dashboard (ističe 1.12.); oglas koji vodi pravo na Play (~5 €/dan, web Raub oglas ostaje ~5 €/dan za poređenje); Sean Ellis anketa za 10+ mečeva; potrošnja oglasa u Sheet; početak pravnog puta do merchant naloga |
| 30.11.–2.12. | **D7 presuda, Raub Android** (kohorte 22.–25.11., n ≈ 210) |
| ~8.–10.12. | D7 kohorte sa Play-a (cilj n ≥ 100 instalacija); D14 kohorti iz oglasa; lažna vrata „Bez reklama 2,99 €" i „Paket podloga" samo za 10+ mečeva |
| 10.–20.12. | AAB sa reklamama (ugašenim) i Ligom; izmjeriti istovremeno online ljude 20–22 h (osnova za žive stolove) |
| 20.12.–6.1. | Prazničko skaliranje na 20–30 €/dan ako D7 sa Play-a drži; društvena poruka; dijaspora (Bela, DE/AT/CH/SE) zasebno |
| ~25.12. | **D30 i D30/D7** kohorti iz oglasa — puna PMF presuda |
| od ~5.1.2027 | A/B reklama (sa nagradom za kozmetiku + najviše jedna između partija, ne prvog dana), samo Android, 50/50 sa kontrolom, pad D7 ≤ 2 p.p. |

Žandar se ne reklamira (D1 web 9 %, završeno 45 %). Nove igre se ne dodaju. Razvoj: infrastruktura → Liga/rang (dugi povratak) → ljudi za istim stolom. Kraća prva Raub partija za novog igrača samo kao A/B (odluka 35).

### 29.11.2026. u 12:00 — rupa u PostHogu, app oglas i stanje pred D7

Baza kao 28.11. (S10e izdvojen). **⚠ 28.11. od 19:16 do 22:18 PostHog nije primao događaje, ni serverske**, pa su DAU 28.11. i svaki povratak koji pada na 28.11. donja granica. Dan 29.11. traje.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D1 Raub Android, 1.–27.11.** | **68 %** | 138/203 | 35 % | iznad; kohorta 27.11. ≥ 60 % (24/40) — četvrta zaredom |
| D1 Raub web, 1.–27.11. | 32 % | 176/547 | 35 % | ispod; 27.11. 26 % (24/92) |
| D1 Bela Android / web, 22.–27.11. | 53 % / 23 % | 43/81, 60/257 | 35 % | web 27.11. 15 % (15/97) |
| D1 Poker Android / web | 47 % / 18 % | 28/59, 21/114 | 35 % | — |
| D1 Žandar Android / web | 45 % / 9 % | 24/53, 5/54 | 35 % | — |
| D3 Raub Android / web, 22.–25.11. | 51 % / 19 % | 59/116, 62/330 | — | donja granica |
| D3 Bela Android / web, 22.–25.11. | 30 % / 14 % | 16/53, 17/123 | — | donja granica |
| D5 Raub Android, 22.–23.11. | 44 % | 17/39 | — | svi Android 22/72, web 26/201 |
| D7 kohorte 1.–21.11. | 16 % | 28/179 | 15 % | Raub 16/59, Poker 8/58, Žandar 4/62 |
| D7 kohorta 22.11., do podneva | 1/24 Android, 7/108 web | — | 15 % | nečitljivo, dan traje |
| DAU 28.11. / 29.11. do podneva | ≥ 471 / 293 | — | — | 28.11. vraćenih 287; Android prvi put iznad weba (236 : 235) |
| Završeni 28.–29.11. (novo pravilo) Raub web / Android | 55 % / 66 % | 264/482, 476/725 | 70 % | `stalled` 78 i 59 partija; `afk` ukupno 5 (sve igre) |
| Završeni Bela web / Android, Poker / Žandar web | 74 / 74 / 74 / 44 % | 277/376, 252/339, 64/87, 24/54 | 70 % | — |
| App oglas (Play direktno, od 28.11.): instalirao → zaigrao | 94 % | 48/51 | — | Bela 23, Raub 20; D1 od 30.11. |
| D1 web oglas 26.11. | 9 % | 5/53 | 35 % | ne vraća ljude; bez novih otvaranja od očitanja 28.11. |
| A/B dozvola: odmah / sa razlogom | 17 % / 9 % | 7/42, 3/35 | n ≥ 100 | trend |
| Mejl statistika | 4 došla, 2 zaigrala, 1 instalacija | 134 poslata | — | od 28.11. bez novih klikova |

Zaključak:
- Presude za D7 još nema; Raub Android dobija n ≥ 100 (kohorte 22.–25.11., n = 116) ujutro 3.12.
- Rast Bele na webu nije potvrđen; skok 27.11. je uglavnom oglas 26.11.
- App oglas je prva hladna Android publika i jedini odgovor na pitanje samoizbora. Čitati ga odvojeno od prelaza sa weba.
- „Sljedeća ruka" bez igrača 10 min je 16 % Raub partija na webu; to napuštanje se ranije nije vidjelo.

### 29.11.2026. — pregled: kriva, curenje, prihod i hipoteze

Dopuna očitanja od 12:00. Baza ista (S10e izdvojen), ali su izbačeni i povratci koji padaju na 28.11. (rupa u PostHogu) i 29.11. (dan traje), pa se brojke razlikuju od donjih granica iz reda iznad. Kohorte iz oglasa, od 22.11.

| Metrika | Android | Web |
|---|---|---|
| D1 (kohorte 22.–26.11.) | 63 % (167/266) | 30 % (197/646) |
| D2 / D3 | 46 % (96/210) / 37 % (43/116) | 20 % (104/514) / 15 % (50/323) |
| D4 / D5 | 36 % (26/72) / 33 % (8/24) | 14 % (28/201) / 15 % (16/108) |
| D3 Raub, kohorte 22.–24.11. | 45 % (26/58) | 16 % (31/190) |
| D7, kohorte 16.–21.11. | 38 % (15/39) | 7 % (7/96) |
| Bez ijedne završene partije prvog dana (22.–26.11.) | 21 % (57/266) | 44 % (286/646) |
| D3 sa 0–1 / 2+ završene partije prvog dana (22.–24.11.) | 28 % (20/72) / 52 % (23/44) | 10 % (23/240) / 33 % (27/83) |
| D1 uz pobjedu / poraz u prvoj završenoj partiji | 72 % (71/98) / 67 % (89/132) | 43 % (66/153) / 46 % (114/247) |
| D1 sa čovjekom za stolom prvog dana / bez | 87 % (33/38) / 59 % (134/228) | 45 % (38/84) / 28 % (159/562) |

| Metrika | Vrijednost |
|---|---|
| Stariji igrači (prvi meč prije 22.11.) | D14 1/55, D30 0/29, slabiji proizvod i mali n, upozorenje |
| Vraćeni u DAU | 29 (22.11.) → 269 (27.11.) → 287 (28.11., donja granica) |
| Android Raub D1–D4 / Bela D1–D4 | 71 / 52 / 45 / 49 % (n 150 / 116 / 58 / 39) · 56 / 38 / 29 / 14 % (n 63 / 53 / 35 / 22) |
| Završenih partija po igraču dnevno (23.–27.11.) | Raub Android 2,4, web 1,3; Bela 2,3 i 2,5 |
| Mečevi sa 2+ čovjeka, 25.–27.11. od 20 do 22 h | Raub 8,5 %, Bela 4,2 %; Raub brza igra 15/351 |
| Raub partija koje počnu u minuti, 20–22 h | 1,13 (procjena: prozor 10 s ~17 % uparivanja, 15 s ~25 %) |
| Igrači sa 10+ / 20+ mečeva od 1.11. | 305 / 132; ovih 132 (8 %) odigra 45 % mečeva |
| Lažna vrata, tapnulo od viđenih | Remi 22 % (290/1.326), Tablić 13 % (211/1.569) |
| Potrošnja oglasa od 22.11. (Sheet, upisano do 28.11.) | 48,72 € → ≈ 0,05 € po igraču sa oglasnim izvorom (~1.018) |

Zaključak:
- Android ima jak rani povratak i Raub ga nosi. Bela na Androidu zasad pada (D4 3/22). Web ostaje lijevak ka aplikaciji.
- Najveće curenje je web igrač koji prvog dana ne završi nijednu partiju. Kandidat za aktivaciju: 2 završene partije prvog dana (veza, ne uzrok; odluka poslije D7).
- Pobjeda u prvoj partiji skoro ne mijenja D1, pa težina botova nije prioritet. Registracija ne mijenja D3 (9/23 naspram 34/93).
- Nizak udio ljudi za stolom u brzoj igri odgovara prozoru uparivanja od 2 s.
- Usko grlo postaje prihod po igraču: sredina modela za reklame je ~0,004 €/DAU (`BUSINESS_CASE.md` §5.6).
- Hipoteze H1–H10 sa testovima, pragovima i rokovima: `docs/HIPOTEZE.md`. Presude se upisuju ovdje.

### 30.11.2026. — kartica za ocjenu uključena i izdanje od 29.11. (za čitanje kohorti)

- **Kartica za ocjenu: datum uključenja 30.11.2026.** `REVIEW_PROMPT=1` je na produkcijskom serveru (potvrđeno u `/api/app-config` 30.11. u 0:07). Samo Android 1.5.3 (`versionCode 17`); starije verzije je nemaju, pa je igrači vide tek kad 1.5.3 stigne sa Play-a. Datum izlaska 1.5.3 još nije upisan.
- **Android kohorte od 30.11. čitati odvojeno** (SPEC_OCJENE, O6).
- **Izdanje na produkciji 29.11. u 23:53** (server `968badc`; web od ~0:02 30.11.): botovi 20 % brži u sve igre, sljedeća ruka sama za 30 s kad sjede bar dva čovjeka, Bela zvanja prije prve karte, iOS lista na webu. Brži botovi i Bela važe i za postojeću aplikaciju. Povratak od 30.11. (time i D7 kohorti 23.–25.11.) nastaje sa tim izmjenama; trajanje partija od 30.11. ne porediti sa ranijim.

### 30.11.2026. u 12:05 — sedmični pregled (23.–29.11. naspram 16.–22.11.)

Baza kao 28.11. (prvi `match_started` od 1.11., tačan N-ti dan, `Europe/Sarajevo`, `app_env = production`, S10e izdvojen). Dan 30.11. nije računat. ⚠ Rupa 28.11. (19:16–22:18): D1 kohorte 27.11., D3 kohorte 25.11., D5 kohorte 23.11. i D7 kohorte 21.11. su donja granica.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| D1 Raub Android / web, 1.–28.11. | 68 % / 32 % | 168/248, 197/616 | 35 % | Android iznad; kohorte 24.–26. 73 % (81/111), 27.–28. 64 % (54/85) |
| **D1 Bela Android, 22.–28.11.** | **51 %** | 52/102 | 35 % | **prvi put n ≥ 100**; kohorte 27.–28. 44 % (17/39); web 22 % (62/285) |
| D1 Poker / Žandar Android | 47 % / 46 % | 33/70, 26/57 | 35 % | n < 100; web 19 % (22/118), 9 % (5/56) |
| D3 Raub Android / web, 22.–26.11. | 50 % / 18 % | 75/150, 75/409 | — | Bela 32 % / 18 % (20/63, 29/160) |
| **D7 Android, sve igre, kohorte 16.–22.11.** | **35 %** | 22/63 | 15 % | iznad (interval oko 24–47 %), n < 100; kohorta 22.11. 7/24 |
| D7 web, 16.–22.11. | 9 % | 18/204 | 15 % | ispod; kohorta 22.11. 11/108 |
| Hladni app oglas, D1 kohorte 28.11. | 55 % | 12/22 | 45 % (H2) | nečitljivo; 29.11. zaigralo još 66 |
| D1 web, kohorta 28.11. | 23 % | 24/103 | 35 % | ispod (22.–26.11.: 30 %) |
| DAU 29.11. | **555, rekord** (Android 317, web 238) | — | — | vraćenih 345 (62 %); sedmični prosjek 59 → 420 |
| WAU / mečevi | 282 → 1.549 / 1.217 → 10.420 | — | — | — |
| Aktivacija web / Android (23.–29.11.) | 59 % / 93 % | 845/1.443, 507/547 | 50–60 % | web sedmicu ranije 34 % |
| Završeni 28.–29.11. (novo pravilo) Raub web / Android | 57 % / 67 % | 419/730, 874/1.298 | 70 % | `stalled` 123 (17 %) / 102 (8 %) |
| Završeni Bela web / Android, Poker / Žandar web | 75 / 75 / 73 / 47 % | 420/558, 443/591, 101/138, 39/83 | 70 % | — |
| Mečevi sa 2+ čovjeka / pozivači | 4,2 % / 2,2 % | 435/10.420, 34/1.549 | — | bez promjene |
| A/B dozvola: odmah / sa razlogom | 18 % / 10 % | 14/76, 6/61 | n ≥ 100 | trend |
| Podsjetnici (push) 27.–29.11. | 45 poslato, 2 otvorena | — | — | slabo |

**1.5.3 je na Play-u:** prvi događaj `862daa1` 30.11. u 0:59, do podneva 20 igrača. Izvor `push_opened` tipa `announcement` (12 otvaranja 29.11.) nije provjeren; `push_sent` za njega nema.

Zaključak: Android drži D7 iznad praga i na svim igrama zajedno, ali presuda čeka n ≥ 100 (sve igre ujutro 1.12., Raub 3.12.). Novi Android igrači od 27.11. dolaze više kroz Belu, pa ukupan D1 pada zbog sastava i zbog nižeg D1 unutar Rauba i Bele. `stalled` je najveći popravljiv gubitak Rauba na webu.

### 1.12.2026. u 23:00 — sedmični pregled (24.–30.11. naspram 17.–23.11.) i zatvaranje novembra

Baza kao 30.11. (S10e izdvojen u povratku, DAU i mečevima; nije u očitanju web pada, hladnog oglasa i A/B dozvole). Dan 1.12. traje još sat: D1 kohorte 30.11. i D7 kohorte 24.11. su donja granica. Rupa 28.11. i dalje važi (D3 kohorte 25.11., D5 kohorte 23.11., D7 kohorte 21.11.).

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D7 Android, sve igre, kohorte 16.–23.11.** | **34 %** (interval 26–43 %) | 38/111 | 15 % | **iznad, prvi put n ≥ 100**; kohorta 23.11. 16/48 |
| D7 Raub Android, 22.–24.11. | 38 % | 22/58 | 15 % | kohorta 25.11. (n = 58) stiže 2.12; i bez ijednog povratka skupno je 22/116 = 19 %, pa H1 ne može pasti ispod 15 % na D7 |
| D7 web, kohorte 16.–23.11. | 7 % | 20/297 | 15 % | ispod |
| D1 Android, kohorte 24.–29.11. | 58 % | 268/466 | 35 % | po danu 61 / 71 / 64 / 56 / 57 / 44 %; 30.11. ≥ 28/45 |
| D3 / D5 Android, kohorte 22.–27.11. / 22.–25.11. | 45 % / 35 % | 152/338, 74/210 | — | — |
| **Hladni app oglas, D1 kohorte 28.–30.11.** | FB 48 %, FB + IG 50 % | 49/103, 58/116 | 45 % (H2) | iznad na tački, interval 38–57 %; D7 od 5.12. |
| **Web D1, kohorta 29.11.** | **8 %** | 7/91 | 35 % | vidi „Web bez oglasa" |
| Aktivacija Android / web, kohorte 24.–30.11. | 73 % / 30 % | 393/538, 404/1.352 | osnova 71 / 29 | kohorta 30.11. djelimična (prošla 24 h) |
| Povratak 48–96 h Android / web, 22.–27.11. | 53 % / 11 % | 197/374, 155/1.352 | osnova 52 / 14 | — |
| DAU 30.11. / 1.12. (do 23 h) | 343 / 405 | Android 274 / 330, web 69 / 75 | — | Android 1.12. rekord; vraćenih na Androidu 199 → 229 → 254 |
| WAU / mečevi | 402 → 1.533 / 1.782 → 11.360 | — | — | Android WAU 115 → 591 |
| Novembar MAU / DAU:MAU | 1.824 / 24 % (prosjek DAU 440) | Android 33 % (210 / 641) | 20 % | napumpano kampanjom |
| Završeni 30.11.–1.12. Raub Android / web | 69 % / 62 % | 1.039/1.502, 163/264 | 70 % | 28.–29.11. 67 / 57 % |
| Završeni Bela Android / web, Poker Android | 83 / 81 / 82 % | 734/882, 227/279, 277/338 | 70 % | 28.–29.11. 75 / 75 / 77 % |
| Medijan završene partije, Raub / Bela Android | 18,8 / 10,2 min | — | — | 28.–29.11. 22,9 / 12,0 (botovi 20 % brži) |
| Android igrači koji su tog dana sjeli sa čovjekom | 18 % (60/330, 1.12.) | — | — | mečevi sa 2+ čovjeka 4,2 % (479/11.360) |
| A/B dozvola: odmah / sa razlogom | 21 % / 11 % | 26/122, 11/103 | n ≥ 100 | razlika 10,6 p.p., p ≈ 0,03 |
| Remi beta, prvi dan (web) | 16 igrača, 10/27 završeno | — | — | od mejla 13 posjeta; čitati 3.12. |
| Troškovi novembra (Sheet) | 101,13 €, prihod 0 | — | — | Raub web i app oglas nisu dopunjeni, pa nema cijene po igraču |

**Web bez oglasa:** oglas `…743438329` je stao 29.11. oko 16 h, a web aktivnost pada u istom satu, oko 8 h prije objave `5717c25`; objava zato nije uzrok. Vraćeni web igrači koji su tog dana ušli kroz link oglasa (`utm_content` ili `fbclid` u URL-u): 128 (29.11.) → 27 → 23; bez linka oglasa: 27 → 31 → 37. Link može ostati i u sačuvanom tabu, pa udio oglasa nije tačan, ali pad odgovara njegovom kraju. Web D1 ~30 % je dakle najvećim dijelom oglas koji igrača ponovo dovodi, a ne sam povratak. Web kohorte prije i poslije 29.11. se ne porede. Android to ne pokazuje (vraćeni rastu), ali app oglas još radi, pa nije isključeno.

Zaključak: Android drži D7 iznad praga na n ≥ 100; Raub presuda (H1) ide 3.12. Web bez oglasa ima stalnu bazu od ~60 igrača dnevno. Prihod od web reklama računati sa ~70 DAU, ne 240.

### 6.12.2026. u 15:15 — pregled (30.11.–6.12. naspram 23.–29.11.)

Baza kao 1.12. (prvi `match_started` od 1.11., tačan N-ti dan, `Europe/Sarajevo`, S10e izdvojen). Dan 6.12. traje (nedjelja do 15:15), pa su DAU 6.12., D1 kohorte 5.12. i D7 kohorte 29.11. donja granica. WAU poređen na istom prozoru (6 dana i 15 h).

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **H1: D7 Raub Android, kohorte 22.–25.11.** | **41 %** | 47/116 | 15 % | **D7 prošao**; 26.–29.11. 42 % (60/142); D30 26.12. |
| **H2: D1 hladni app oglas, kohorte 26.11.–5.12.** | **49 %** | 106/215 | 45 % | **D1 prošao**; D7 26.–29.11. 20 % (18/89; Raub 10/35, Bela 8/44) naspram 37 % (88/239) ostalih Android igrača istih dana |
| D7 Android, sve igre, kohorte 24.–28.11. | 36 % | 124/347 | 15 % | iznad; Bela 21–26 %, Poker 26–30 %, Raub 41–42 % |
| D7 web, kohorte 24.–28.11. | 2,9 % | 22/753 | 15 % | ispod; D7 pada u dane bez web oglasa (1.–5.12.) |
| D1 Android, kohorte 30.11.–5.12. | 51 % | 106/208 | 35 % | iznad; 24.–29.11. 58 % (268/466) |
| Aktivacija Android / web, kohorte 30.11.–4.12. | 68 % / 27 % | 134/198, 32/120 | osnova 71 / 29 | bez promjene |
| DAU 5.12. | 319 (Android 257, web 62) | — | — | vrh 555 (29.11.) |
| Vraćeni Android igrači po danu | 229 → 257 → 279 → **281** → 265 → 244 | — | — | 30.11.–5.12.: vrh 3.12., pa pad; novih Android igrača 76 → 13 dnevno jer je app oglas stao (~4.12.) |
| WAU / Android WAU / mečevi | 1.467 → 829 / 502 → 576 / 9.395 → 10.734 | — | — | ukupno pada (web bez oglasa), Android i mečevi rastu |
| Završeni Raub / Bela / Poker Android, 4.–6.12. | 67 / 83 / 84 % | 1.095/1.640, 777/938, 304/363 | 70 % | Raub ispod |
| **Završeni Remi web, 5.–6.12.** | **27 %** | 22/81 | 70 % | napušteni: medijan 0,7 min (34 sa `left`, 24 bez); Android 72 % (26/36) |
| H12: Remi igrači od izlaska 1.6.0 (5.12. 20 h) | web 32, Android 21 | novi ili neaktivni 7+ dana: 27/32, 10/21 | ≥ 50 % | rano; D1 Android Remi tek 7.12. |
| Nove web kampanje od 5.12. | `52537646124329` (DE, 69/73) i `52537709113729` (RS/BA/HR) | 73 / 49 otvorilo | — | zaigralo 32 / 21, dvije+ partije 22 / 15 (isti dan) |
| Izdanje 1.6.0 (`38fb367`) | 92 Android igrača za ~18 h | — | — | `ad_*` događaja nema: oglasi još ugašeni, prihod 0 |

Zaključak: H1 i H2 su prošli prvi prag, pa Android publika drži i kad je hladna, samo slabije (D7 ~20 % naspram ~37 %). Najveći rizik sedmice je dotok: bez app oglasa Android dobija ~15 novih dnevno, a vraćeni padaju od 3.12. Web bez oglasa ne zadržava (D7 2,9 %). Remi na webu gubi skoro sve igrače u prvoj minuti, a na Androidu ne, pa je to vjerovatno problem web ekrana ili prvog susreta, ne igre (provjeriti snimke sesija).

### 8.12.2026. ujutro — sedmični pregled (1.–7.12. naspram 24.–30.11.)

Baza kao 6.12. (prvi `match_started` od 1.11., tačan N-ti dan, `Europe/Sarajevo`, S10e izdvojen). Dan 8.12. nije računat: D1 kohorte 7.12. i D7 kohorte 1.12. još nisu mjerljivi.

| Metrika | Vrijednost | n | Prag | Status |
|---|---|---|---|---|
| **D7 Android, sve igre, kohorte 24.–30.11.** | **36 %** | 183/511 | 15 % | iznad, druga uzastopna sedmica na n ≥ 100 (16.–23.11.: 34 %); kohorta 29.11. 33 % (39/119), 30.11. 44 % (20/45) |
| D1 Android, kohorte 1.–6.12. | 51 % | 105/205 | 35 % | iznad; 24.–29.11. 58 % (268/466), pad u granicama šuma i sastava (manje novih iz app oglasa) |
| D7 web, kohorte 24.–30.11. | 3,5 % | 30/861 | 15 % | ispod |
| D1 web, kohorta 6.12. (nove kampanje) | 28 % | 36/127 | 35 % | ispod; 1.–5.12. 28 % (19/68) |
| Aktivacija Android / web, kohorte 1.–6.12. | 68 % / 32 % | 150/219, 112/350 | osnova 71 / 29 | Android bez promjene; web kohorta 6.12. 36 % (76/209), najviša do sada |
| Prosječan DAU Android / web | **302** / 106 | — | — | 24.–30.11.: 210 / 229 |
| Mečevi Android / web | 9.699 / 3.173 | — | — | 24.–30.11.: 6.247 / 5.251 |
| Vraćeni Android igrači po danu | 257 → 279 → 281 → 265 → 244 → 262 → 278 | — | — | 1.–7.12.: pad 4.–5.12. se vratio; novi Android 76 → 13 → 40 dnevno |
| Nove web kampanje (1.–7.12.) | DE `…646124329`: 163 otvorilo, 51 % zaigralo, 14 % igralo 2+ dana; RS/BA/HR `…709113729`: 210, 34 %, 4 % | — | — | DE publika (dijaspora) kvalitetnija |
| Završeni Bela / Poker Android | 85 % / 81 % | 2.579/3.038, 936/1.158 | 70 % | iznad |
| Završeni Raub Android / web | 68 % / 64 % | 3.447/5.057, 649/1.018 | 70 % | ispod, bez promjene |
| **Završeni Remi web / Android** | **30 %** / 68 % | 91/300, 150/222 | 70 % | web i dalje gubi skoro sve (6.12.: 27 %) |
| Završeni Žandar Android / web | 65 % / 71 % | 311/479, 154/218 | 70 % | — |
| **H4 `ads-v1` (od 6.12. ~20:55)** | dodijeljeno 237 (b 111, kontrola 126); IN-01 18 prikaza / 17 igrača, 7 `not_loaded` (28 %), 1 klik | — | greške < 20 % | **greške iznad praga; kontrola ima `ad_banner_summary` sa 8 prikaza (1 igrač); `ad_revenue` ne stiže, `value_micros` = 0** — prihod se iz PostHoga ne može čitati |
| Saglasnost za oglase (EU dijalog) | 30 prihvatilo / 19 odbilo; 175 bez dijaloga | — | — | — |

Zaključak: Android drži i raste (DAU +44 %, mečevi +55 %) uz skoro nikakav plaćeni dotok, a D7 je drugu sedmicu zaredom iznad praga na n ≥ 100. Web bez oglasa pada na ~50 DAU, a sa novim kampanjama aktivacija raste, ali D7 ostaje ispod 5 %. Prije nego što se `ads-v1` čita: provjeriti zašto kontrola ima baner, zašto `ad_revenue` ne stiže i zašto 28 % IN-01 pokušaja nema učitan oglas. Remi web je i dalje najveći popravljiv gubitak.

## 7. Ritam čitanja

| Kad | Šta |
|---|---|
| Dnevno (dok kampanja radi) | Otvaranja, aktivacija i izbor igre po kampanji; DAU |
| Sedmično | Scorecard: aktivacija, D1, D7 po igri, platformi i izvoru, uz n; napušteni mečevi |
| Poslije svake kampanje | Pun pregled kohorte; presuda samo uz n ≥ 100 |
| Mjesečno | D30, oblik krive, DAU/MAU van kampanje, faza u kojoj smo i da li se prelazi u sljedeću |

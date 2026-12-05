# Android oglasi — plan Ads modula i serverske kontrole

> Verzija 1.0, 4.12.2026. Ciljni plan. Staging implementacija i preostale provjere: [ANDROID_ADS_STAGING.md](ANDROID_ADS_STAGING.md) (5.12.2026).
> Obuhvat: Android aplikacija (Capacitor), Google AdMob, prvo staging s testnim oglasima.
> Produkcijsko puštanje i aktiviranje oglasa su odvojeni koraci; ovaj dokument ih ne pokreće.

## 1. Cilj i granice

Jednom ugraditi podržane pozicije, formate i tokove u Android aplikaciju, a kasnije bez novog APK-a mijenjati uključivanje, publiku, učestalost, nagrade iz podržanog kataloga i A/B eksperimente.

Pravimo **Kartaonica Ads modul iznad službenog Google Mobile Ads SDK-a**, ne vlastitu mrežu za serviranje oglasa. Web oglasi nisu dio ovog plana.

Zahtjevi vlasnika:

- Prvo implementirati i provjeriti na stagingu.
- Sa servera uključivati/isključivati sve oglase ili pojedine pozicije.
- Određivati kojim korisnicima se prikazuju.
- Pokretati A/B testove kada sistem bude na produkciji.
- Izbjeći novi APK i Play review za svaku promjenu monetizacije.

Brojčani limiti u nastavku su početni prijedlozi za test, ne Googleovi propisani pragovi. Priprema infrastrukture ne znači istovremeno uključivanje svih pozicija. Produkcijsku monetizaciju uskladiti s [PMF planom](../PMF_PLAN.md).

## 2. Postojeća osnova

Pregledani kod ima Capacitor 8, Next.js klijent, Fastify + Socket.IO server i vlastite native plugine. Android učitava zapakovani web sadržaj s uređaja; običan web deploy ne mijenja automatski njegov UI.

Relevantne tačke:

- `apps/web/capacitor.config.ts`: pakovanje i fullscreen ponašanje.
- `apps/web/android/app/src/main/java/com/kartaonica/zandar/MainActivity.java`: registracija vlastitih plugina i immersive režim.
- `apps/web/android/app/build.gradle`: odvojeni staging paket i produkcijski build.
- `apps/server/src/routes/appConfig.ts`: postojeći `/api/app-config`, trenutno minimum verzije.
- `apps/web/lib/appUpdate.ts`: dohvat postojeće konfiguracije.
- `apps/web/lib/track.ts` i `apps/server/src/lib/posthog.ts`: produkcijska analitika, staging je isključen.

Prije implementacije potvrditi aktuelno stanje grane, jer pregledani checkout ne mora biti identičan produkciji. Poštovati postojeće pravilo za Capacitor proxy: ne vraćati plugin objekat kroz `async return`/`await`; pozivati metode na sigurnom adapteru.

## 3. Arhitektura

```text
Administracija oglasa
  └─ nacrt → validacija → objava verzije → rollback
                 │
Kartaonica server
  ├─ trajna konfiguracija i feature flagovi
  ├─ ciljanje i stabilna dodjela eksperimenta
  ├─ prava bez reklama, limiti i nagrade
  └─ personalizovani /api/ads/config
                 │
Kartaonica Ads modul u aplikaciji
  ├─ registar pozicija i podržanih mogućnosti
  ├─ provjera sigurnog trenutka, limiti i navigacija
  ├─ UMP / saglasnost
  └─ native AdMob adapter → Google Mobile Ads SDK
```

**Server je jedini izvor produktne odluke za oglase.** Klijent dodatno nameće nepromjenjive sigurnosne uslove. Ne uvoditi nezavisne, suprotstavljene odluke na serveru, klijentu i u analitičkom alatu. Vanjski provajder flagova može kasnije biti iza serverskog sloja; izbor još nije donesen.

Predložena podjela budućih modula, ne postojeći API:

- shared-types: šema konfiguracije, placement ID-jevi, capabilities i događaji;
- server: konfiguracija, evaluator publike, eksperimenti, ledger nagrada i administracija;
- klijent: AdsController, eligibility provjere, konfiguracijski cache i integracija ekrana;
- Android: tanak vlastiti Capacitor plugin oko službenog AdMob SDK-a i UMP-a.

## 4. Registar placementa

Produktni ID je stabilan i odvojen od AdMob ad-unit ID-ja, koji zavisi od formata i okruženja.

| ID | Lokacija | Format | Preduslov |
|---|---|---|---|
| IN-01 | Konačni rezultat brze partije → nastavak | Interstitial | Prije kreiranja/traženja sljedećeg stola |
| BN-01B | Home, između druge i treće igre | Inline adaptivni banner | Preporučena banner varijanta; siguran slot |
| BN-01A | Home, nakon liste igara | Inline adaptivni banner | Alternativa B, nikad zajedno |
| RW-01 | Profil → Moje igre → igra → Podloga | Rewarded | Novi izgled i vremensko pravo |
| RW-02 | Profil → identitet → Avatar | Rewarded | Ukrasni okvir i UI za korištenje |
| RW-03 | Konačni rezultat brze partije | Rewarded | Kozmetički novčići, saldo i katalog |
| RW-04 | Profil → Bez reklama | Rewarded | Pravo na vrijeme bez automatskih oglasa |

**BN-01C, fiksni banner uz navigaciju, nije dio implementacije.** Nema oglasa na aktivnom stolu, između ruku, pri prihvatanju pozivnice, registraciji, oporavku veze ili povratku u aktivnu partiju.

Tačke u postojećem UI-ju:

- Home: `apps/web/components/funnel/HomeScreen.tsx` i pripadajući GameList.
- RW-01: `apps/web/components/profile/GameSettingsSheet.tsx`.
- RW-02: `apps/web/components/profile/ProfileSheets.tsx`, `AvatarSheet`.
- RW-04: `apps/web/components/profile/ProfileScreen.tsx`.
- IN-01/RW-03: `RaubMatchEnd`, `BelaMatchEnd`, poker `MatchEndCard` i Žandar `RoundEndOverlay`, isključivo `match_finished`.
- Nastavak/kreiranje stola provjeriti u `apps/web/components/RoomScreen.tsx`.

Samo registar ID-jeva nije dovoljna implementacija nagrada. Ako kasnije želimo uključiti RW-03 bez APK-a, prije produkcijskog pakovanja moraju postojati saldo, katalog, dodjela i korištenje novčića. Server uključuje samo pozicije za koje klijent prijavi cijeli podržani capability skup.

## 5. Početna pravila prikazivanja

### IN-01

Tok: kraj cijele partije → rezultat → igrač bira nastavak → provjera uslova → spreman oglas → zatvaranje/greška → tačno jedan nastavak na odabrano odredište.

- Prvih 24 sata i prve dvije završene partije bez automatskih oglasa; oba zaštitna uslova moraju proći.
- Nakon zaštitnog perioda, najranije nakon druge prihvatljive završene partije tog dana, zatim nakon svake naredne dvije.
- Najmanje 20 minuta između automatskih full-screen oglasa; najviše dva dnevno ukupno kroz igre.
- Bez oglasa na privatnom revanšu, nastavku istog stola, prekidu/napuštanju, AFK završetku, sistemskom Nazad i izlasku iz aplikacije.
- Rezultat je prvo vidljiv. Oglas se ne pokreće sam dok korisnik čita tabelu.
- Novi sto se kreira tek nakon zatvaranja oglasa; drugi igrači ne čekaju gledanje reklame.
- Ako oglas nije spreman ili prikaz ne uspije, nastavak odmah, bez naknadnog iskakanja.
- IN-01 i RW-03 ne koriste isti završetak. Uskladiti prioritet sa PushPrompt, ocjenom aplikacije i drugim ponudama.
- Poslije rewarded oglasa predložena je pauza 20 minuta od automatskih full-screen oglasa.

### Banneri

BN-01A/B su međusobno isključivi. Rezervisati prostor bez pomjeranja dugmadi, odvojiti oglas od sadržaja i navigacije i ukloniti ga pri napuštanju Homea ili otvaranju preklapajućeg UI-ja. Ne simulirati inline banner fiksnim oglasom koji pluta preko sadržaja.

### Nagrade

| ID | Početni prijedlog | Napomena |
|---|---|---|
| RW-01 | Izabrana nova podloga na 24 sata | Postojeće besplatne podloge ostaju besplatne |
| RW-02 | Novi ukrasni okvir na 7 dana | Ne izgleda kao stvarni rang ili verifikacija |
| RW-03 | Osnovnih 10 novčića + dodatnih 10 za oglas | Primjer ekonomije za test; osnovno se dobija bez oglasa |
| RW-04 | 60 minuta bez bannera i automatskih interstitiala | Tek kada takvi oglasi postoje; dobrovoljne nagrade mogu ostati |

Nagrade su neprenosive, bez unovčavanja, uloga i takmičarske prednosti. Ne uvoditi novčiće za ulazak u partiju. Istek podloge ne mijenja sto usred partije. Konačne količine, cijene, dnevni limiti i katalog su otvorene produktne odluke.

## 6. Serverska konfiguracija i ciljanje

Administracija kontroliše:

- globalno gašenje i uključivanje svake pozicije;
- igre, režime, kompatibilne verzije i capability zahtjeve;
- rollout procenat i eksperimentalne varijante;
- zaštitu novih igrača, broj prihvatljivih partija, cooldown i globalne dnevne limite;
- A/B izbor banner lokacije;
- podržanu nagradu, količinu, trajanje i tekst ponude iz validiranog ugovora;
- prava „bez reklama” i mapiranje oglasnih jedinica po okruženju.

Podržati publike: testni korisnici/instalacije, gosti/registrovani, novi/postojeći, broj završenih partija, aktivni dani, igra, režim, verzija i pravo bez reklama. Koristiti samo podatke koji stvarno postoje ili čije prikupljanje tek implementiramo; ne tretirati klijentske tvrdnje kao autoritet za nagrade i plaćena prava.

Identitet: serverski potvrđen nalog; za gosta stabilan identitet instalacije. Reklamni ID nije osnova eksperimenata. Pri spajanju gosta s nalogom sačuvati dodjelu kada je moguće; ako nalog već ima grupu, unaprijed definisati prednost i zabilježiti prijelaz. Reinstalacija gosta ne garantuje očuvanje identiteta ili limita.

Za naloge planirati serversku koordinaciju globalnih limita kroz uređaje, uz lokalnu zaštitu od ponovljenog prikaza. Odrediti rezervaciju pokušaja, obradu neuspjelog prikaza i potvrdu impressiona; sam preload ne troši limit. Dnevni reset i vremensku zonu definisati jednom, uz serversko vrijeme kao autoritet.

## 7. A/B eksperimenti

Primjer prvog testa među prihvatljivim korisnicima:

| Grupa | Ponašanje |
|---|---|
| Kontrola | Bez automatskih oglasa |
| A | IN-01, najviše jedan dnevno |
| B | IN-01, najviše dva dnevno, uz minimalni razmak |

Globalni rollout i raspodjela varijanti su odvojeni: npr. test na 10% prihvatljive publike, pa raspodjela te publike između grupa. Dodjela je stabilna, zapisana ili deterministička s verzionisanim saltom, ne nova pri svakom pokretanju.

- Razlikovati assignment, opportunity, ponudu i stvarni prikaz.
- Čuvati kontrolnu grupu i analizirati dodijeljene grupe, ne samo gledaoce oglasa.
- Spriječiti preklapanje eksperimenata koji mijenjaju istu odluku.
- Ključna promjena pravila dobija novu verziju; ne miješati različite tretmane pod istom oznakom.
- Ne nuditi garantovan statistički zaključak bez dovoljnog uzorka.

## 8. Administracija

Zaštićeni Ads panel je dio obuhvata, ne ručno uređivanje Railway env varijabli.

- **Pozicije:** uključivanje, publika, limiti, kompatibilne verzije.
- **Eksperimenti:** kontrola, varijante, procenti, status i verzija.
- **Korisnik:** dodijeljena grupa i objašnjenje eligibility odluke.
- **Konfiguracija:** nacrt → validacija → objava → rollback.
- **Hitno gašenje:** jasno odvojeno za staging i produkciju.

Trajna baza, autorizacija administratorskih operacija i audit: ko, kada i šta je promijenio. Tajne za administraciju ne smiju biti ugrađene u APK. Promjena konfiguracije ne restartuje game server. Reset/redeploy ne smije izgubiti konfiguraciju, grupe ili ledger nagrada.

Dijagnostički razlozi: `new_user_grace`, `daily_cap_reached`, `placement_disabled`, `private_table`, `consent_unavailable`, `unsupported_capability`, `ad_not_ready`, `config_expired`.

## 9. Dohvat konfiguracije i kill switch

Predlog: zaseban personalizovani `/api/ads/config`; postojeći `/api/app-config` ostaje za opšte postavke. Odgovor uključuje verziju šeme, konfiguracije, rok važenja, dozvoljene pozicije, parametre, grupe eksperimenata i prava.

- Dohvat pri otvaranju i povratku aplikacije.
- Predloženo osvježavanje svakih 60 sekundi dok je aplikacija u prvom planu, bez paralelnih duplih zahtjeva.
- Socket signal obavještava o novoj verziji; HTTP dohvat ostaje fallback.
- Kratak rok važenja, početni prijedlog najviše pet minuta; konačan SLA potvrditi prije implementacije.
- Nevažeća, istekla ili nedostupna konfiguracija: nema novih oglasa, igra normalno radi.
- Personalizovani odgovor ne ide u zajednički cache drugih korisnika.

Hitno gašenje nije trenutno na offline uređaju. Po isteku konfiguracije nema novih prikaza. Već otvoren oglas se ne zatvara nasilno; zarađena nagrada se dovršava. Promjena konfiguracije ne mijenja ponudu pod prstom i ne pomjera otvoreni ekran.

Efektivno pravo na prikaz je presjek serverske dozvole, lokalnih pravila, saglasnosti, prava korisnika i dostupnosti oglasa. Nepoznat placement, nepoznat reward handler ili nepodržana šema znače preskakanje.

Radna polja, ne konačan API ugovor: `ads.enabled`, `schema_version`, `config_version`, `expires_at`, `placements`, `enabled`, `rollout_percent`, `allowed_games`, `min_app_version`, `required_capabilities`, `cooldown_seconds`, `daily_cap`, `grace_hours`, `min_completed_matches`, `reward_id`, `reward_amount`, `reward_duration_seconds`.

## 10. Native integracija i lifecycle

Prvi tehnički spike mora dokazati interstitial, rewarded, UMP i siguran **inline native banner u Capacitor WebView rasporedu**. Native banner nije obični React element. Potrebno je riješiti geometriju, skrolovanje, clipping, safe-area, tastaturu, modalne prozore i uklanjanje pri navigaciji. Ako to ne radi pouzdano, banner pozicija ostaje ugašena; ne zamijeniti je BN-01C varijantom.

AdsController treba upravljati stanjima učitavanja, spremnosti, prikazivanja, zatvaranja i greške:

- Jedan full-screen oglas u datom trenutku i zaštita od duplog dodira.
- Provjera uslova ponovo neposredno prije prikaza, čak i ako je oglas unaprijed učitan.
- Jednokratni nastavak originalne navigacije nakon zatvaranja ili greške.
- Nema oglasa iz pozadine, preko aktivnog poteza ili drugog sistemskog/modularnog dijaloga.
- Obnova zvuka, fokusa i immersive režima.
- Ne koristiti istekli, potrošeni ili konfiguracijom opozvani pripremljeni oglas.
- Retry s ograničenjem i backoffom; bez beskonačnog čekanja i blokiranja igre.

UMP consent provjera prethodi zahtjevima za oglase; `canRequestAds()` i privatnost nisu proizvoljni produktni flagovi. Predvidjeti dostupnu promjenu privacy izbora u Postavkama. Odabrati kompatibilne, pinovane verzije Google SDK-a/UMP-a prilikom implementacije, nakon provjere dokumentacije.

## 11. Rewarded ledger i dodjela

Tok: ponuda → serverski zapis prihvaćene nagrade → oglas → potvrda → jednokratna dodjela → korištenje.

- Prihvatanje veže korisnika, placement, verziju ponude, nagradu i serverski nonce.
- Za saldo i trajna/vremenska prava planirati AdMob SSV, provjeru potpisa i deduplikaciju `transaction_id`.
- Provjeriti vezu s korisnikom, pokušajem, okruženjem i očekivanom oglasnom jedinicom; ne vjerovati proizvoljnoj količini koju pošalje klijent.
- Dodjela i evidencija transakcije moraju biti atomske i idempotentne.
- Klijentski reward callback nije isto što i obični dismiss; različit redoslijed callbackova mora biti podržan.
- Kašnjenje potvrde, restart aplikacije i duplikati ne gube nagradu niti stvaraju duplu nagradu. Predvidjeti pending stanje i oporavak.
- Gašenje placementa nakon gledanja ne poništava zarađeno pravo.

Staging ledger i nagrade su izolovani od produkcijskih. SSV je planirana zaštita pouzdanosti, ne tvrdnja da ga Google zahtijeva za svaku nagradu.

## 12. Analitika

Planirati događaje za assignment, eligibility/opportunity, ponudu, prihvatanje, load/fail, impression, dismiss, reward earned/granted, reward used i prihod. Nazive uskladiti s postojećom tipiziranom analitikom prije implementacije.

Zajednička polja: `placement_id`, `game`, `platform`, `app_version`, `config_version`, `experiment_id`, `variant`, razlog preskakanja i `reward_id` gdje je primjenjivo. Prihod bilježiti s valutom i dostupnom preciznošću, vezan za SDK događaj prihoda, bez dupliranja. Ne brojati samo prikaz kontejnera kao ad impression.

Pratiti:

- prihod po aktivnom korisniku, broj prikaza i dostupnost oglasa;
- prelazak rezultat → nova partija, vrijeme nastavka i završavanje partija;
- aktivaciju i povratak 48–96 sati/D7 prema postojećim definicijama;
- greške, rušenja, blokiranu navigaciju i neisporučene nagrade;
- stvarno korištenje nagrade, ne samo gledanje oglasa.

Staging ne šalje testove u postojeći produkcijski PostHog projekat. Koristiti staging dijagnostiku/logove ili zaseban testni analitički projekat. Ovaj plan ne mijenja postojeći production-only gate.

## 13. Faze i kriteriji prihvatanja

Sve stavke su planirane, ne izvršene.

- [ ] **F1 — Native spike:** testni interstitial/rewarded/UMP i dokaz ispravnog inline bannera na fizičkom Androidu.
- [ ] **F2 — Konfiguracija:** trajna baza, personalizovani endpoint, validacija šeme, audience evaluator, cache i kill switch.
- [ ] **F3 — Ads modul:** registar i capabilities, pravila, globalni limiti, integracija svih podržanih ekrana.
- [ ] **F4 — Administracija i A/B:** panel, autorizacija, stabilne grupe, audit, rollback i dijagnostika odluka.
- [ ] **F5 — Nagrade:** kompletni odabrani UI tokovi, katalog/prava/saldo, SSV i oporavak dodjele.
- [ ] **F6 — Staging QA:** testna matrica i potvrda da konfiguracija upravlja istim APK-om.
- [ ] **F7 — Produkcijska priprema:** stvarni production identifikatori, Play deklaracije/privatnost prema integrisanim SDK-ovima; sve pozicije početno ugašene.
- [ ] **F8 — Zasebno produkcijsko uključivanje:** mali rollout i kontrola tek nakon odluke, ne automatski nakon deploya.

Staging paket ostaje `com.kartaonica.zandar.staging`. Testne oglasne jedinice zaključati u buildu tako da ih remote konfiguracija ne može prebaciti na prave. Produkcijski paket, konfiguracija, ledger i administratorske komande ostaju odvojeni. Ne mijenjati Play produkcijsko izdanje u okviru staging faze.

Obavezne provjere:

- [ ] Na istom staging APK-u uključivanje/gašenje IN-01 i prelazak BN-01A ↔ BN-01B bez reinstalacije.
- [ ] Dva testna korisnika dobijaju različite predviđene tretmane; restart i login ne izazivaju nasumičnu preraspodjelu.
- [ ] Kontrola ne prima oglase; nepodržana stara verzija ne vidi nove ponude.
- [ ] Cooldown i dnevni limit zajednički kroz igre; definisano ponašanje kroz uređaje i reset dana.
- [ ] Bez mreže, no-fill, greška SDK-a, dvostruki klik i odlazak u pozadinu ne blokiraju igru.
- [ ] Kill switch i istek konfiguracije blokiraju nove prikaze; rollback vraća prethodnu validnu konfiguraciju.
- [ ] Privatni revanš, međuruka, reconnect i aktivni potez nikad ne otvaraju oglas.
- [ ] Banner ne prekriva dodirne mete tokom skrola, rotacije, tastature ili modala.
- [ ] Consent tok i promjena izbora rade; nema duplih inicijalizacija/zahtjeva.
- [ ] Zatvaranje oglasa i povratak u app pravilno vraćaju zvuk, fokus i fullscreen.
- [ ] Dupli/odgođeni SSV, restart i promjena flagova ne gube niti dupliraju zarađenu nagradu.
- [ ] Testni događaji, krediti i nagrade ne stižu u produkciju.

Uz ciljane unit/integracijske testove evaluatora, limiter-a, ledger-a i state machine-a pokrenuti relevantne postojeće provjere repoa. Native lifecycle i geometriju potvrditi na uređajima, ne samo unit testovima.

## 14. Promjene bez APK-a i stvarne granice

| Može bez novog APK-a | Traži novi APK/AAB |
|---|---|
| Uključivanje ugrađenih pozicija | Nova pozicija koju klijent ne poznaje |
| Publika, rollout i podržani A/B parametri | Novi native format/plugin ili mediation adapter |
| Učestalost unutar lokalnih sigurnih granica | Nadogradnja native Google SDK-a/UMP-a |
| Nagrade iz podržanog kataloga i handlera | Nova vrsta nagrade bez UI/handler podrške |
| Pauziranje, gašenje i rollback konfiguracije | Promjena zapakovanog UI toka ili ispravka klijentske greške |

Remote konfiguracija upravlja već ugrađenim ponašanjem. Ne služi za preuzimanje novih native izvršnih modula niti za zaobilaženje Google Play pravila. Početno produkcijsko izdanje sa SDK-om zahtijeva normalan distribucijski proces; kasniji flagovi ga ne zamjenjuju za promjene koje zahtijevaju novi build.

## 15. Otvorene odluke prije implementacije

- Konačna SDK/UMP verzija i rezultat native banner spike-a.
- Spremnost kataloga i kompletnog toka svake rewarded nagrade; želimo li sve u prvom produkcijskom paketu?
- Trajna pohrana konfiguracije, eksperimenta i ledger-a, backup i administrativna autorizacija.
- Pravila spajanja gosta s nalogom, više uređaja i dnevnog reseta.
- SLA hitnog gašenja i konačan TTL konfiguracije.
- Lokalni tvrdi sigurnosni limiti iznad kojih server ne može povećati učestalost.
- Pravila buduće kupovine „Bez reklama” i interakcija s RW-04.
- Kriterij veličine uzorka i prihvatljivog UX uticaja prije uključivanja produkcijskog testa.

## 16. Reference

Javna dokumentacija provjerena 4.12.2026; ponovo provjeriti pri izboru verzija i prije objave.

- [Google: testni oglasi](https://developers.google.com/admob/android/test-ads)
- [Google: UMP i consent](https://developers.google.com/admob/android/privacy)
- [Google: banneri i inline adaptive format](https://developers.google.com/admob/android/banner)
- [Google: rewarded callbackovi](https://developers.google.com/admob/android/rewarded)
- [Google: server-side verification](https://developers.google.com/admob/android/ssv)
- [Google: pravila nagradnih oglasa](https://support.google.com/admob/answer/7313578)
- [Google: zabranjene interstitial implementacije](https://support.google.com/admob/answer/6201362)
- [Google Play: Device and Network Abuse](https://support.google.com/googleplay/android-developer/answer/16559646)
- [Produktni plan Android oglasa u Google Docs](https://docs.google.com/document/d/1DPBGOXRkzHAlccQLpfQiFTh99hWFSDYIMrr4q-GszLA)
- [Analitika projekta](../analytics.md)
- [PMF plan](../PMF_PLAN.md)

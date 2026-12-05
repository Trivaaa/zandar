# Android Ads v1 — staging uputstvo

Datum: 5.12.2026. Osnova: [plan](PLAN_ANDROID_ADS_SDK.md).

Integracija je usklađena s novijim stagingom: uključuje i Remi završni rezultat, zadržava tutorijale i native orijentaciju, a Play pitanje za ocjenu potiskuje automatski fullscreen 20 minuta.

## Obuhvat ovog izdanja

Implementirani su native AdMob/UMP adapter, sedam placementa, Firestore konfiguracija i prava, ciljanje, stabilne eksperimentalne grupe i web administracija. Web ne prikazuje oglase. Produkcijsko serviranje je zaključano i na serveru i u native adapteru; ovo izdanje služi za staging provjeru.

- AdMob App ID za staging: `ca-app-pub-4590647849226540~3991020665`, dostavio vlasnik.
- Banner, interstitial i rewarded ID-jevi su Googleovi demo ID-jevi, zaključani u native kodu.
- SDK: Google Mobile Ads 25.5.0, UMP 4.0.0; Android API 24+.
- Server: `APP_ENV=staging` i postojeći `FCM_SERVICE_ACCOUNT_JSON` za Firestore/Firebase autentikaciju. Bez trajne baze API za oglase vraća 503; igra ostaje dostupna.
- Firestore kolekcija `ads_staging`: verzionisana konfiguracija i dokument po Firebase UID-u. Promjene koriste CAS/optimističko zaključavanje; limiti i nagrade preživljavaju restart i dijele se između uređaja. Brisanje naloga briše i njegove Ads podatke.
- Konfiguracija kreće sa **svim oglasima isključenim**. Objavljivanje koda nije aktiviranje reklama.

## Produkcija (od `feat/ads-production`, 5.12.2026)

Isti kod radi i na produkciji. Razlike su zaključane u kodu, ne u konfiguraciji:

- **Jedinice po tipu builda** (`app/build.gradle`, `resValue`): `release` nosi prave ID-jeve (App ID `…~3991020665`, banner `…/5970722293`, interstitial `…/3344558956`, rewarded `…/8558578376`), `staging` Googleove demo jedinice, `debug` ima modul **ugašen** (`ads_enabled=false`), pa dev petlja na telefonu nikad ne vrti prave oglase.
- **Server:** `available()` = staging ili produkcija sa trajnom bazom; zasebne kolekcije `ads_staging` / `ads_production` (i zasebni Firebase projekti). **Nagrade (RW-01–04) su na produkciji uvijek ugašene** (`rewardsAllowed()`), čak i ako se uključe u `/admin/oglasi`; testni put `test_grant` postoji samo na stagingu. Uključenje nagrada na produkciji traži SSV na AdMob jedinici i `ADMOB_SSV_AD_UNIT`, pa izmjenu koda.
- **Podrazumijevana konfiguracija:** sve ugašeno, `minCompletedMatches: 2` (dijalog za saglasnost i oglasi tek poslije 2 završene partije), eksperiment `ads-v1` kontrola 50 % / B 50 % (`aPercent: 0`).
- **Profil:** na produkciji samo „Privatnost oglasa" (kad važi saglasnost) i „Podaci za podršku" sa ID-jem naloga (za `testers`); novčići i nagrade samo na stagingu.
- **Analitika:** događaji `ad_*` u PostHog (samo produkcija), plan i definicije: [PLAN_ANALITIKA_OGLASA.md](PLAN_ANALITIKA_OGLASA.md).
- **AdMob:** GDPR poruka objavljena (EEA + UK + CH), `app-ads.txt` živ na kartaonica.com.

Uključivanje: prvo vlasnik kao tester (`audience: "testers"`), provjera da svi `ad_*` događaji stižu, pa A/B (`audience: "all"`, `experiment.enabled: true`).

## Upravljanje bez novog APK-a

Otvori staging web `/admin/oglasi`, unesi postojeći `ADMIN_TOKEN`. Token ostaje samo u memoriji stranice. Panel je označen `ph-no-capture` i `noindex`.

1. Učitaj konfiguraciju.
2. U staging aplikaciji otvori Profil → Nagrade i oglasi → Staging dijagnostika i kopiraj testni UID u `testers`.
3. U nacrtu postavi `enabled: true`, `audience: "testers"` i uključi željene `placements`.
4. Provjeri nacrt → Sačuvaj nacrt → Objavi sačuvani nacrt. Samo sačuvan nacrt se objavljuje. Zastarjela izmjena odbija se umjesto prepisivanja tuđe izmjene.
5. „Odmah isključi sve oglase” objavljuje globalni prekidač. Historija čuva zadnjih 50 verzija za rollback.

Parametri:

| Polje | Značenje |
|---|---|
| `enabled`, `placements` | Globalni i pojedinačni prekidači |
| `audience` | `testers`, `all`, `registered`, `guests` |
| `testers`, `excluded` | Firebase UID spiskovi; izuzeci uvijek imaju prednost |
| `rolloutPercent` | Stabilan postotak korisnika, odvojen od A/B dodjele |
| `minVersion`, capability `android-ads-v1` | Minimalni APK i podrška ugrađenog modula |
| `minCompletedMatches`, `maxCompletedMatches` | Ciljanje po stvarno završenim partijama; `null` = bez gornje granice |
| `games` | Dozvoljene igre za IN-01 i RW-03; samo stvarni serverom potvrđeni rezultati |
| `interstitial` | Dnevni cap, cooldown, svaka N-ta partija, zaštita novih korisnika |
| `rewards` | Trajanje postojećih izgleda/no-ads, broj bonus novčića i cijena zlatnog okvira |
| `experiment` | ID, uključenost, postotak control i A; ostatak B |

A/B: control nema automatske oglase, A najviše 1 interstitial dnevno, B najviše 2; zajednička pravila mogu biti stroža. Dodjela je trajna po UID-u. Za novi omjer aktivnog testa koristi novi ID. Pretvaranje anonimnog Firebase naloga u registrovani zadržava UID i grupu; prijava na drugi postojeći nalog koristi njegovu grupu.

Klijent osvježava konfiguraciju pri pokretanju, povratku u aplikaciju i svakih 60 s u foregroundu. Važenje je 5 min; greška ili istek gase nove prikaze. Interstitial rezervacija i ponuda nagrade ponovo provjeravaju aktuelnu serversku konfiguraciju. Kill switch nije obećanje trenutnog zatvaranja već otvorenog oglasa. Socket invalidacija nije dio v1; polling je mehanizam osvježavanja.

## Placementi i ponašanje

| ID | Lokacija i ponašanje |
|---|---|
| IN-01 | Konačni rezultat **brze** partije → traženje novog stola. Novi sto se traži tek poslije zatvaranja oglasa. Nema prikaza između ruku, na revanšu privatnog stola, izlasku, AFK/prekinutoj partiji ili kad oglas nije spreman. |
| BN-01B | Home, poslije druge igre, samo ako postoji treća. |
| BN-01A | Home, poslije liste. Alternativa B; validacija ne dozvoljava oba. |
| RW-01 | Profil → Moje igre → postavke igre: Aurora podloga, početno 24 h. |
| RW-02 | Profil → identitet → avatar: ukrasni okvir, početno 7 dana. |
| RW-03 | Konačni rezultat brze partije: 10 osnovnih kozmetičkih novčića + početno 10 dobrovoljnim oglasom. Zlatni okvir u Profilu početno košta 100 novčića. |
| RW-04 | Profil → Nagrade i oglasi: početno 60 min bez automatskih reklama. Dobrovoljne nagrade ostaju dostupne. |

Podloga i okvir su lični prikaz na uređaju/profilu, nisu prikazivanje plaćenog statusa drugim igračima. Postojeće besplatne podloge/avatari ostaju dostupni. Novčići se ne mogu unovčiti i ne utiču na igru. Nagrada i cijena vežu se za prikazanu ponudu: promijenjena konfiguracija traži osvježavanje, a već izdana nagrada zadržava iznos i poslije kill switcha.

Banner v1 je standardni native 320×50 u odvojenom inline slotu, **nije adaptivni banner** iz ciljnog plana. Prikazuje se samo kad cijeli slot stane, nije prekriven i skrol miruje. Native touch/scroll i kratka geometrijska dozvola skrivaju prikaz tokom kretanja ili zastarjelih koordinata. Nema fiksnog bannera uz navigaciju ni BN-01C. Obavezno provjeriti stvarni uređaj prije šireg uključivanja; adaptivni format ostaje naredna provjera.

Automatski oglasi poštuju minimum 24 h od prvog serverskog Ads zapisa i više od dvije završene partije. IN-01 najranije na drugom prihvatljivom završetku tog dana, zatim svaka druga; 20 min cooldown, najviše 2/dan, globalno po nalogu. Rezervacija se troši konzervativno i ako native show poslije zakaže. Push pitanje i dobrovoljni rewarded potiskuju automatski fullscreen. RW-03 troši priliku za IN-01 na istom rezultatu.

## Saglasnost i nagrade

UMP mora dozvoliti `canRequestAds()` prije inicijalizacije i zahtjeva. U AdMob Privacy & messaging za dostavljeni App ID treba podesiti/publikovati poruku gdje je potrebna. Ne zaobilazimo saglasnost radi testiranja. Profil sadrži ulaz u postavke privatnosti oglasa. Ako nema dozvole ili dostupnog oglasa, igra nastavlja normalno.

Google demo jedinice nisu povezane s našim SSV postavkama. Zato staging koristi jasno odvojen **testni receipt**: samo tester dobija serverski nonce, nakon native earned callbacka klijent traži idempotentnu dodjelu u staging ledgeru. Neuspješan mrežni pokušaj pamti se i ponavlja na povratku. Ovo nije produkcijska sigurnost nagrada; kompromitovani staging klijent može lažirati testni callback. U produkciji ovaj put ne postoji.

Pripremljen je `/api/ads/ssv`: provjera Google ECDSA potpisa nad izvornim query stringom, rotirajući ključevi, vezivanje nonce-a/korisnika, provjera `ADMOB_SSV_AD_UNIT`, idempotentna dodjela. Isključen je bez eksplicitne SSV jedinice. Pravi SSV end-to-end test zahtijeva vlastitu AdMob rewarded jedinicu i konfigurisan callback; nije zamijenjen testnim receiptom.

## Provjere i naredni korak

Automatski testovi pokrivaju granice konfiguracije, zaključanu produkciju, auth/no-store, ciljanje, stabilnu grupu, cooldown/cap, duple zahtjeve, CAS konflikte, restart, nagrade poslije gašenja, cijenu/iznos i kriptografsku provjeru SSV-a. Web ima testove zaključavanja fullscreena/nastavka. Native Java kompilacija je provjerena.

Nema priključenog Android uređaja u razvojnom okruženju. Prije šire aktivacije testirati stvarni UMP, sva tri formata, mali ekran i scroll/sheet prekrivanje bannera, back/background/reconnect, dvostruki dodir, prekid mreže tokom nagrade i dva uređaja istog naloga. Bez tih provjera ne tvrditi da je UX potvrđen na uređaju.

Staging ne šalje događaje u produkcijski PostHog. Trenutno postoje lokalni `[ads:staging]` dijagnostički događaji. Prije produkcije završiti prijenos u odvojenu/produkcijsku analitiku sa assignment/exposure/impression/revenue događajima, operativna upozorenja i analizu A/B guardraila; sama stabilna dodjela nije izvještaj o rezultatu eksperimenta.

Produkcijski korak je zasebno izdanje: ukloniti staging-only brave tek uz potvrđene realne ad-unit ID-jeve, pravi SSV, UMP i uređajni QA, te uskladiti Play deklaraciju oglasa/Data safety i AdMob review. Novi format, novi ekran ili novi tip nagrade i dalje zahtijeva novi APK. Server mijenja samo mogućnosti već ugrađene u klijent.

Izvori: [Google SDK setup](https://developers.google.com/admob/android/quick-start), [test ads](https://developers.google.com/admob/android/test-ads), [UMP](https://developers.google.com/admob/android/privacy), [SSV](https://developers.google.com/admob/android/ssv).

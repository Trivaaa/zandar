# Analitika oglasa (Android) — plan praćenja

Verzija 0.2, 5.12.2026. Odobreno (vlasnik), implementirano na `feat/ads-production` (changelog 263). Dopuna za [ANDROID_ADS_STAGING.md](ANDROID_ADS_STAGING.md) i [PLAN_ANDROID_ADS_SDK.md](PLAN_ANDROID_ADS_SDK.md).

Obim: prvo produkcijsko izdanje oglasa, samo u Android aplikaciji, sa bannerom na početnoj (BN-01) i oglasom preko cijelog ekrana poslije brze partije (IN-01). Nagrade (RW-01–04) nisu u prvom izdanju (odluka vlasnika 5.12.2026). Web nema oglase.

## 1. Pitanja na koja plan odgovara

| # | Pitanje | Glavna mjera | Izvor |
|---|---|---|---|
| 1 | Koliko ljudi je vidjelo oglas | broj igrača sa bar jednim prikazom, dnevno i sedmično | PostHog |
| 2 | Koliko ljudi je kliknulo | broj igrača sa bar jednim klikom | PostHog |
| 3 | CTR | klikovi / prikazi, po mjestu (BN-01, IN-01) | PostHog, provjera u AdMob-u |
| 4 | Koliko zarađujem | prihod ukupno, po danu, po aktivnom igraču (ARPDAU) | **AdMob je izvor istine**, PostHog za poređenje grupa |
| 5 | Utiču li oglasi na povratak igrača | D1 i D7 od ulaska u test, kontrola protiv grupe sa oglasima | PostHog, A/B |
| 6 | Utiču li na angažman | partije po igraču dnevno, nastavak poslije oglasa, aktivni dani u 7 | PostHog, A/B |

Dodatno praćeno (sekcija 6): saglasnost u EU, učestalost, tehničke greške, slučajni klikovi, deinstalacije i ocjene.

## 2. Događaji

Svi idu kroz postojeći `track()` (šalje SAMO produkcija, `docs/analytics.md`) i tipizirani su u `AnalyticsEvents` (`shared-types`). Imena i svojstva su na engleskom, kao ostali događaji.

| Događaj | Kada | Svojstva |
|---|---|---|
| `ad_assignment` | jednom po igraču i eksperimentu, kad server prvi put vrati grupu | `experiment_id`, `variant` (`control` / `b`; `a` samo ako se ikad uključi treća grupa); uz to `$set` osobine igrača `ads_variant`, `ads_experiment` |
| `ad_consent_result` | kad je dijalog upravo prikazan ili se ishod promijenio (i jednom van EU, kao `not_required`) | `can_request_ads`, `consent_required` (EU/UK/CH da/ne), `shown`, `consent`; `$set` `ads_consent` = `accepted` / `declined` / `not_required`. Pristanak/odbijanje se čita iz TCF svrhe 1 (`IABTCF_PurposeConsents`), jer UMP oba vodi kao „obtained" |
| `ad_impression` | Google javi prikaz oglasa preko cijelog ekrana | `placement: "IN-01"`, `variant` |
| `ad_click` | Google javi klik (oba formata) | `placement`, `variant`, `ms_since_impression` |
| `ad_closed` | oglas preko cijelog ekrana zatvoren | `placement`, `variant`, `duration_ms`, `impression` |
| `ad_show_failed` | oglas trebalo prikazati, a nije | `placement`, `reason` (`not_loaded` / `no_fill` / `show_error` / `no_consent`), `error_code` |
| `ad_revenue` | Googleov „paid event” za oglas preko cijelog ekrana | `placement`, `value_micros`, `currency`, `precision` (`estimated` / `publisher_provided` / `precise`), `variant` |
| `ad_banner_summary` | jednom po sesiji, kad aplikacija ode u pozadinu | `impressions`, `clicks`, `value_micros`, `currency`, `variant` |

Banner se osvježava otprilike svake minute, pa zasebni događaji za njega bili bi stotine po igraču i trošak u PostHogu bez koristi. Zato se zbraja po sesiji.

**Grupa (`variant`) se šalje i za kontrolu.** Kontrola nikad ne vidi oglas, pa bez `ad_assignment` ne bi postojala u podacima i A/B ne bi mogao da se čita.

Tehnički izvor (Android, `KartaonicaAdsPlugin.java`): `onAdImpression` i `onAdClicked` (FullScreenContentCallback i AdListener), `OnPaidEventListener` (`AdValue`). Plugin ih šalje web sloju kao događaj, a `lib/ads.ts` ih pretvara u `track()`.

## 3. Mjere i definicije

- **Vidjeli oglas (dnevno):** jedinstveni igrači sa `ad_impression` ili `ad_banner_summary.impressions > 0`.
- **Kliknuli:** jedinstveni igrači sa `ad_click`.
- **CTR po mjestu:** `ad_click` / prikazi. Za IN-01 prikazi su `ad_impression`; za BN-01 zbir `ad_banner_summary.impressions`.
- **Prihod:** zbir `value_micros` / 1.000.000 po valuti. Googleova vrijednost po prikazu je **procjena**; konačan iznos je u AdMob izvještaju (kasni ~1 dan, mijenja se do kraja mjeseca). Mjesečni iznos ide u Google Sheet „Kartaonica — troškovi i prihodi" (Prihodi), iz AdMob-a, ne iz PostHoga.
- **ARPDAU:** prihod dana / igrači aktivni u aplikaciji tog dana (`match_started`, `platform = android`).
- **eCPM:** prihod / prikazi × 1000, po mjestu. Iz AdMob-a.

## 4. A/B test: povratak i angažman

### Postavka
- **Dvije grupe, ne tri:** `control` 50 % (bez automatskih oglasa) i `b` 50 % (banner + IN-01, najviše 2 dnevno; u tekstu ispod „grupa sa oglasima"). Treća grupa (A = 1 dnevno) prepolovila bi uzorak, a uzorak je mali (vidi ispod). Ako test pokaže da oglasi ne štete, sljedeći test može porediti 1 i 2 dnevno.
- Konfiguracija u `/admin/oglasi`: `experiment.enabled: true`, `id: "ads-v1"`, `controlPercent: 50`, `aPercent: 0` (to je i podrazumijevana konfiguracija u kodu). Kontrola takođe dobija dijalog za saglasnost, pa se grupe razlikuju samo po oglasima.
- **Ulaz u test:** igrač postaje podoban poslije 2 završene partije (`minCompletedMatches: 2`) i tada dobija grupu. Grupa je trajna po nalogu.
- **Dan 0 = dan ulaska u test** (`ad_assignment`), ne `first_open`. Zato D1 i D7 ovdje NISU isti brojevi kao D1 i D7 iz PMF plana (tamo se broji od prvog otvaranja) i ne porede se sa pragovima 35 / 15.

### Mjere
**Povratak (primarno):**
- D1: igrač ima `match_started` dan poslije ulaska u test.
- D7: igrač ima `match_started` sedmog dana (prozor 7. dan ± 0; i „bilo koji dan 6–8" kao pomoćna).

**Angažman (sekundarno):**
- partije (`match_started`) po igraču u 7 dana od ulaska,
- aktivni dani u 7 dana od ulaska,
- **nastavak poslije oglasa:** udio `ad_closed` poslije kojih isti igrač ima `match_started` u 5 minuta. Za kontrolu se ista mjera računa od `match_ended` brze partije (tačka gdje bi oglas bio). Ako je u grupi `ads` niži, oglas na tom mjestu tjera ljude,
- napuštene partije (`match_ended` sa `abandoned`) po igraču.

### Koliko igrača treba (izmjereno 5.12.2026)
Iz PostHoga (Android, produkcija): **~540 aktivnih igrača sedmično** (`match_started`), **~170–350 novih sedmično stigne do 2. završene partije** (sedmica 23.11: 347, 30.11: 173).

U test ulaze i postojeći igrači koji već imaju 2+ partije, pa prva sedmica daje najveći uzorak (~500), a dalje ~200–300 sedmično, pola u svakoj grupi.

Najmanja razlika koja se može primijetiti (80 % snage, p < 0,05):

| Trajanje | Po grupi | D1 (osnova ~35 %) | D7 (osnova ~15 %) |
|---|---|---|---|
| 2 sedmice | ~400 | ±9 p.p. | ±7 p.p. |
| 4 sedmice | ~650 | ±7 p.p. | ±5,5 p.p. |
| 8 sedmica | ~1.200 | ±5 p.p. | ±4 p.p. |

Osnove 35 / 15 su pretpostavka dok se ne izmjeri kontrola. Zaključak: test u razumnom roku hvata samo **veliku** štetu. Mala šteta (1–3 p.p.) se ne može dokazati ni odbaciti sa ovim prometom. Partije po igraču i nastavak poslije oglasa su osjetljiviji i obično prvi pokažu problem.

### Pravila odluke
- Čitanje: poslije **4 sedmice** ili kad svaka grupa ima ≥ 600 igrača.
- **Zaustavi (kill switch u `/admin/oglasi`)** ako u bilo kojem trenutku poslije ≥ 200 po grupi:
  - D1 u grupi `ads` niži za ≥ 8 p.p., ili
  - nastavak poslije oglasa niži za ≥ 15 p.p., ili
  - stopa deinstalacije u Play Console naglo skoči poslije uključivanja.
- **Zadrži oglase** ako poslije 4 sedmice nijedna mjera nije značajno lošija, a prihod pokriva cilj. Tada kontrolu smanjiti na 10 % (zadržava mjerenje dugoročnog efekta), ne na 0.
- Presuda se upisuje u `docs/HIPOTEZE.md` i `PMF_PLAN.md` §6, kao i ostale.

## 5. Dashboard „Oglasi" u PostHogu

1. Igrači koji su vidjeli oglas, dnevno (BN-01 i IN-01 odvojeno).
2. Igrači koji su kliknuli, dnevno.
3. CTR po mjestu, dnevno.
4. Prihod (procjena), dnevno, po mjestu.
5. ARPDAU po grupi.
6. Prikazi IN-01 po igraču dnevno (učestalost), po grupi.
7. Retencija D1/D7 od `ad_assignment`, razbijeno po `ads_variant`.
8. Partije po igraču u 7 dana, po `ads_variant`.
9. Nastavak poslije oglasa (lijevak `ad_closed` → `match_started` u 5 min) protiv kontrole.
10. Saglasnost u EU: udio `accepted` / `declined`.
11. `ad_show_failed` po razlogu.

Dashboard se pravi prije uključivanja, sa testnim događajima sa produkcijskog paketa (vlasnik kao tester).

## 6. Šta još pratiti

- **Slučajni klikovi (rizik za AdMob nalog).** CTR banera iznad ~2–3 % ili klikovi u prvoj sekundi poslije prikaza (`ms_since_impression < 1000`) znače da igrači promašuju dugme. Google zbog toga ograničava ili gasi nalog. Prag za provjeru: CTR > 3 % ili > 20 % klikova ispod 1 s.
- **Saglasnost u EU:** udio prihvatanja (orijentir 65–80 %) i da li igrači iz EU poslije dijaloga igraju manje.
- **Učestalost:** prosječan broj IN-01 po igraču dnevno ne smije preći konfigurisani cap; ako prelazi, greška je u kodu.
- **Tehničko zdravlje:** `ad_show_failed` iznad ~20 % pokušaja (osim `no_fill`) znači problem sa učitavanjem.
- **Po igri:** prihod i nastavak po `game`, posebno Bela (konkurent Bela Online je bez oglasa, `KONKURENCIJA_MONETIZACIJA.md`).
- **Play Console:** deinstalacije po danu i ocjene u sedmici poslije uključivanja; utisci i recenzije koje pominju „reklame".
- **AdMob izvještaj:** fill rate, eCPM po zemlji (dijaspora protiv regiona), procjena prihoda — jednom sedmično.

## 7. Redoslijed

1. Kod (`feat/ads-production`): događaji iz sekcije 2, testovi, typecheck.
2. Server i web na produkciju, paket 1.5.x (`versionCode 17`).
3. Vlasnik kao tester: provjera da svih 8 događaja stiže u PostHog sa produkcijskog paketa; dashboard (sekcija 5).
4. Uključivanje A/B testa: `audience: "all"`, `rolloutPercent: 100`, eksperiment 50/50.
5. Sedmični pregled (dashboard + AdMob), presuda poslije 4 sedmice.

## Otvoreno

- Osnove D1/D7 od ulaska u test nisu izmjerene; prva sedmica kontrole ih daje.
- Valuta prihoda u `AdValue` je valuta AdMob naloga (EUR) — provjeriti na prvom pravom događaju.
- Da li `rolloutPercent` držati ispod 100 % prvih dana (npr. 20 %) radi tehničke provjere — preporuka da, 2–3 dana, pa 100 %.

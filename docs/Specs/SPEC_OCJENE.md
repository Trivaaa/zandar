# SPEC — Ocjene na Google Play-u · v0.3

> **Status: odobreno 29.11.2026 (v0.3: od 2. dana i 3 partije, razmak 15 dana, uključenje čim paket bude živ). Kod na `main`-u i produkcijskom serveru (changelog 243), prekidač ugašen; aplikacija 1.5.3 poslata na pregled 29.11.2026 bez provjere na internom kanalu (O5 otvoreno).** Datum: 29.11.2026.
> Zahtjev vlasnika: više ocjena od 5 zvjezdica; da ocjenjuju zadovoljni igrači, vjerovatno oni koji se vraćaju.
> **Platforma: samo Android aplikacija** (izuzetak od „UI samo za web", odluka vlasnika 29.11.2026, O1). Web i iOS se ne mijenjaju.
> Paket: `versionCode 17`; uključuje se sa servera čim paket bude živ na Play-u (odluka vlasnika 29.11.2026, bez čekanja očitanja H1/H2).
> Vezano: `SPEC_PUSH_V2.md` (ponuda na kraju partije), `SPEC_STATISTIKA.md` (red na kraju partije), `docs/analytics.md`.
> Gdje se ovaj tekst i kod razilaze, važi kod.

---

## 1. Problem

Play stranica Kartaonice danas **ne prikazuje ocjenu ni broj recenzija** (jedina je vlasnikova) (provjereno 29.11.2026. za BiH, HR, RS i SAD; piše „100+ Downloads"). Ko dođe sa oglasa pravo na Play ne vidi dokaz da aplikacija valja. Aplikacija ocjenu nigdje ne traži, a zadovoljan igrač rijetko sam ode na Play.

Publike ima (PostHog, Android, 1.–29.11.2026, bez vlasnikovog S10e):

| Mjera | Igrača |
|---|---|
| Igrali bar jednu partiju | 584 |
| Aktivni bar 2 različita dana | 332 (57 %) |
| Aktivni bar 3 različita dana | 202 (35 %) |
| **2+ dana, 3+ završene partije, 1+ pobjeda (segment ovog speca)** | **266 (46 %)** |
| — od toga aktivni od 26.11. | 247 |
| — od toga pobijedili bar jednu brzu partiju | 257 |
| — od toga poslali prijavu greške | 12 |

Prvi put bi uslov ispunilo 46, 34, 32 i 48 igrača dnevno od 26. do 29.11. (28.11. je donja granica zbog rupe u PostHogu od 19:16 do 22:18, a 29.11. nije bio završen.)

## 2. Šta smijemo, a šta ne

Uslov „samo zadovoljni" **ne može se garantovati**. Niko ne smije pitati „Sviđa li ti se?" pa nezadovoljne skloniti sa Play-a. Smije se birati **trenutak i ponašanje**: pita se igrač koji se vraća, u trenutku pobjede.

| Praksa | Smije? | Izvor |
|---|---|---|
| Tražiti ocjenu poslije dovoljno iskustva u igri | da | Google [1] |
| Pitanje prije ili uz karticu („Sviđa li ti se?", „Da li bi dao 5?") | **ne** | Google [1] |
| Nagrada za ocjenu (žetoni, podloga, bez reklama) | **ne** | Play pravila [2] |
| Dugme koje otvara Google karticu za ocjenu | **ne** (kvota je možda potrošena); dugme vodi na Play stranicu | Google [1] |
| Mijenjati izgled kartice ili je prekriti | **ne** | Google [1] |
| Tražiti višu ocjenu u odgovoru na recenziju | **ne** | Play pravila [2] |
| Ocjene vlasnika, porodice i test naloga | **ne radimo** | naša odluka; lažne ocjene su zabranjene [2] |

**Pojašnjenje.** Google izričito zabranjuje *pitanje* o mišljenju. Dio blogova šire tvrdi da je zabranjeno svako ciljanje „samo srećnih", ali takvu rečenicu u Google pravilima nismo našli. Zato se drži čvrsta granica: uslovi su iskustvo i trenutak, ne mišljenje. Bilo ko može ocijeniti preko Play stranice (R6).

**Šta Google API ne govori.** Ne javlja da li je kartica prikazana ni koju je ocjenu igrač dao. Kvota nije objavljena; češće od jednom mjesečno kartica se možda neće pokazati [1]. Zato se uspjeh čita iz Play konzole, ne po igraču.

**Kako se računa prikazana ocjena.** Više teže novijim ocjenama; nove se zadržavaju oko 24 h [3]. Broj ocjena od kojeg se prikazuje javno nije naveden u izvorima koje smo našli.

**Dobre prakse (industrija, slabiji dokazi).** Vodiči za ocjene se slažu: poslije pobjede, nikad poslije poraza, greške ili pada; tek poslije nekoliko sesija; rijetko [4][5]. Objavljeni procenti („3–5× više") nemaju opisan test, pa ih ne koristimo kao cilj. Nezavisnu studiju za igre nismo našli.

## 3. Ciljevi

| # | Cilj | Uspjeh | Rastegnuto | Kada |
|---|---|---|---|---|
| C1 | Nove ocjene (Play konzola) | ≥ 30 | ≥ 70 | 30 dana od uključenja |
| C2 | Prosjek novih ocjena | ≥ 4,5 | ≥ 4,7 | 30 dana, čita se od n ≥ 20 |
| C3 | Udio 5★ u novim ocjenama | ≥ 75 % | ≥ 85 % | isto |
| C4 | Nema štete | pritisak na „Igraj ponovo" poslije pitanja najviše 3 p.p. ispod istih pobjeda bez pitanja | bez razlike | 14 dana |

C1 je model, ne izmjerena stopa: oko 1.300 igrača ispuni uslov za 30 dana (266 zatečenih + ~35 dnevno), pretpostavka je da ~850 stigne do pitanja kroz novu verziju i da ocijeni 4–10 % (oko 35–85 ocjena). Priliv zavisi od oglasa. Mali broj je osjetljiv: jedna ocjena 1★ na 19 petica spušta prosjek na 4,8, tri na 17 petica na 4,4.

Ocjene pomažu konverziji stranice, ali veličinu efekta objavljuju samo prodavci alata, sa neslaganjem. Ne očekuje se mjerljiv uticaj na D1/D7.

## 4. Ne-ciljevi

| Ne radi se | Zašto |
|---|---|
| „Sviđa li ti se Kartaonica?" prije kartice | Google zabranjuje (§2) |
| Nagrade za ocjenu | Play pravila; rizik za nalog |
| Vlastiti prozor sa zvjezdicama | Sakuplja ocjene mimo Play-a i liči na filter |
| Masovni mejl „ocijeni nas" | Adrese su date za prijave i obavještenja o igrama, ne za ovo; traži zasebnu saglasnost |
| Push podsjetnik za ocjenu | Nije razlog za koji je igrač dao dozvolu |
| iOS | Aplikacija ne postoji (`iosplanapp.md`); `lib/reviewAsk.ts` ostaje nezavisan od platforme da je tamo iskoristiv |

## 5. Kome i kada

**Svi uslovi moraju važiti:**

| Uslov | Vrijednost | Zašto |
|---|---|---|
| Dani korištenja na uređaju | ≥ 2 različita dana | „Oni koji se vraćaju". Brojač dana već postoji (`appOpenDays`) |
| Završene partije na uređaju | ≥ 3 (od ove verzije) | Zna igru |
| Trenutak | pobjeda (1. mjesto) na kraju završene **brze igre** | Vrh raspoloženja; igrača ne čekaju drugi za stolom |
| Bez skorašnje smetnje | 14 dana od prijave greške; 24 h od `table_load_stuck`, prekida veze ili prekinute partije na uređaju | Ne pita se onaj kome nešto upravo ne radi |
| Ništa drugo na istom ekranu | nije prikazan push zahtjev ili kartica na istom kraju partije | Jedno pitanje po ekranu |
| Razmak | ≥ 15 dana i novija verzija; najviše 3 puta ikad | Odluka vlasnika. Google navodi da se kartica češće od jednom mjesečno možda neće pokazati [1], a ne javlja da li jeste; zato jedno od 3 pitanja može proći neviđeno |
| Prekidač | server ga uključuje | Gasi se bez novog paketa |

**Zašto ne ranije ili kasnije.** Povratak u naredna 3 dana isti je za sve pragove, u granicama greške:

| Prag (uz pobjedu) | n | Opet aktivan za 3 dana |
|---|---|---|
| prvi dan, 1 partija | 173 | 84 % |
| **2. dan, 3 partije** | **73** | **84 %** |
| 3. dan, 5 partija | 40 | 83 % |
| 5. dan, 10 partija | 12 | 75 % |

Prag zato ne bira „zadovoljnije" po povratku; podaci to ne dokazuju. Izabran je 2. dan i 3 partije: igrač se već jednom vratio, a publika je 266 umjesto 156 igrača za 3. dan i 5 partija. Cijena je da se pitanje pojavi i u prvim danima novih igrača (O6). Pragovi su config (HARD RULE 7).

Pobjeda nije rijetka, ali zavisi od igre (završene partije, Android od 22.11.): Raub 42 %, Bela 61 %, Žandar 56 %, poker 26 %. Poker igrači se zato pitaju kasnije. To je prihvaćeno u v1.

## 6. Korisničke priče

- Kao igrač koji se vraća, hoću da me ne prekidaju usred partije, nego kad upravo pobijedim, da ocjena ne smeta igri.
- Kao igrač, hoću da karticu zatvorim jednim dodirom i da me ne pitaju opet uskoro.
- Kao igrač kome nešto ne radi, hoću da kažem autoru i da mi se odgovori, bez molbe za ocjenu.
- Kao igrač koji sam želi da ocijeni, hoću da nađem put iz Postavki.
- Kao vlasnik, hoću da sa servera ugasim pitanje ako krenu loše ocjene.

## 7. Zahtjevi

### P0

**R1. Native dodatak `InAppReviewPlugin.java`**, istog oblika kao `AppUpdatePlugin.java`, prijavljen u `MainActivity` prije `super.onCreate`. Zavisnost `com.google.android.play:review:2.0.2`. Metode `prepare()` (`requestReviewFlow`) i `launch()` (`launchReviewFlow`), odvojene da se kartica ne otvori sa zakašnjenjem kad je igrač već otišao dalje; `openStore()` za R6.
- [ ] Nikad ne odbija: bez Play usluga, sideload ili greška vraćaju `{ launched: false }`, bez poruke igraču.
- [ ] Objekat dodatka ne prolazi kroz `async return` (Capacitor zamka, CLAUDE.md).
- [ ] Puni ekran se vraća poslije zatvaranja kartice (`enterImmersive` na fokus).

**R2. Odluka `lib/reviewAsk.ts`**, čista funkcija `decideReviewAsk(input)` sa svim uslovima iz §5, uz testove za svaki uslov i granice (1/2 dana, 2/3 partije, 14/15 dana, treći i četvrti put).
- [ ] Nikad na webu (`isNative`), nikad poslije poraza, prekida ili privatnog stola.
- [ ] Stanje je u `localStorage` (`zandar:review`: završene partije, kad je zadnje pitano, koliko puta, verzija, zadnja smetnja).
- [ ] Brojač partija kreće od instalacije ove verzije; postojeći brojač dana se zadržava.
- [ ] Nijedan uslov ne čita odgovor igrača na pitanje o zadovoljstvu, jer takvo pitanje ne postoji.

**R3. Mjesto: kraj partije** u sva četiri završna ekrana (`RoundEndOverlay`, `RaubMatchEnd`, `BelaParts`, `PokerParts`), jedna komponenta `ReviewAsk` bez vidljivog sadržaja.
- Given pobjedu u brzoj igri i sve uslove, when je završni ekran prikazan 2,5 s (poslije reda statistike), then se poziva Google kartica.
- [ ] Dodir na bilo koje dugme u tih 2,5 s poništava pitanje i ne troši priliku.
- [ ] Oznaka „pitano" se upisuje neposredno prije poziva. Pošto API ne javlja da li je kartica prikazana, poziv koji je krenuo računa se kao pitanje; `launched: false` se ne računa.
- [ ] Bez našeg teksta, dugmadi ili zatamnjenja prije i oko kartice.
- [ ] `PushPrompt` ima prednost: ako će on nešto pokazati, `ReviewAsk` čeka sljedeću pobjedu.

**R4. Prekidač sa servera.** `GET /api/app-config` dobija `android.review = { enabled, minDays, minMatches, cooldownDays, maxAsks }`; env `REVIEW_PROMPT=1` uključuje. Podrazumijevane vrijednosti iz §5 su u klijentu; nadjačavaju ih `REVIEW_MIN_DAYS`, `REVIEW_MIN_MATCHES`, `REVIEW_COOLDOWN_DAYS`, `REVIEW_MAX_ASKS`. Bez uključenja polja `review` uopšte nema u odgovoru.
- [ ] Bez env-a, bez mreže ili uz stari server: ugašeno (fail-closed).
- [ ] Stari klijenti čitaju samo `minVersionCode`, ništa im se ne mijenja.

**R5. Analitika** (tip u `AnalyticsEvents`, opis u `docs/analytics.md`): `review_requested` (`game`, `days`, `matches`, `ask_no`, `launched`) kad je poziv krenuo, a `review_skipped` (`reason`) jednom po kraju partije samo kad su dani, partije i pobjeda ispunjeni a nešto drugo blokira.
- [ ] Ocjena igrača se ne bilježi (API je ne daje).

### P1

**R6. Postavke → Pomoć: „Ocijeni na Google Play-u"** — otvara Play stranicu (`market://`, rezerva `https`), vidljivo **svima** u aplikaciji, ne poziva Google karticu. Događaj `store_rate_tapped`.

**R7. Rutina vlasnika u Play konzoli**, 10 minuta sedmično, van koda:
1. Odgovoriti na svaku ocjenu 1–3★ u 48 h: zahvala, šta je popravljeno ili pitanje na `info@kartaonica.com`. Bez molbe za višu ocjenu i bez linkova na druge stvari.
2. Kad je prijavljena greška popravljena, upisati to u odgovor; igrač ocjenu mijenja sam.
3. Upisati prosjek i broj ocjena u sedmični pregled (`PMF_PLAN.md` §6).

**R8. Privatni sto.** Pitanje po povratku na početnu poslije pobjede, ne na završnom ekranu gdje drugi čekaju revanš. U v1 ne dobija ništa: od 266 igrača segmenta samo 2 su igrala isključivo privatno.

### P2

- A/B praga (2. naspram 3. dana) kad bude ≥ 100 igrača po grupi.
- iOS: ista odluka, Apple `requestReview`.

## 8. Mjerenje

| Mjera | Vodeća ili zaostala | Izvor | Kada |
|---|---|---|---|
| `review_requested` dnevno, udio `launched` | vodeća | PostHog | dnevno prvih 7 dana |
| Nove ocjene, prosjek, raspodjela, verzija | vodeća | Play konzola → Ratings | 7, 14, 30 dana |
| Ocjene po pitanju (ocjene ÷ `review_requested`) | zaostala | oba, gruba procjena | 30 dana |
| Pritisak na „Igraj ponovo" (C4) | vodeća | `play_requested` u 2 min poslije kraja: pitani naspram istih uslova bez pitanja (`review_skipped` zbog razmaka ili prekidača) | 14 dana |
| Konverzija Play stranice | zaostala | Play konzola → Store performance | 60 dana, samo trend (oglas mijenja sastav) |

**Zaustavljanje.** Prekidač se gasi ako je poslije 10 novih ocjena prosjek < 4,0 ili stignu 3 ocjene 1★ za sedmicu. Prvo se čita zašto, ne mijenja se prag da se ocjene „poprave".

**Poređenje sa „bez pitanja" nije eksperiment:** igrači sa razmakom su stariji igrači. C4 je kontrola štete, ne dokaz uzroka.

## 9. Rizici

| Rizik | Posljedica | Šta radimo |
|---|---|---|
| Malo ocjena na početku | Jedna 1★ povuče prosjek | Trenutak pobjede, isključena smetnja, prag zaustavljanja |
| Google ne pokaže karticu | Manje ocjena od modela | Prihvaćeno; mjeri se iz Play konzole |
| Igrač ocijeni lošu partiju botova | 1★ „namješteno" | Pitanje samo poslije pobjede; odgovor u konzoli bez otkrivanja botova (HARD RULE 5) |
| Utiče na D7 kohorte (H1, H2) | Kohorte od dana uključenja nisu iste kao ranije | Prihvaćeno (odluka 29.11.2026); datum u `PMF_PLAN.md`, čitanje odvojeno |

## 10. Otvorena pitanja

| # | Pitanje | Ko | Blokira? |
|---|---|---|---|
| O1 | Aplikacija je izuzetak od „UI samo za web" — **riješeno 29.11.2026: da** | vlasnik | ne |
| O2 | Prag — **riješeno 29.11.2026: 2. dan, 3 partije** | vlasnik | ne |
| O3 | 14 dana pauze poslije prijave greške — **riješeno 29.11.2026: ostaje** (tiče se 12 od 266 igrača) | vlasnik | ne |
| O4 | Polazna tačka — **29.11.2026: jedna ocjena, vlasnikova** (po vlasniku). Za C1–C3 računa se 0 ocjena igrača, vlasnikova se izuzima | vlasnik | ne |
| O5 | Da li Google kartica radi preko punog ekrana (S10e)? Nepoznato; provjera u F2 na internom kanalu, prije slanja na pregled | engineering | da, prije slanja na pregled |
| O6 | Kada uključiti — **riješeno 29.11.2026: čim prije.** Datum uključenja se upisuje u `PMF_PLAN.md`, a Android kohorte od tog datuma čitaju odvojeno | vlasnik | ne |

## 11. Faze

| Faza | Šta | Kada |
|---|---|---|
| F0 | Odluke O1–O4 i O6: gotovo; R7 može odmah | gotovo |
| F1 | R1–R6 na grani iz `main`-a, testovi; server ide prije paketa | uz `versionCode 17` |
| F2 | Interni kanal: kvota ne važi, kartica se vidi. Nalog je član kanala, glavni na Play-u, skinuo aplikaciju sa Play-a i **nema ocjenu** — nalog kojim je vlasnik ocijenio aplikaciju zato neće vidjeti karticu; treba drugi nalog ili obrisati tu ocjenu | prije slanja na pregled |
| F3 | `REVIEW_PROMPT=1` na produkciji, upis datuma u `PMF_PLAN.md` | čim je paket živ na Play-u |
| F4 | Očitanje za 7, 14 i 30 dana; odluka o pragu i P1/P2 | + 30 dana |

Data safety: provjeriti pri slanju paketa. Igrač ocjenu predaje Play-u, aplikacija je ne dobija.

## Izvori

1. Google, In-App Reviews: [pregled i pravila](https://developer.android.com/guide/playcore/in-app-review), [kod](https://developer.android.com/guide/playcore/in-app-review/kotlin-java), [testiranje](https://developer.android.com/guide/playcore/in-app-review/test)
2. Google Play, [User Ratings, Reviews, and Installs](https://support.google.com/googleplay/android-developer/answer/9898684)
3. Google Play, [View and analyze your app's ratings and reviews](https://support.google.com/googleplay/android-developer/answer/138230)
4. AppFollow, [How to Ask for App Reviews](https://appfollow.io/blog/how-to-ask-for-app-reviews) (prodavac alata)
5. Appbot, [Improve your mobile game's rating](https://appbot.co/best-practices/improve-mobile-game-ratings/) (prodavac alata)

Brojke: PostHog projekat Kartaonice, upiti 29.11.2026.; izbačen `c0b97962-…` (vlasnikov S10e). Pravilo „dan" je dan u `Europe/Sarajevo`. Segment je računat iz `match_started`/`match_ended`, a aplikacija broji dane otvaranja, pa će broj biti nešto veći.

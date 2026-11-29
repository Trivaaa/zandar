# SPEC — iOS lista čekanja („Javi mi kad izađe") · NACRT v0.1

> Status: odobreno za dizajn 29.11.2026 (`ADMIN_TOKEN` stoji, saglasnost bez kvačice, naslov prihvaćen). **Kod: `feat/ios-waitlist` (changelog 242), nije objavljeno.** Datum: 29.11.2026.
> Zahtjev vlasnika: posjetioce weba na iOS uređajima pitati žele li obavještenje kad iOS aplikacija bude gotova; ostavljaju e-mail; adresa vidljiva vlasniku; jednostavno; Apple izgled radi vjerodostojnosti; prikaz jednom pri dolasku na web i jednom poslije prve završene partije.
> Dizajn: tabla `UI_IosLista` (J1–J10, nacrt 29.11.2026, čeka odobrenje) na platnu „Kartaonica · identitet", https://claude.ai/artifact/1DkTrJNEv2148shhQUC3de#artboard-UI_IosLista.
> Platforma: **samo web, samo iOS pregledači.** Android, desktop i APK se ne mijenjaju.
> Vezano: `docs/iosplanapp.md` (iOS aplikacija nije započeta), prijave za buduće igre (`apps/server/src/signups.ts`, `/admin/prijave`).
> Jezik: ijekavica, „ti", rodno neutralno (G1–G8 iz `SPEC_IDENTITET.md`).

## 1. Problem

Igrač na iPhoneu nema aplikaciju: Android posjetilac dobija traku „Igraj u aplikaciji", iOS posjetilac ne dobija ništa i nemamo način da mu se javimo. Na iOS webu nema ni push obavještenja, a Safari briše `localStorage` poslije ~7 dana neaktivnosti, pa se igrač vraća kao nov. Zato većinu njih gubimo bez ikakvog kontakta, a odluku o iOS aplikaciji (99 $ godišnje + rad) donosimo bez mjere potražnje.

**Podaci (PostHog, kartaonica.com, 1.–29.11.2026, 28 dana):**

| Mjera | Vrijednost |
|---|---|
| Ljudi na iOS-u | 214 |
| Novi u sedmici od 23.11. | 114 (sedmicu ranije 61) |
| Prva stranica | početna 204, pozivnica 10 |
| Pregledač | Facebook 117, Safari 94, ostali 9 (jedna osoba može biti u dva) |
| Završili bar jednu partiju (28 dana) | 55 (26 %) |
| Pokrenuli igru, sedmica od 23.11. | 97 od 136 (71 %) |
| Lažna vrata na iOS-u (14 dana) | vidjelo 140, tapnulo 25, e-mail 3 (2,1 %); Android 18 od 878 (2,1 %) |

Dva zaključka za dizajn: **više od polovine iOS ljudi je u Facebook pregledaču** (tamo mora raditi), i **oko tri četvrtine nikad ne završi partiju**, pa ih može uhvatiti samo prikaz pri dolasku.

## 2. Ciljevi

1. Bar **5 %** iOS posjetilaca koji vide list ostavi e-mail (danas lažna vrata 2,1 %).
2. Potražnja za iOS aplikacijom postaje broj: adrese sedmično i udio po mjestu prikaza.
3. Vlasnik vidi svaku adresu bez pomoći programera.
4. Igranje na iOS-u **ne pada**: udio koji pokrene igru ostaje ≥ 65 % (osnovica 71 %).

## 3. Šta ovo nije

- **iOS aplikacija i rok izlaska.** List ne obećava datum, jer aplikacija nije započeta.
- **Web push i „Dodaj na početni ekran" za iOS.** Zaseban posao.
- **Marketing lista.** Adresa služi samo za obavještenje o iOS aplikaciji, ne za druge mejlove.
- **Automatsko slanje obavještenja kad aplikacija izađe.** Ručno, iz CSV-a, kao dosad.
- **Anketa.** Jedno polje, bez dodatnih pitanja.

## 4. Korisničke priče

- Kao **novi posjetilac sa iPhonea** želim jednim dodirom ostaviti e-mail, da saznam kad aplikacija bude spremna.
- Kao **posjetilac koji je došao da igra** želim list skloniti jednim dodirom, da odmah dođem do igre.
- Kao **igrač koji je završio prvu partiju** želim drugu priliku za prijavu, jer tek sad znam da mi se igra dopada.
- Kao **neko ko se prijavio** ne želim da me isto pitanje opet dočeka.
- Kao **vlasnik** želim vidjeti adrese, vrijeme i mjesto prijave, da znam koliko ljudi čeka i da im pišem.
- Kao **prijavljeni** želim da se moja adresa obriše na zahtjev.

## 5. Kad se prikazuje

| | Prikaz 1 — dolazak | Prikaz 2 — kraj partije |
|---|---|---|
| Gdje | početna (`/`) | završni ekran partije, sve četiri igre |
| Kad | **3 s** od iscrtavanja kartica, dok je stranica vidljiva (odluka vlasnika 29.11.2026) | 2 s poslije rezultata, da ga igrač prvo vidi |
| Koliko puta | jednom po pregledaču | jednom po pregledaču, na prvoj partiji **završenoj poslije objave** |
| Ne prikazuje se | traka „Vrati se za sto", otvoren drugi list, dolazak preko `/room/…` | napuštena partija, igrač već otišao sa ekrana |

- **Najviše dva puta ukupno.** Ko se prijavi, ne vidi ga više nikad.
- Prikaz se troši **kad se list pojavi**, ne kad se zatvori.
- Ko dođe preko pozivnice ne dobija list preko stola; prikaz 1 dobija kad prvi put otvori početnu.
- Prikaz 1 nije preduslov za prikaz 2.
- **Otkazivanje prikaza 1:** ako čovjek u te 3 s tapne „Igraj" ili otvori bilo koji list (ime, prijatelji, uskoro, utisak), prikaz se otkazuje i **ne troši se**; broji se iznova pri sljedećem dolasku na početnu.
- Ako u trećoj sekundi skroluje, list čeka da skrol stane.
- Zašto 3 s (novi ljudi na iOS-u, 28 dana do 29.11.): nijedan od 107 nije pokrenuo igru u prvih 5 s (događaj stiže poslije upisa imena, pa je dodir na „Igraj" raniji); od 95 koji nisu pokrenuli igru, bar 3 s je bilo tu 65 (68 %).
- Kad `STORE_LINKS["app-store"]` dobije URL, list se više ne prikazuje.

**Granica „samo jednom":** pamti se u `localStorage` pregledača. Isti čovjek ga može vidjeti ponovo ako pređe iz Facebook pregledača u Safari ili ako Safari obriše podatke poslije ~7 dana. Bez naloga se to ne može spriječiti. Kad skladište nije dostupno, list se **ne prikazuje**.

## 6. Izgled

List odozdo u stilu iOS sistema. Jedna radnja, jedno polje.

```
┌───────────────────────────────────┐
│               ────            (×) │
│             [ikona]               │
│      Kartaonica na iPhoneu?       │
│  Ostavi e-mail i javićemo ti kad  │
│     aplikacija bude spremna.      │
│ ┌───────────────────────────────┐ │
│ │ ime@primjer.com               │ │
│ └───────────────────────────────┘ │
│ ┌───────────────────────────────┐ │
│ │            Javi mi            │ │  plavo, sistemsko
│ └───────────────────────────────┘ │
│             Ne sada               │
│  Dodirom na „Javi mi" pristaješ   │
│  da ti pošaljemo jedan mejl kad   │
│  aplikacija izađe. Privatnost     │
└───────────────────────────────────┘
```

| Stanje | Tekst |
|---|---|
| Dolazak, naslov | Kartaonica na iPhoneu? |
| Kraj partije, naslov | Želiš ovo kao aplikaciju na iPhoneu? |
| Podnaslov (oba) | Ostavi e-mail i javićemo ti kad aplikacija bude spremna. |
| Slanje | Šaljem… |
| Prazna ili neispravna adresa | Provjeri e-mail adresu. |
| Mreža ili server | Nije poslato. Pokušaj ponovo. |
| Previše pokušaja (429) | Previše pokušaja. Pokušaj kasnije. |
| Uspjeh | ✓ Hvala! Javićemo ti se na **ime@primjer.com**. · dugme „Gotovo" |

**Apple elementi koje koristimo:** sistemski font (`-apple-system`, na iPhoneu je to San Francisco), ručka i okruglo × gore desno, zaobljeno polje i puno dugme u sistemskoj plavoj, naša ikona zaobljena kao ikona aplikacije, svijetla i tamna tema po podešavanju telefona, opružni ulazak (samo `transform`/`opacity`, poštuje `prefers-reduced-motion`).

**Šta ne koristimo, jer bi vjerodostojnost okrenulo protiv nas:**
- **App Store oznaku** — vezana je za aplikaciju koja je dostupna ili u prednarudžbi. Dodaje se kad listing bude živ.
- **Apple logo** i grafiku sa apple.com — Apple to izričito ne dozvoljava u promociji aplikacija.
- **Izgled sistemskog dijaloga** (kao pitanje za dozvolu) — poruka je od Kartaonice, ne od Apple-a.

Izvor: [Apple Marketing Resources and Identity Guidelines](https://developer.apple.com/app-store/marketing/guidelines/).

**Sa table (J3, J9):** dok je tastatura otvorena ikona i „Ne sada" se sklanjaju, × i saglasnost ostaju; ispod ~560 px visine sklanja se i podnaslov. Dugme je `#0071e3` (bijeli tekst na sistemskoj `#007aff` nema kontrast 4,5:1).

Boje su novi tokeni `--ios-*` u `globals.css`, u upotrebi samo na ovom listu. CSS ide u postojeći fajl sa `layer(components)` (npr. kraj `home.css`), ne u nov import.

## 7. Zahtjevi

### P0 — bez ovoga se ne objavljuje

**P0-1 · Ko vidi.** iPhone, iPod i iPad, u svakom pregledaču, uključujući Facebook i Instagram.
- [ ] iPad koji se predstavlja kao Mac prepoznaje se po `maxTouchPoints > 1`.
- [ ] Android, Windows i Mac nikad ne vide list.
- [ ] `build:mobile` izvoz ne crta komponentu (`isNative`).

**P0-2 · Učestalost (§5).**
- [ ] Novi posjetilac → početna → list; osvježavanje ili povratak → nema lista.
- [ ] Zatvoren prikaz 1, završena prva partija (Žandar, Poker, Raub, Bela) → prikaz 2; druga partija → ništa.
- [ ] Tajmer od 3 s stoji dok je kartica pregledača u pozadini.
- [ ] „Igraj" ili otvoren list prije 3 s → nema lista, prikaz nije potrošen i `ios_waitlist_shown` nije poslat.
- [ ] Prijava na prikazu 1 → prikaz 2 se ne pojavljuje.
- [ ] Napuštena partija ne pokreće prikaz 2.
- [ ] „Igraj ponovo" prije isteka 2 s → list se ne pojavljuje i prikaz nije potrošen.
- [ ] Postojeći igrač dobija prikaz 1 pri prvom dolasku poslije objave.

**P0-3 · Prijava u najviše tri dodira** (polje → prijedlog adrese → „Javi mi").
- [ ] `type="email"`, `name="email"`, `autocomplete="email"`: iOS može ponuditi adresu iznad tastature.
- [ ] Font polja ≥ 16 px (inače Safari zumira).
- [ ] Polje nema fokus pri otvaranju, pa tastatura ne iskače sama.
- [ ] „Javi mi" ostaje iznad tastature (`--kb-inset`, kao `WebNameSheet`).
- [ ] „Javi mi" nikad nije sivo; prazno polje → crveni tekst i fokus.
- [ ] Dupli dodir šalje jednom; ponovljena adresa je za igrača uspjeh.
- [ ] Greška zadržava upisanu adresu.

**P0-4 · Zatvaranje.** ×, „Ne sada", dodir van lista i Escape. „Nazad" u pregledaču ne zatvara list (izostavljeno pri izradi: nijedan list početne to ne radi, a čuvar istorije bi dirao Next navigaciju). Mete ≥ 44 px, `role="dialog"`, fokus zarobljen i vraćen.

**P0-5 · Upis na server.** Postojeći `POST /api/signups`, nova tema `ios-app` i polje `source` = `landing` | `match_end`.
- [ ] `ios-app` **ne ulazi** u `UPCOMING_GAME_SLUGS` (taj spisak pravi stranice `/igre/[slug]`), nego u nov spisak tema koji ga obuhvata.
- [ ] Nov tekst saglasnosti sa novim id-jem u `CONSENT_TEXTS`; server za `ios-app` prima samo njega. Stari id se ne dira.
- [ ] Stari klijenti i stari zapisi bez `source` rade bez promjene.
- [ ] Adresa nikad u logu, analitici ni snimku sesije (`ph-no-capture`).

**P0-6 · Vlasnik vidi adrese.** `/admin/prijave` (postojeći token).
- [ ] Filter „iOS aplikacija" sa brojem adresa; red: adresa, datum i vrijeme, mjesto („dolazak" / „kraj partije").
- [ ] CSV izvoz sadrži iste prijave i `source`.

**P0-7 · Privatnost.** `/privatnost` i `/delete-account` navode ovu prijavu, svrhu, rok (do obavještenja, najkasnije 24 mjeseca, postojeći automat) i brisanje na zahtjev (postojeći `DELETE /api/signups`).

**P0-8 · Mjerenje.** Samo produkcija, upis u `AnalyticsEvents` i `docs/analytics.md`:

| Događaj | Svojstva | Kad |
|---|---|---|
| `ios_waitlist_shown` | `place: landing \| match_end` | list se pojavio |
| `ios_waitlist_dismissed` | `place` | zatvoren bez prijave |
| `ios_waitlist_submitted` | `place` | server potvrdio |
| `signup_succeeded` (postoji) | `game: "ios-app"` | samo nova adresa |

**Šta vlasnik čita u PostHogu** (broje se **ljudi**, ne prikazi):

| Pitanje | Kako se računa |
|---|---|
| Koliko je ljudi vidjelo | jedinstveni ljudi sa `ios_waitlist_shown`, ukupno i po `place` |
| Koliko je upisalo e-mail | jedinstveni ljudi sa `ios_waitlist_submitted`, ukupno i po `place` |
| Udio | upisalo / vidjelo |

- [ ] `ios_waitlist_shown` se šalje tek kad je list stvarno na ekranu, jednom po mjestu po pregledaču.
- [ ] `ios_waitlist_submitted` se šalje tek poslije potvrde servera; greška i ponovljen dodir ga ne šalju.
- [ ] Oba šalje pregledač, pa blokator oglasa sakrije oba. Tačan broj adresa je `/admin/prijave`, ne PostHog.
- [ ] Osoba može biti brojana dvaput ako promijeni pregledač (§5), pa je „vidjelo" blago precijenjeno.

### P1 — odmah poslije

- **Mejl vlasniku za svaku novu prijavu** preko postojećeg Resenda.
- **Red „Javi mi za iPhone" u Profilu** za onoga ko je list zatvorio pa se predomislio.
- **Popunjena adresa** kad je igrač prijavljen nalogom.

### P2 — kasnije, ne zatvarati vrata

- Kad aplikacija izađe: isto mjesto postaje „Preuzmi" sa zvaničnom App Store oznakom.
- Slanje obavještenja sa servera i brisanje adresa poslije slanja.
- Ista lista za druge platforme (tema je već parametar).

## 8. Mjerila uspjeha

Osnova je broj **ljudi** sa `ios_waitlist_shown`. Pragovi su pretpostavka: jedina osnovica su lažna vrata (2,1 %), a ovaj list ne traži da igrač sam krene ka njemu.

| Mjera | Prolaz | Odlično | Pad |
|---|---|---|---|
| Ostavilo e-mail / vidjelo (oba mjesta) | ≥ 5 % | ≥ 10 % | < 2 % |
| Isto, samo kraj partije | ≥ 8 % | ≥ 15 % | < 3 % |
| iOS ljudi koji pokrenu igru, sedmično | ≥ 65 % | ≥ 71 % | < 60 % |
| Poslije objave iOS aplikacije: otvorilo mejl i instaliralo | ≥ 20 % | ≥ 35 % | < 10 % |

- **Čitanje:** 2 i 4 sedmice poslije objave. Pri sadašnjih ~110 novih iOS ljudi sedmično, 4 sedmice su ~440 ljudi, pa je prolaz ~22 adrese. Broj zavisi od oglasa.
- **Ograda:** kad udio pokretanja padne ispod 60 % na bar 100 ljudi, prikaz 1 se gasi i ostaje samo kraj partije. Kod ~110 ljudi sedmično greška je oko ±9 p.p., pa se jedna sedmica između 60 i 65 % čita kao „sačekaj", ne kao pad.
- Poređenje prije/poslije miješa i promjenu oglasa; Android udio u istoj sedmici je kontrola.

## 9. Otvorena pitanja

| # | Pitanje | Ko | Blokira |
|---|---|---|---|
| O1 | ~~`ADMIN_TOKEN` na produkciji~~ **Riješeno 29.11.2026: stoji.** | vlasnik | ne |
| O2 | ~~Saglasnost bez kvačice~~ **Odluka vlasnika 29.11.2026: tekst uz dugme, bez kvačice.** Za HR/SI ostaje pravni pregled. | pravni pregled | ne |
| O3 | Koliko adresa je dovoljno da iOS aplikacija krene? | vlasnik | ne |
| O4 | Da li Facebook pregledač nudi adresu iz autofilla i drži dugme iznad tastature? Mjeri se na pravom iPhoneu. | provjera | objavu |
| O5 | Upisati kao hipotezu H17 u `docs/HIPOTEZE.md`? Prag iz §8. | vlasnik | ne |

## 10. Redoslijed

1. **Tabla** na platnu „Kartaonica · identitet": dolazak, kraj partije, tastatura, greška, uspjeh, svijetla i tamna tema.
2. **Server** (tema, saglasnost, `source`, admin). Ide na deploy **prije** weba, inače web dobija 400.
3. **Web** (list, pravila prikaza u čistoj testiranoj funkciji, događaji, tekst privatnosti).
4. **Provjera:** staging na pravom iPhoneu — Safari i link otvoren iz Facebooka; zatim produkcija.

Nema čvrstog roka. iOS saobraćaj prati oglase, pa svaka sedmica bez liste pri sadašnjem oglasu znači ~110 ljudi bez kontakta.

## 11. Napomene za implementaciju

- Prikaz 2 se **ne smije** vezati za `AppOfferRow`/`recordMatchFinished`: postoje samo u Žandaru. Zajednička tačka za sve četiri igre je `MatchStatsRow` (crta se samo kad partija nije napuštena).
- `useAndroidBrowser` u `AppOffer.tsx` je uzorak za prepoznavanje uređaja poslije hidracije; `groupSignups` i `SignupsAdmin` danas ne poznaju `source`.
- Ključevi: `zandar:ios:landing`, `zandar:ios:match`, `zandar:ios:done`.
- Novi harness po uzoru na postojeće: `/dev/home?web=1&ios=landing|match|busy|err|done`.

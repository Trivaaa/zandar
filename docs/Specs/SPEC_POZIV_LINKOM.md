# Poziv linkom: lični poziv i preporuka igre · Specifikacija v0.1 (nacrt)

> 11.12.2026 · nacrt, čeka odluke vlasnika (§10, O1–O6).
> Porijeklo: PRD „Soft Invitation" v0.2 (Social Acquisition / Invite Someone).
> Ovaj spec ga prevodi na stvarni kod i podatke. Gdje se razlikuju, važi ovaj spec,
> a razlike su obrazložene u §4.
> Nadovezuje se na `SPEC_PRIJATELJI_SA_STOLA.md` (gost sa profilom, nedavni
> igrači) i ne može u produkciju prije njega.

---

## 1. Problem

Danas se poziva samo **za sto**: igrač napravi sto, pošalje link i čeka da
ljudi sjednu. Link koji dovodi čovjeka u Kartaonicu, a ne za određen sto, ne
postoji. Tab Prijatelji nudi samo „Traži po nadimku". Ko nema prijatelja na
Kartaonici, nema ga koga ni tražiti.

Brojke (PostHog, produkcija, sedmica 30.11.–6.12.2026, različiti igrači):

| | Aplikacija | Web |
|---|---|---|
| Igrači koji su započeli partiju (`match_started`) | 604 | 347 |
| Otvorili tab Prijatelji (`$pageview /prijatelji*`) | **268 (44 %)** | 22 (6 %) |
| Otvorili „Dodaj" (`/prijatelji/dodaj`) | 44 | 3 |
| Otvorili podešavanja igre (`game_settings_opened`) | 87 (14 %) | 9 (3 %) |
| Poslali link pozivnice za sto (`invite_shared`) | 24 (4 %) | 9 (3 %) |

Sedmica prije (23.–29.11.) daje istu sliku: aplikacija 557 igrača, Prijatelji
236, podešavanja igre 91. Starije sedmice nisu uporedive, jer 1.4.5 nije slao
klijentske događaje (changelog 202).

Šta brojke kažu:
- **Tab Prijatelji je jedno od najposjećenijih mjesta u aplikaciji**, ali vodi u
  prazno: od 268 koji ga otvore, samo 44 otvori pretragu. Igrači gledaju, a
  nemaju koga da dodaju.
- **Web pošiljaoca skoro da nema** (22 sedmično). Lični poziv je praktično
  funkcija aplikacije.
- **Polazna osnova pozivanja je 4 %** igrača sedmično (link za sto), što se
  poklapa sa procjenom iz PRD-a. Direktne pozive iz liste prijatelja
  (`friend_invite_sent`) poslao je 21 čovjek; server ih šalje bez platforme.
- **Meni za stolom se ne može izmjeriti.** Za njegovo otvaranje nema događaja,
  a automatsko bilježenje klikova je u PostHogu praktično isključeno (2 događaja
  za 7 dana).

**Cijena nerješavanja:** jedini kanal od igrača do novog igrača ostaje link za
sto, koji traži da oba budu slobodna u istom trenutku. Mreža prijatelja raste
samo iz slučajnih stolova (SPEC_PRIJATELJI_SA_STOLA).

## 2. Ciljevi

Prijedlog. Konačni pragovi idu poslije dvije sedmice podataka (O6); presuda je
po pravilima iz `PMF_PLAN.md` (n ≥ 100).

1. **Pošiljaoci:** ≥ 5 % posjetilaca taba Prijatelji u aplikaciji pošalje lični
   link u sedmici (≈ 13 ljudi uz današnji promet).
2. **Primaoci:** ≥ 30 % otvorenih linkova dođe od novog posjetioca
   (`first_open` sa `utm_source=invite`).
3. **Aktivacija:** novi igrači sa linka aktiviraju se bar kao web prosjek (29 %),
   po postojećoj definiciji: 2 započete partije u 24 h od `first_open`.
4. **Veza:** ≥ 25 % novih igrača sa ličnog linka postane prijatelj pozivaocu.
5. **Bez štete:** link za sto (`invite_shared` sa sobom) ne pada ispod 4 %.

## 3. Van opsega

| Šta | Zašto |
|---|---|
| Ponuda poziva sama od sebe (za stolom, na kraju partije, poslije solo partije) | Dio C iz PRD-a, odložen. Kraj partije ostaje za PRD o nizu pobjeda. |
| App Links za nove putanje (`/?od=` otvara aplikaciju) | Treba nov paket i `assetlinks` provjeru. Primalac je u pravilu nov igrač bez aplikacije, a web put radi odmah („ništa ne instaliraš"). Postojeći korisnik aplikacije igra u pregledaču. |
| Nagrade za poziv, uvoz kontakata, automatske poruke | Van PRD-a. |
| Nov sistem obavještenja | Koristi se postojeći push za prijatelje. |
| OG slike po igri za Žandar, Poker i Tablić | Preporučeno kao zaseban, jeftin zadatak (§9). Danas link pokazuje opštu `/og-share.jpg`. |

## 4. Ključne odluke (razlike u odnosu na PRD)

### 4.1 Jedan link za oba slučaja
PRD drži preporuku igre (A) i lični poziv (B) kao dva mehanizma. Tehnički su to
isti link:

```
https://kartaonica.com/?od=<kod>[&igra=<slug>]&utm_source=invite&utm_medium=<friend_link|game_rec>&utm_campaign=soft_invite
```

- `od`: kod pošiljaoca, ako ima nadimak. Bez nadimka (samo A) linka nema `od`.
- `igra`: postoji samo kod A.
- `utm_medium` razdvaja A i B u analitici. Ruta, landing i atribucija su jedni.

Primalac preporuke igre tako dobija i ime pošiljaoca i ponudu veze, što je jači
motiv od preporuke bez imena.

### 4.2 Kod po igraču, ne po dijeljenju
PRD traži `invitation_id` po dijeljenju. Ovdje svaki igrač ima jedan stalan,
neproziran kod: 8 znakova, base32, bez dvosmislenih slova.

- Prosljeđivanje radi samo od sebe (AC-19): svako ko otvori isti link odlučuje
  posebno.
- Opoziv je nov kod; stari link onda vodi na običnu početnu.
- Ne treba tabela dijeljenja ni čišćenje.
- `profileId` se **ne smije** koristiti: to je ključ nadimka, mijenja se sa
  nadimkom i lako se pogađa (pretraga po prefiksu).

### 4.3 Link je pozivaočeva saglasnost
PRD traži da pozivalac ručno prihvati zahtjev primaoca. Predlog je drugačiji:
pozivalac je sam poslao link, i to je njegova saglasnost. Kad primalac dodirne
„Postanite prijatelji", veza je odmah gotova.

Server to već umije: uzajamni zahtjev odmah pravi prijatelje
(`profile/friends.ts`). Blokada, zahtjev sebi i postojeće prijateljstvo se
poštuju kao i danas. Odluka je O2.

### 4.4 Mjeri se postojećim alatima
PRD predlaže 9 novih događaja i kontrolnu grupu. Uz ovaj promet kontrolna grupa
ne daje presudu. Dovoljno je ono iz §8: `utm_*` na postojećem `first_open`,
proširen `invite_shared` i dva nova događaja.

## 5. Tokovi

### 5.1 B: lični poziv (pošiljalac)
Tab Prijatelji, web i aplikacija:

- **Prazno stanje F3** (nema prijatelja ni nedavnih): ispod „Traži po nadimku"
  dolazi blok „Okupi svoju ekipu" / „Pozovi ljude sa kojima voliš igrati karte"
  i dugme **Pozovi prijatelje**.
- **Popunjena lista i F2:** isti red, sekundarno, ispod zahtjeva, a iznad liste.
- **Gost bez nadimka** (`FriendsGuest`): link bez imena nema smisla. Dugme
  otvara `NicknameSheet` (`from="invite"`, već postoji u
  `PROFILE_CLAIM_SOURCES`), pa poslije čuvanja odmah dijeli.
- **Dijeljenje** ide kroz `shareInvite` (`lib/share.ts`): Capacitor Share u
  aplikaciji, `navigator.share` na webu, inače kopiranje. Otkazivanje ništa ne
  bilježi.

Poruka (nacrt): `Pridruži mi se na Kartaonici, igramo karte kad nam odgovara. Besplatno, bez instaliranja 🃏 {link}`

### 5.2 A: preporuka igre (pošiljalac)
**Mjesto se ne bira dok F0 ne izmjeri meni za stolom** (O1). Kandidati, redom:

| Mjesto | Izloženost (30.11.–6.12.) | Napomena |
|---|---|---|
| Meni za stolom (`GameMenuSheet`), red ispod „Pravila igre" | nepoznata, mjeri F0 | Svih 6 igara, web i aplikacija; igrač ga otvara sam, pa nije nametnuto. |
| Profil → Moje igre → `GameSettingsSheet`, ispod „Pravila igre" | app 87, web 9 | Čisto mjesto, ali malo ljudi. |
| Kartica igre na početnoj | najveća | Odbačeno: kartica već ima Igraj i Napravi sto, a „pozovi društvo" bi se miješao sa „Preporuči". |
| `GameSheet` (H4) | 0 | U list modu ga ništa ne otvara. |

Poruka (nacrt; padeži se izbjegavaju, jer bi „Bela" tražila „Belu"):
`{Igra} na Kartaonici, besplatno i bez instaliranja. Probaj, pa da zaigramo zajedno 🃏 {link}`

### 5.3 Primalac
1. Otvara `kartaonica.com/?od=…` u pregledaču. Aplikacija se ne otvara (§3).
2. Početna (`HomePage`) čita `od` i `igra` kroz `lib/useQuery.ts`.
   - Parametar se pamti u `localStorage` `zandar:invite` na 7 dana, da preživi
     `/ime`, prijavu i povratak.
   - `utm_*` pamti postojeći `rememberCampaign`, pa trag stiže i do
     `app_install_attributed` ako primalac preko ponude aplikacije ode na Play.
3. Klijent zove `GET /api/invite/:code`. Za važeći kod iznad kartica dolazi
   traka u stilu `ResumeBar`: avatar, „**{nadimak} te zove na Kartaonicu**" i
   dugme **Postanite prijatelji**. Igre ispod su normalne i ništa se ne blokira.
4. Uz `igra=` ta igra je prva na početnoj (kao zakačena, samo za ovu posjetu).
   Ne pokreće se sama.
5. „Postanite prijatelji":
   - primalac bez nadimka dobija `NicknameSheet`, pa nastavak;
   - zatim `POST /api/invite/:code/connect` → traka „Sada ste prijatelji" →
     oznaka u `localStorage` se briše.
6. Neispravan, opozvan ili obrisan kod, ili kod samog primaoca: nema trake,
   samo obična početna. Igra iz `igra=` ostaje prva ako je živa, a nepoznata
   igra se ignoriše.
7. Ako su već prijatelji, traka kaže „Već ste prijatelji" i nema dugmeta.

## 6. Server

| | Šta |
|---|---|
| Podaci | `profiles/{uid}.inviteCode` + `inviteCodes/{code}` → `{uid, createdAt}`. Kod se pravi lijeno, na prvi zahtjev. Opciono polje, pa stari profili ne trebaju migraciju. |
| `GET /api/me/invite-code` | Treba nadimak (`member()`, inače 403 `nickname_required`). Vraća kod i pravi ga ako ne postoji. |
| `POST /api/me/invite-code/rotate` | Nov kod; stari dokument se briše. U MVP-u bez UI-ja, samo za opoziv na zahtjev. |
| `GET /api/invite/:code` | Bez tokena (primalac možda još nema Firebase sesiju). Vraća samo `{nickname, avatar}` ili 404. Ograničenje 60/h po IP-u (`trustFirstHop`). Nikad uid, e-mail ni statistiku. |
| `POST /api/invite/:code/connect` | Token + nadimak. Razrješava kod → pozivalac, pa preko postojeće logike u `profile/friends.ts`: sebi → 400 `self`; blokada u bilo kom smjeru → tiho „ok" bez veze (kao danas); već prijatelji → `friends`; inače veza po O2, uz `source: "link"`. Idempotentno. Šalje postojeći push pozivaocu. |
| Brisanje profila | Briše i `inviteCodes/{code}` (dopuna putanje brisanja gosta i naloga). |
| Spajanje gosta sa nalogom | Kod gosta se ne prenosi. Nalog zadržava svoj kod, a gostov se briše uz gosta. |
| Tipovi | `FRIEND_REQUEST_SOURCES` dobija `"link"`. |

Deploy: server prije weba, kao i do sada; nova polja su opciona.

**Bezbjednost:** 8 × base32 = 40 bita uz ograničenje po IP-u, pa nabrajanje ne
isplati. Kod otkriva samo nadimak i avatar, koji su ionako javni za stolom.
Link nikog ne prijavljuje kao pozivaoca i ne zaobilazi blokade.

## 7. Klijent (web i aplikacija)

| Fajl | Izmjena |
|---|---|
| `lib/inviteLink.ts` (nov) | `personalInviteUrl(code, game?)`, `readInviteParams(search)`, `rememberInvite` / `takeInvite` (`zandar:invite`, 7 dana). Testovi. |
| `lib/sr.ts` | `sr.softInvite.*`: dugme, blok praznog stanja, poruke A i B, traka primaoca, greške. |
| `components/friends/FriendsList.tsx`, `FriendsGuest.tsx` | Dugme i blok iz §5.1. |
| `components/home/InviteBar.tsx` (nov) | Traka primaoca; mount u `HomePage` za web i aplikaciju. |
| `components/overlay/GameMenuSheet.tsx` | F0: događaj `table_menu_opened`. F3 (ako O1 kaže meni): red „Preporuči {igru}". |
| `lib/track.ts` | Recorderi iz §8. |

Izgled ide po postojećim komponentama. Tabla `UI_PozivLinkom` na platnu
„Kartaonica · identitet" (11.12.2026): pošiljalac P1–P5, primalac K1–K5,
preporuka igre A1–A3.

**Platforma:** pošiljalac je u aplikaciji (268 naspram 22 sedmično), pa B
nema smisla bez aplikacije. Ovo je izuzetak od pravila „samo web" i traži
odluku vlasnika (O3). Aplikacija ga dobija novim paketom. Primalac je uvijek
web.

## 8. Analitika

PostHog, samo produkcija. Tipovi idu u `AnalyticsEvents` (shared-types), opis u
`docs/analytics.md`.

| Događaj | Gdje | Svojstva | Novo? |
|---|---|---|---|
| `table_menu_opened` | klijent, otvaranje `GameMenuSheet` | `game` | **nov (F0)** |
| `invite_shared` | klijent, poslije uspješnog dijeljenja | `kind: "room" \| "friend_link" \| "game_rec"`, `entry: "lobby" \| "friends_tab" \| "friends_empty" \| "table_menu" \| "game_settings"`, `game?`, `method`; `room_id` samo za `room` | prošireno; stari događaji bez `kind` = `room` |
| `invite_link_opened` | klijent, primalac, jednom po sesiji | `kind`, `game?`, `has_inviter`, `inviter_valid` | **nov** |
| `first_open` | postojeći | `utm_source=invite`, `utm_medium` | bez izmjene |
| `friend_request_sent` / `friend_request_accepted` | server | `source: "link"` | nova vrijednost |
| `app_install_attributed` | postojeći | `utm_*` iz Play referrera | bez izmjene |

**Lijevak:** `invite_shared` → `invite_link_opened` → `first_open` (novi) →
aktivacija (postojeća definicija) → `friend_request_accepted{source:"link"}`.

**Pravila čitanja:**
- Nov igrač = prvi `first_open` (`hadGuestId = false`) u roku od 7 dana od
  `invite_link_opened` u istoj sesiji.
- Vraćeni igrači se broje kao angažman, ne kao akvizicija.
- Pregled linka (Viber/WhatsApp crawler) ne izvršava JS, pa ne pravi
  `invite_link_opened`.
- Prelazak web → aplikacija prati se samo kroz `utm_*`; ponuda veze (`od`) ne
  prelazi u aplikaciju (O5).
- Rezultat se ne poredi direktno sa procjenom iz PRD-a („153 nova igrača"),
  jer je to bila vremenska aproksimacija.

## 9. Faze

| Faza | Šta | Zavisi od |
|---|---|---|
| **F0** | `table_menu_opened` (web odmah, aplikacija sa sljedećim paketom) + 2 sedmice podataka. Kod na `feat/table-menu-opened` (changelog 293). | — |
| **F1** | Server: kod, rezolucija, veza, brisanje, testovi | SPEC_PRIJATELJI_SA_STOLA na produkciji (njegov O4, pravni pregled) |
| **F2** | B: dugme u Prijateljima, traka primaoca, veza; web + aplikacija | F1, O2, O3 |
| **F3** | A: red na mjestu koje izabere O1 | F0, O1 |
| **F4** | Provjera analitike na produkciji, presuda po §2 poslije 2 sedmice | izdanje |
| zasebno | OG slike za Žandar, Poker i Tablić (`lib/seo.ts`) | — |

Gruba procjena: F0 ~1 h, F1 ~1,5 dan, F2 ~2 dana, F3 ~0,5 dana.

## 10. Otvorene odluke

| # | Pitanje | Prijedlog |
|---|---|---|
| O1 | Gdje je A? | Meni za stolom, ako ga F0 pokaže kod ≥ 20 % igrača sedmično; inače `GameSettingsSheet`. Početna ne. |
| O2 | Je li link pozivaočeva saglasnost (veza odmah)? | Da (§4.3). Alternativa po PRD-u: običan zahtjev koji pozivalac prihvata. |
| O3 | B u aplikaciji (izuzetak od „samo web")? | Da; bez aplikacije pošiljaoca praktično nema. |
| O4 | Smije li gost bez nadimka poslati A bez imena? | Da, link bez `od`; B traži nadimak. |
| O5 | Nositi `od` kroz Play referrer, kao nekad `room`? | Ne u MVP-u; tek ako se vidi da primaoci odlaze u aplikaciju prije veze. |
| O6 | Pragovi uspjeha | Prijedlog u §2, potvrda poslije 2 sedmice podataka. |

## 11. Provjera

- **Server** (`pnpm --filter @zandar/server test`): pravljenje i stabilnost
  koda; rotacija; rezolucija važeći / nepoznat / obrisan; veza sebi, blokiran
  u oba smjera, već prijatelji, ponovljen poziv, dva primaoca istog linka;
  ograničenje po IP-u; brisanje profila briše kod.
- **Web** (`pnpm --filter web test`): `inviteLink` (gradnja, čitanje,
  istek 7 dana, loši parametri), odluka o traci primaoca.
- **E2E na stagingu sa dva gosta:** pošiljalac (aplikacija) uzme nadimak →
  dijeli → primalac u čistom pregledaču vidi traku → odigra partiju → „Postanite
  prijatelji" → oba vide jedno drugo u listi. Isto za opozvan kod i za
  otvaranje sopstvenog linka.
- **Regresija:** link za sto, „Pozovi iz prijatelja", `FriendOffer` na kraju
  partije, ponuda aplikacije sa `utm_*`.
- **PostHog** (samo produkcija, poslije izdanja): `invite_shared{kind}`,
  `invite_link_opened`, `first_open` sa `utm_source=invite`.

# SPEC — Niz od tri pobjede kao izazov (Winning Streak Sharing & Soft Challenge)

> v1.0 · 11.12.2026 · grana `feat/streak-share` (worktree `zandar-streak`)
> Izvor: PRD „Winning Streak Sharing & Soft Challenge" v0.2 (vlasnik). Ovaj dokument je tehnička specifikacija i plan; gdje se razlikuje od PRD-a, razlog je u §2.
> Web i aplikacija (PRD: „Platforms: Web and Android" = odluka vlasnika, izuzetak od „samo web"). Aplikacija tek novim paketom (`versionCode 23`).

## 1. Šta već postoji (ništa novo u bazi)

| Potreba | Postojeće | Fajl |
|---|---|---|
| Pobjeda/poraz/napuštanje po igraču, svih 6 igara | `matchOutcomes()`: pobjeda = 1. mjesto ili pobjednički tim | `apps/server/src/profile/outcomes.ts` |
| Niz po igri | `GameStats.streak`, `applyOutcome()` (pobjeda +1; poraz ili napuštanje → 0) | `packages/shared-types/src/stats.ts` |
| Upis, idempotentnost, istovremenost | `recordMatchResult`: `results/{matchId__uid}` (`exists:false`) + profil (`updateTime`, 3 pokušaja) u jednom commitu | `apps/server/src/profile/store.ts` |
| Tačno jednom poslije novog upisa | `recordMatchResults(..., onRecorded)` — ne zove se za duplu dostavu | `apps/server/src/profile/results.ts` |
| Dostava klijentu | `statsNotifier` → `stats:update` | `apps/server/src/index.ts` |
| Jedno mjesto na svih 6 završnih ekrana | `MatchStatsRow` | `apps/web/components/MatchStatsRow.tsx` |
| Dijeljenje web/Android sa odustajanjem | `shareInvite()` → `shared` / `copied` / `cancelled` | `apps/web/lib/share.ts` |
| Mjesto na početnoj (oba) | `resumeSlot` (`HomeScreen`, `WebHome`) | `apps/web/components/HomePage.tsx` |
| Ulaz za primaoca | `/igre/<slug>` (vodič, OG slika, „Igraj") za svih 6 igara | `apps/web/app/igre/[slug]/page.tsx` |
| Atribucija | PostHog `$pageview` + `$initial_utm_*`, `first_open` jednom po guest ID-u; web → Play → aplikacija kroz `lib/campaign.ts` | `lib/track.ts`, `lib/campaign.ts` |
| Oglas IN-01 | samo POSLIJE završnog ekrana (izlaz / „Novi sto") | `apps/web/components/RoomScreen.tsx` `maybeAdAfterMatch` |

**Doseg (PostHog, produkcija, 14 dana do 11.12.2026, `match_end_stats_shown.streak`):**

| Igra | Igrači sa ishodom | Niz ≥ 3 | ≥ 5 | ≥ 10 | Događaja sa nizom = 3 |
|---|---|---|---|---|---|
| Raub | 687 | 138 | 25 | 0 | 226 |
| Bela | 444 | 155 | 70 | 7 | 413 |
| Poker | 340 | 20 | 6 | 0 | 31 |
| Remi | 142 | 22 | 2 | 0 | 28 |
| Žandar | 136 | 24 | 8 | 0 | 42 |
| Tablić | 20 | 4 | 3 | 0 | 4 |

Oko 53 niza dnevno. Uz 5–10 % dijeljenja to je 2–5 dijeljenja dnevno: čitanje traje sedmice.

## 2. Odstupanja od PRD-a

1. **Napuštanje prekida niz** (PRD: „aborted ne mijenja"). Važi pravilo statistike: ko izađe ili je AFK dobija napuštanje → niz 0; ko ostane za prekinutim stolom nema upisa → niz isti. Neriješenog ishoda nema ni u jednoj igri. Niz na profilu i niz za izazov su isti broj.
2. **Bez oznake „protiv botova"** (PRD FR-05) — HARD RULE 3 i 5. Tekst je neutralan; sastav stola ide SAMO u serverski događaj (`vs_humans`).
3. **Bez nove kolekcije za „milestone"**: `results/{matchId__uid}` je nepromjenljiv zapis treće pobjede; niz se izvodi iz `before`/`after`. Zapis za traku je na uređaju (24 h).
4. **Manje novih događaja**: posjeta linku i novi igrač se izvode u PostHogu (vidi §5), ne šalju.
5. **Aktivacija**: primarno definicija iz `PMF_PLAN.md` (2 partije u 24 h od `first_open`), sekundarno PRD (prva završena partija).
6. **Bez generisane slike**: tekst + link; Viber/WhatsApp grade karticu iz OG slike vodiča.
7. **Tekst bez roda** („Ja sam uspio" ispada).
8. **Identitet**: niz postoji samo za `uid` (anonimni gost ili nalog). Registracija čuva `uid`; prijava na drugi postojeći nalog ne spaja statistiku. Bez backfilla — postojeći `streak` je već tačan.

## 3. Ponašanje

- **Niz**: `isStreakMilestone(before, after)` = `after.streak === 3 && before.streak === 2`. Jednom po nizu; ponovo tek poslije prekida.
- **Grupa** (server, `apps/server/src/streakShare.ts`): `sha256("streak-share-v1:" + uid)` → `treatment` / `holdout`; udio `STREAK_SHARE_PERCENT` (0–100). Fail-closed: produkcija bez ispravne vrijednosti = 0; staging/dev = 100.
- **Server na nizu**: `winning_streak_achieved` (obje grupe) i, samo za treatment, `milestone: { threshold: 3, earnedAt }` u `stats:update`. Bez ičega o protivnicima.
- **Klijent**: `listenStatsUpdates` odmah upisuje `{achievementId: matchId, game, earnedAt}` u `localStorage` `kartaonica:streak3` (najnoviji niz).
- **A · kraj partije**: ispod reda statistike jedno sporedno dugme „Izazovi prijatelje" (`StreakChallenge`). Dugmad ekrana se ne mijenjaju; nema prozora.
- **B · početna**: `StreakBanner` u `resumeSlot` (prednost ima „Vrati se za sto", pa niz, pa web traka aplikacije); 24 h od pobjede; X zatvara.
- **Dijeljenje** (`shareStreak`): `shared` i `copied` gase traku; `cancelled` ne.
- **Link**: `{web}/igre/<igra>?utm_source=share&utm_medium=streak&utm_campaign=streak3&utm_content=<post_match|home>&utm_term=<share_id>`. `share_id` je 8 nasumičnih heks znakova po dijeljenju. Nikad `uid`, `matchId` ni soba. Link ne ističe.
- **Tekst**: „Tri pobjede zaredom u {Raubu} na Kartaonici! Možeš li i ti? 🃏 {link}".
- **Isključenje**: `STREAK_SHARE_PERCENT=0` → nema `milestone` → nema ničega novog na ekranu. Već upisane trake same ističu za 24 h.

## 4. Događaji

| Događaj | Strana | Kad | Parametri |
|---|---|---|---|
| `winning_streak_achieved` | server | jednom po nizu, obje grupe | `achievement_id`, `game`, `mode`, `players`, `vs_humans`, `arm`, `platform?` |
| `streak_achievement_viewed` | klijent | ponuda vidljiva (jednom po nizu i mjestu) | `achievement_id`, `game`, `touchpoint` |
| `streak_share_initiated` | klijent | dodir | + `share_id` |
| `streak_share_completed` | klijent | meni zatvoren | + `outcome` (`shared` / `copied` / `cancelled`) |
| `streak_banner_dismissed` | klijent | X na traci | `achievement_id`, `game` |

## 5. Mjerenje

- **Posjeta linku**: `$pageview` sa `utm_campaign = streak3` (pregled linka u Viberu ne izvršava JS, pa se ne broji).
- **Nov igrač**: osoba sa `first_open` i `$initial_utm_campaign = streak3`. Postojeći igrač i pošiljalac nemaju novi `first_open`.
- **Aktiviran**: 2 `match_started` u 24 h od `first_open` (PMF_PLAN); sekundarno prvi `match_ended` sa `end_reason = completed`.
- **Veza sa pošiljaocem**: `utm_term` = `streak_share_initiated.share_id`.
- **Lijevak**: igrači sa nizom (treatment) → vidjeli → dodirnuli → predali → posjetioci → novi → aktivirani; po igri, platformi i mjestu (mjesta se porede samo opisno).
- **Zaštita** (treatment naspram holdout): „Igraj ponovo" poslije partije sa nizom, partije po igraču za 7 dana, IN-01 po igraču, Sentry; `count(winning_streak_achieved) = uniq(achievement_id)`.
- Prag uspjeha tek poslije osnovice iz prve dvije sedmice.

## 6. Izdanje

1. Server na deploy (produkcija bez varijable = isključeno). Payload ima samo opciono polje.
2. Web na `main` (staging, 100 %). Provjera: tri pobjede u brzoj igri → dugme samo na trećoj; odustani → traka ostaje; podijeli → traka nestaje; 4. pobjeda bez dugmeta; početna poslije „Napusti" i poslije oglasa (staging APK).
3. Primalac: čist profil pregledača → `/igre/<igra>` sa utm → „Igraj".
4. Produkcija: `STREAK_SHARE_PERCENT=80` na Railwayu, pa web (`--ff-only`). Aplikacija sa `versionCode 23`.
5. Čitanje poslije 3–4 sedmice. Povlačenje: `STREAK_SHARE_PERCENT=0`.

## 7. PRD kriteriji → pokriće

| AC | Pokriće |
|---|---|
| 01, 02, 03, 06, 07 | `apps/server/src/streakShare.test.ts` (nizovi kroz `applyOutcome`, odvojene igre) |
| 04 | postojeći upis u Firestore (F0) |
| 05 | `exists:false` + `onRecorded`; test ponovljene dostave |
| 08, 19 | `StreakChallenge` u `MatchStatsRow`: jedno dugme, bez prozora |
| 09 | IN-01 tek poslije završnog ekrana (`maybeAdAfterMatch`) |
| 10, 11, 12 | `apps/web/lib/streakShare.test.ts` (24 h, X, predato, odustajanje) |
| 13 | isti test: igra, „Tri pobjede zaredom", „Možeš li i ti?", link sa utm |
| 14, 20 | link vodi u postojeći vodič i brzu igru; stanja izazova nema |
| 15, 16 | `first_open` jednom po guest ID-u + `$initial_utm_*` (§5) |
| 17 | `matchOutcomes` (tim, napuštanje, prekid bez upisa) |
| 18 | `readStreakSharePercent` testovi; povlačenje kroz varijablu |
| 21 | isti tok za svaki `uid`, bez veze sa pošiljaocem |

## 8. Otvoreno

- Konačan tekst i izgled (trake i dugmeta) — zaseban zadatak prije 100 %.
- Bela lako daje niz (35 % igrača) — prihvaćeno za MVP, čita se po igri.
- Propušten `stats:update` (veza pukla na kraju) = bez ponude za taj niz; mjerljivo kao „zarađen, nikad viđen".

# Prijedlog: Ruka sedmice

> **Status: prijedlog, nije odlučeno (30.11.2026). Vlasnik nije siguran da li ovo želi.**
> Ne graditi i ne upisivati kao hipotezu ili zadatak bez izričite odluke vlasnika.
> Nastalo iz brainstorminga 29–30.11.2026. o pitanju „Zašto bi se neko vratio 30. dan?".
> Skica (5 ekrana, privatna): https://claude.ai/artifact/YQtkownsnj8uPiJr9Eh2Tu. Prikaz nije provjeren okom ni na uređaju.

## Problem

Zašto bi čovjek koji već igra skoro svaki dan stao u prvih mjesec dana? Vlasnik je od pet mogućih razloga izabrao tri (procjena, ne nalaz):

- **Z, zasićenje:** sve partije su iste.
- **P, prazno:** ništa se ne skuplja i nema cilja.
- **R, rutina pukne:** par dana pauze i čovjek se ne vrati.

Nisu izabrani V (nema šta da nauči) i N (niko ga ne čeka).

## Šta kažu podaci

PostHog, produkcija, čitano 29.11.2026. bez vlasnikovog S10e. Rupa od 28.11. (19:16–22:18) ostaje. Web i Android su zajedno.

- Od 964 igrača sa prvim mečom prije 27.11. (a aktivnih od 22.11.), **129 (13 %)** je igralo 5+ dana od 22.11., oko 5 partija po aktivnom danu. 88 od 129 igra bar 80 % partija u jednoj igri.
- Gruba računica: za D30 ≥ 6 % oko dvije trećine te grupe treba da i dalje igra poslije mjesec dana.
- Povratak poslije pauze, igrači sa bar tri aktivna dana od 1.11., do 29.11.: propušten bar 1 dan 21/32, 2 dana 12/23, 3 dana 8/19, 5 dana 4/15. Broje se pauze, ne ljudi.
- Prestali (34 igrača sa 3+ dana, prvi meč do 23.11., bez partije poslije 25.11.) nisu dugo slabili: prosječno 3,1 partija prvog dana, 4,1 pretposljednjeg i 2,1 zadnjeg. Nikad dvije igre istog dana: 16/34, naspram 21/106 kod onih koji igraju (ali ti imaju i više dana).

**Čitanje:** R ima najviše podrške, Z je samo naslućen, a P se iz ovoga ne vidi. Uzorci su mali i nijedan podatak ne dokazuje uzrok.

## Prijedlog

Sedmica od ponedjeljka do nedjelje u ponoć. Igrač skuplja ruku: svaka meta je karta okrenuta poleđinom, i okrene se kad je ispuni.

| Karta | Meta (brojevi su procjena) |
|---|---|
| J | Odigraj 10 partija |
| Q | Pobijedi 4 puta |
| K | Igraj 3 dana, ne moraju biti zaredom |
| A (dodatak) | Izazov koji se mijenja svake sedmice, npr. „Pobijedi u Beli" |

Bez nagrada, bez žetona i bez promjene pravila igre. Nije niz dana: niz pukne baš kad izgubimo čovjeka, a sedmica preživi pauzu.

### Ekrani

1. **Početna:** red iznad igara, „Još 4 partije i 2 pobjede do nedjelje".
2. **Kraj partije:** „Još jedna pobjeda okreće damu", iznad „Igraj ponovo". Najvažniji ekran, jer ga vide i igrači bez dozvole za obavještenja (dozvolu je u A/B testu dalo 9–17 %, n < 100 po grupi).
3. **Dodir na ruku:** mete, stanje i as.
4. **Povratak poslije pauze:** red naraste u karticu „Tvoja ruka te čeka" i kaže koliko fali, a ne šta je izgubljeno.
5. **Ruka je puna:** nova se dijeli u ponedjeljak.

Nov igrač ruku vidi tek poslije prve završene partije.

## Zašto možda ne

- **Opuštanje postaje posao.** Ko igra pet partija uz kafu možda ne želi zadatak.
- **Brojevi ne odgovaraju redovnima.** Sa oko 5 partija dnevno J i vjerovatno Q otvore za dva-tri dana, pa ostatak sedmice nema cilja. Mete bi trebalo da zavise od igrača.
- **As slabo rješava zasićenje.** Druga igra nije novo u istoj, i igrač Rauba može to doživjeti kao tjeranje.
- **Početna postaje gušća,** a nov igrač je jedan dodir od stola.
- **Igrači su tražili ligu, chat i prijatelje, a ne ovo.** Ovo je rješenje bez drugih ljudi.
- **P nije dokazan,** pa cilj možda ne vuče.

## Ako se ikad odluči

- **Ne prije 3.12.2026.**, da ne kvari H1, i uz provjeru 360×640.
- **Prvo tri karte, bez asa** (preporuka Claude-a).
- A/B 50/50, novi Android igrači. Predloženi prag: aktivni dani u 14 dana **+15 %**; oboreno: bez razlike.
- Za poređenje, D14 sa 15 na 20 % traži oko 900 igrača po grupi.
- Tada dobija broj u `docs/HIPOTEZE.md` (sada ga nema). Statistika po igri (F0, od 28.11.) daje partije i pobjede po nalogu; da li pokriva i zbir po sedmici i dane nije provjereno.

## Otvorena pitanja za vlasnika

1. Da li ovo uopšte želimo?
2. „Ruka" ili obična traka?
3. As u prvoj verziji ili kasnije?
4. Da li mete zavise od toga koliko igrač već igra?
5. Kako se ovo slaže sa Ligom (`SPEC_RANG.md`): prije nje, umjesto nje ili zajedno?

## Razmotreno i ostavljeno po strani

- **Ista podjela za sve svaki dan** (kao Wordle): razlog za danas i sadržaj za Viber.
- **Rival:** uporedni rezultat sa pravim igračem, bez sjedenja uživo.
- **Majstorski sto** i **karta karijere** (kafane koje se otključavaju).
- **Android widget** sa stanjem sedmice: samo ako sedmica radi.
- **Niz dana (streak):** odbačen, kažnjava pauzu.

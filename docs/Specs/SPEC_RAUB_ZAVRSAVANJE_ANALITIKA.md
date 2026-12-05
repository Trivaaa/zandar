# Raub — završavanje partije i dijagnostička analitika

Datum: 3.12.2026. Status: analitički dio implementiran za staging 3.12.2026. UX prijedlozi nisu implementirani. Produkcijska dostupnost: još nije objavljeno. Detalji i QA u §13.

## 1. Polazište i odluka korisnika

- Standard ostaje 21 bod. Korisnik je probao 11 bodova i dobio žalbe igrača; univerzalno skraćivanje nije preporuka.
- 11 bodova ostaje lični izbor uz jasno objašnjenje. Ista pravila poteza i bodovanja; kraći put do nule, manje prostora za preokret. Ne obećavati određeni broj minuta niti upola kraće trajanje.
- Izbor 11/21 već postoji u postavkama Rauba i pamti se lokalno po igri (`quickPlayPrefs.ts`, `GameSettingsSheet.tsx`). Poboljšava se dostupnost i objašnjenje, ne uvodi novi format.
- Ovo je odvojena specifikacija. Ne prepisuje istorijske zaključke u PMF_PLAN.md niti proglašava postojeću H6 odobrenom za implementaciju. Njen prijedlog automatski kraće prve partije treba preispitati u svjetlu ovog feedbacka.

## 2. Podloga iz analize 3.12.2026.

PostHog, projekat 185900. Počeci 30.11–2.12. u Europe/Sarajevo, završeci provjereni i 3.12. Uklonjeni označeni testeri i vlasnikov uređaj prema analytics.md. Jedinica: jedinstveni par osoba–match_id, ne sirov broj događaja. Brojevi su eksplorativni, ne dokaz uzroka.

| Pokazatelj | Android | Web |
|---|---:|---:|
| Započeta učešća u Raub partiji | 2.247 | 369 |
| Nedvosmisleno završena | 1.529 (68,0%) | 224 (60,7%) |
| Napuštena | 718 | 141 |
| Konfliktni završni ishodi | 0 | 4 |
| Prekidi označeni stalled | 219 (9,7% početaka) | 49 (13,3%) |
| Medijan trajanja završenih | 18,9 min | 19,9 min |
| P90 trajanja završenih | 31,4 min | 28,9 min |

Stalled nije dokaz da je igrač zbunjen dugmetom. Dug interval do kraja nije aktivno vrijeme igranja. Trajanje završenih partija ne opisuje ljude koji su ranije otišli. Nedostatak klijentskog događaja nije dokaz odlaska u pozadinu.

Lokalni main pri analizi: fcf429b (28.11); pregledana lokalna referenca origin/production: a0c9b09 (1.12). Produkcijska referenca već sadrži brže botove i automatsku sljedeću ruku za 2+ čovjeka nakon 30 s. Ne vraćati stare probleme na backlog i ne implementirati na zastarjeloj grani bez poređenja.

## 3. Preporuka za proizvod, po prioritetu

### P1 — jasno nastavljanje između ruku

Prva intervencija: unaprijediti postojeći pregled ruke, bez promjene pravila ili tajmera.

- Naslov: „Ruka je završena”. Ruka i partija moraju biti jasno različite.
- Lični rezultat: npr. „Uzeo/la si 2 štiha” preformulisati rodno neutralno u „Tvoji štihovi: 2”, uz „Bodovi: 15 → 13”. Objasniti kaznu/refu kad je primijenjena.
- Glavno dugme „Sljedeća ruka” stalno vidljivo iznad donje sigurne zone, bez skrolovanja. Detaljna tabela je sekundarna akcija.
- Pored bodova može stajati „Cilj: 0”. Ne prikazivati procenat završetka ili obećanje „još 3 minute”: bodovi mogu ponovo rasti.
- Ako je solo igrač ostao na vidljivom rezultatu bez interakcije 15 s, jednom nenametljivo istaći dugme tekstom „Za nastavak dodirni Sljedeća ruka”. Vrijednost 15 s je početni prijedlog za test, ne utvrđena granica zbunjenosti. Bez ponovljenih upozorenja, vibriranja ili kažnjavanja.
- Pri povratku iz pozadine pokazati trenutno stanje i dostupni nastavak. Ne nuditi nastavak partije koju je server već završio. Postojeće vraćanje na aktivni sto nije isto što i trajno sačuvana partija.
- Za više ljudi zadržati postojeći serverski automatski nastavak; jasno prikazati odbrojavanje i ko može pokrenuti ranije. Ne dodavati drugu konkurentnu klijentsku logiku.

### P1 — vidljiv i razumljiv izbor trajanja

Uz postojeći ulaz u Raub prikazati malu izmjenjivu oznaku „Standardna · 21 bod · Promijeni”. Otvara postojeće postavke, bez obaveznog dodatnog koraka svaki put.

| Izbor | Predloženi tekst |
|---|---|
| Standardna · 21 bod | „Uobičajena partija Rauba, s više prostora za preokret.” |
| Kraća · 11 bodova | „Ista pravila, kraći put do nule. Obično traje kraće, ali imaš manje prostora da nadoknadiš lošu ruku.” |

Zajednički tekst: „Izbor pamtimo na ovom uređaju. Važi za nove partije.” Ne obećavati sinhronizaciju naloga koju lokalno čuvanje ne pruža. Sačuvati postojeći izbor, ne resetovati 11 na 21. Na privatnom stolu postavka je zajednička: bira je kreator, svi je vide prije početka. Bez promjene cilja usred meča; ne spajati u brzoj igri igrače s različitim izabranim ciljem.

### P2 — automatski nastavak solo igre samo kao odvojeni test

Tek ako P1 i podaci pokažu da ljudi ostaju na rezultatu i žele nastaviti: ponuditi opcioni „Automatski nastavljaj ruke”, podrazumijevano isključeno. Ne uključivati ga prećutno postojećim igračima.

Predloženo ponašanje za prototip: 8 s vidljivog pregleda, dugme „Nastavi odmah” i „Zaustavi”. Otvaranje detaljne tabele/pravila zaustavlja odbrojavanje. Pozadina, prekid veze ili nepoznato stanje prisutnosti ne smiju pokrenuti novu solo ruku; povratak traži eksplicitan nastavak. Ovo traži serversku provjeru zastarjelih zahtjeva i prisutnosti, a nije samo lokalni timer. Broj 8 s je hipoteza za probu.

Automatska ruka nije nova partija i ne smije povećavati metriku aktivacije. Manje stalled uz više automatskih poteza bez korisnika nije poboljšanje.

### P3 — pauziranje solo partije i nastavak kasnije

Potencijalno bolje odgovara prirodno dugoj igri od daljnjeg skraćivanja. Posebna funkcionalnost, ne obećanje postojećeg sistema. Potrebni su trajno čuvanje stanja, pravila isteka, povratak na isti meč i usklađivanje statistike. Početni opseg samo jedan čovjek s automatskim protivnicima; pauziranje ne smije zadržavati druge ljude. Nije dio minimalne analitičke implementacije.

## 4. Pitanja na koja analitika treba odgovoriti

1. Je li igrač vidio rezultat ruke, koliko dugo i je li pokušao nastaviti?
2. Je li nastavak prihvaćen na serveru? Je li nova ruka stigla klijentu?
3. Odlaze li ljudi tokom ruke ili između ruku; nakon koliko ruku, kazne ili refe?
4. Koliki dio ukupnog trajanja čine odluke, animacije, pregled rezultata i pauze?
5. Koji je stvarni cilj konkretnog meča: 11 ili 21? Odakle dolazi izbor?
6. Raste li aktivno završavanje, bez rasta prepuštanja poteza serveru i pada povratka?

## 5. Zajednički ugovor događaja

Svi novi događaji ove specifikacije nose `game: raub`, `analytics_schema_version: 2`, `match_id`, `room_id`, `platform` kad je poznata, `app_version`/`server_version` prema izvoru i `source: client|server`. Serverski događaji koriste isti postojeći identitet čovjeka kao match_started. Ne slati događaje u ime botova. Polja koja server ne zna ostaju null/izostavljena, ne podrazumijevati web ili 21.

Ruka se identifikuje pomoću `hand_no = dealNo`, uključujući refu. Jedinstveni `hand_id = match_id + ':' + hand_no`. Naziv `hands_played` ostaje kompatibilan sa sadašnjim značenjem; dodati odvojene brojače odigranih i poništenih ruku.

Server mjeri svoje trajanje svojim satom; klijent trajanje vidljivosti monotoničkim satom. Ne oduzimati klijentski timestamp od serverskog za latenciju. Svaki događaj dobija stabilni `event_id`; ponovni transport koristi isti ID. Prilagoditi ga SDK mehanizmu deduplikacije nakon provjere podrške; ne pretpostaviti da sam custom property uklanja duplikate u PostHogu.

## 6. Proširenja postojećih događaja — P0 za analitiku

### match_started (server)

Dodati `start_score` (stvarni cilj iz stanja), `rules_version` (identifikator skupa pravila), `pace_version` (tempo botova/animacija), `continuation_policy` (`manual_solo|auto_multihuman|opt_in_solo`) i `experiment_id`/`variant` samo kad postoji eksperiment. Postojeći `human_count`, `bot_count`, `mode`, `player_count` ostaju.

`start_score_source: default|saved_preference|explicit_selection|private_host|unknown` dolazi iz validiranog zahtjeva, dok server sam potvrđuje score. Stari klijent daje unknown, ne default. Ovo polje nije dokaz da je korisnik vidio objašnjenje.

### match_ended (server)

Zadržati `end_reason: completed|abandoned` i postojeće per-player kriterije (left/AFK). Dodati:

| Polje | Značenje |
|---|---|
| start_score, rules_version, pace_version | Isti snapshot kao na početku |
| end_trigger | `target_reached|explicit_leave|disconnect_expired|next_hand_idle|sweeper|internal_error|unknown`; tehnički okidač, ne pretpostavljena motivacija |
| last_phase, last_step, last_hand_no | Stanje prije završavanja |
| completed_hands, void_hands | Štihovima završene ruke / poništene refe |
| hand_review_wait_ms | Ukupno serversko čekanje između ruku |
| interrupted_ms | Ukupno vrijeme pauze zbog prekida, ako se može pouzdano mjeriti |
| manual_moves, auto_moves | Postojeći brojači, sačuvani kroz restart |
| timing_complete | false ako je mjerenje dijela trajanja izgubljeno pri restartu/staro stanje |

`end_trigger` opisuje završetak stola ili lični izlazak; `end_reason` opisuje ishod čovjeka. Npr. target_reached uz abandoned i afk=true je legitimno. Ne proizvoditi međusobno isključive kategorije od zastavica koje mogu koegzistirati.

### Postojeće postavke i zahtjev za igru

- Proširiti `game_settings_opened.from` i `game_setting_changed` poljem `from` za stvarne nove ulaze (`profile|home_raub|match_end`). Ne slati novi duplikat istog događaja.
- `game_setting_changed` za start_score nosi `previous_value`, `value`, `copy_version`; šalje se samo za stvarnu promjenu. Otvaranje i zatvaranje lista nije izbor.
- `play_requested` dopuniti jedinstvenim `play_request_id`; server ga prenosi u odgovarajući per-player `match_started` kada je dostupan. Ne spajati zahtjeve i početke samo preko vremenske blizine. Private join i stari klijenti mogu imati nepoznatu vezu.

## 7. Novi događaji — minimalna dijagnostika

| Događaj / izvor | Tačan trenutak | Ključna polja i deduplikacija |
|---|---|---|
| `raub_hand_ended` / server | Svaki završetak ruke, uključujući refu i posljednju ruku meča | Jednom po čovjeku i hand_id. `hand_outcome: played|refa`, `scenario`, `multiplier`, `pending_refas`, `tricks_taken`, `required_tricks`, `was_declarer`, `participated`, `score_before`, `score_after`, `score_delta`, `hand_duration_ms`, `manual_moves`, `auto_moves`, `auto_moves_by_step`, `timing_complete`, `match_finished`. Dedupe ključ: event+match+hand+player. |
| `raub_hand_review` / client | Sažetak stvarno postane vidljiv nakon animacije, te završetak svakog intervala vidljivosti | `action: shown|hidden`, `view_id`, `segment_id`, `hand_no`, `state_version`, `is_host`, `next_action: manual|countdown|waiting`, `visible_ms` na hidden, `hide_reason: continue|background|details|navigation|disconnect|other`. Novi foreground je novi segment. Ne šalje se za završni ekran partije. |
| `raub_continue_requested` / client | Dodir glavnog dugmeta za sljedeću ruku | `action_id`, `hand_no`, `review_visible_ms`, `method: manual|opt_in_auto`, `state_version`. Isti action_id pri mrežnom retryju. Opt_in_auto tek ako funkcionalnost postoji. |
| `raub_hand_started` / server | Server uspješno započne svaku ruku | Jednom po čovjeku i novom hand_id. `previous_hand_no`, `trigger: match_start|host_click|multihuman_timeout|solo_opt_in`, `review_wait_ms`, `action_id` ako je nastavak došao od klijenta. Ne pripisivati gostu hostov action_id kao da je gost kliknuo. |
| `raub_continue_result` / client | ACK/timeout za zahtjev; zatim prvo stanje nove ruke ako stigne | `action_id`, `stage: ack|state_received`, `status: accepted|rejected|timeout`, `error_code` iz kontrolisane liste, `elapsed_ms` od klika na istom klijentu. Dedupe action_id+stage. `state_received` veže se za očekivanu novu ruku, ne bilo koji broadcast. |
| `raub_presence_changed` / client | Samo promjena stanja aplikacije/veze dok je Raub sto otvoren | `visibility: foreground|background|unknown`, `connection: connected|disconnected|unknown`, `hand_no`, `phase`, `step`, `last_state_version`. Početni snapshot i stvarni prelazi; bez heartbeat-a i događaja po sekundi. |

Na kraju ruke agregirati poteze po fazi; ne uvoditi događaj za svaki klik ili svaku kartu. Hand_duration_ms obuhvata serversko trajanje te ruke; odvojeno voditi pauze i najaviti nepotpun tajming. Ne nazivati ga aktivnim vremenom čovjeka.

Klijentski background/unload događaji nisu garantovani na gašenju aplikacije. Zato shown bez hidden daje nepotpun interval, a ne beskonačnu vidljivost. U izvještaju prikazati pokrivenost i unknown; ne dijeliti sve stalled slučajeve prisilno na samo dvije grupe.

Kada se uvede podsjetnik iz P1, dodati jedan `raub_continue_hint_shown` po hand_id i view_id. Kada se uvede izbor solo-auto, njegovu promjenu bilježiti kroz prošireni postojeći `game_setting_changed`, bez novih događaja prije implementacije.

## 8. Kvalitet podataka i idempotentnost

1. Provjeriti uzrok postojećih duplih start/end događaja i konfliktnih ishoda. Ne pretpostaviti da je uzrok SDK retry; mogući su restart, dvije putanje završavanja, identiteti ili ponovna upotreba ID-a.
2. Match ID mora biti jedinstven za svaku novu partiju; nova ruka zadržava isti ID, revanš dobija novi. Kanonski ishod po čovjeku mora biti jedan i stabilan.
3. Idempotentnost mora preživjeti restart i hidrataciju sobe. Provjeriti trajni guard/outbox ili postojeći ekvivalent; ne oslanjati se samo na memorijski Set.
4. Analitički model deduplikuje po event_id, zatim validira par osoba–match_id. Konfliktni ishodi idu u zasebnu kategoriju, ne bira se prećutno povoljniji ili posljednji.
5. Novi parametri stanja opcioni su za stare snapshotove/klijente. Nedostajuća istorijska polja ne popunjavati iz današnjih preferencija.
6. Ne slati karte u ruci, protivničke karte, ime, e-mail ili tekst greške. Za proizvodnu dijagnostiku dovoljni su bodovi, faze, brojevi i kontrolisani kodovi.
7. Produkcijski gate ostaje fail-closed. Lokalni testovi i staging ne smiju slati događaje u produkcijski PostHog.

## 9. Izvještaji i definicije

Sve segmentirati po platformi, start_score, solo/više ljudi, mode, novim/povratnim igračima i verziji instrumentacije. Za kohorte navesti izvor akvizicije gdje postoji. Za procjenu novog igrača koristiti definiciju iz PMF plana, ne odsustvo događaja u proizvoljno kratkom prozoru.

| Izvještaj | Definicija |
|---|---|
| Aktivno završavanje partije | Jedinstvena učešća sa completed po sadašnjem AFK/left pravilu / jedinstveni počeci iz iste kohorte početaka. Konfliktne i nezavršene prikazati posebno. |
| Pouzdanost nastavka | Klijentski zahtjev → serverski početak sljedeće ruke → primljeno stanje, povezano action_id i osobom. P50/P90 klik→stanje samo klijentskim satom. Automatske serverske nastavke prikazati odvojeno. |
| Pregled ruke → nastavak | Vidljivi pregledi sa narednom započetom rukom / svi podobni vidljivi pregledi; isključiti posljednju ruku meča. Posebno hostovi, gosti i auto. |
| Gubitak između ruku | Stalled učešća / počeci; zatim prethodno potvrđen foreground, background, disconnect ili unknown. To su opaženi signali, ne sigurni uzroci. |
| Gdje se odustaje | Raspodjela end_trigger i last_step po broju ruke, promjeni bodova, refi i trajanju. Bez pretpostavke da kazna uzrokuje odlazak samo zato što mu prethodi. |
| Tempo | Trajanje meča, ruke i čekanja odvojeno; P50/P90; posebno završeni i napušteni. Ne uključivati nepotpuno mjerenje bez oznake. |
| Izbor 11/21 | Otvaranje postavki → stvarna promjena → sljedeći povezani meč; završavanje i povratak po izabranom cilju. Samoizbor nije A/B dokaz. |
| Kvalitet | Duplicirani eventi, konfliktni ishodi, missing end, orphan end, pokrivenost start_score i klijentskih događaja po verziji. |

Za dnevno čitanje koristiti početke do kraja prethodnog punog dana i dati najmanje 24 h za završetke; kasne događaje naknadno povezati. Nezavršene poslije prozora prikazati kao missing/ongoing, nikad automatski kao completed ili abandoned. Ne uparivati samo zbir događaja u istom danu.

Aktivacija ostaje dvije različite dobrovoljno započete partije unutar 24 h prema PMF_PLAN.md. Automatska sljedeća ruka nije partija. D7 povratak čitati tačno sedmi dan u Europe/Sarajevo, odvojeno povratak u proizvod i u Raub.

## 10. Redoslijed implementacije i odluke nakon mjerenja

1. P0 analitika: potvrditi identitete/duplikate, obogatiti match događaje i dodati minimalnu dijagnostiku ruke/nastavka/prisutnosti. Bez izmjene iskustva igre. Zabilježiti datum produkcije i verzije aplikacije.
2. Posmatrati najmanje sedam punih dana sa novim mjerenjem; provjeriti pokrivenost. Za odluke zasnovane na klijentu analizirati podržane verzije i navesti koliki dio baze izostaje.
3. Prvi UX test: jasnoća pregleda ruke i nastavka. Ne mijenjati istovremeno tempo botova i bodove.
4. Odvojeno: vidljiviji izbor 11/21 sa objašnjenjem, bez promjene postojećeg cilja. Ako se A/B testira dostupnost objašnjenja, randomizovati po korisniku, ne po svakoj partiji. Analizirati sve dodijeljene korisnike, ne samo one koji izaberu 11.
5. Solo-auto tek nakon dokaza o vidljivom čekanju; trajno pauziranje je zaseban veći projekat.

Primarni uspjeh: više aktivno završenih partija. Zaštite: ne raste udio automatskih poteza, ne pada druga dobrovoljna partija, povratak 48–96 h i D7. Za nastavak pratiti i prikaz rezultata, pokušaj, ACK i stanje kako se vizualni problem ne bi zamijenio mrežnim.

Prije eksperimenta zaključati minimalni vrijedan pomak i potreban uzorak na nivou korisnika. Predloženi poslovni cilj +5 procentnih poena aktivnog završavanja nije unaprijed dokazani prag. Sto mečeva nije dovoljno za uvjerljivu presudu o maloj razlici, posebno kad iste osobe igraju mnogo mečeva. Samo poboljšanje completiona uz lošiji povratak nije prolaz.

## 11. Mjesta implementacije i acceptance

- `packages/shared-types/src/index.ts`: ugovor AnalyticsEvents i opcioni novi parametri.
- `apps/server/src/analytics.ts`: snapshot stvarnih pravila i jedinstven završni ishod.
- `apps/server/src/raub/table.ts`: hookovi završetka/početka ruke, nastavak, faza i okidač prekida.
- `apps/server/src/afk.ts`: sačuvati postojeću definiciju aktivnog završetka.
- `apps/web/components/raub/RaubScreen.tsx`, `RaubParts.tsx`: stvarna vidljivost sažetka nakon animacija, klik, ACK i primljeno stanje.
- `apps/web/components/profile/GameSettingsSheet.tsx`, `apps/web/lib/quickPlayPrefs.ts`, `apps/web/lib/api.ts`: izvor izbora, vidljivo objašnjenje i request ID.
- `docs/analytics.md`: ažurirati tek uz implementaciju i stvaran datum dostupnosti događaja; ovaj prijedlog nije tvrdnja da ih već prikupljamo.

Acceptance prije objave:

- [ ] Jedan start/end po čovjeku i meču, i nakon retryja, restarta, izlaska, reconnecta i revanša; bez konflikta completed/abandoned.
- [ ] Refa i posljednja ruka šalju tačno jedan hand_ended; posljednja ruka ne ulazi u denominator nastavka.
- [ ] Host, gost, solo i automatski nastavak imaju ispravno pripisivanje; nema događaja u ime botova.
- [ ] Klik prihvaćen bez dostavljenog stanja razlikuje se od odbijenog klika i od nepostojanja klika.
- [ ] Vidljivost ne uključuje animaciju koja još skriva rezultat, pozadinu ni otvorenu detaljnu tabelu. Gašenje bez hidden ostaje incomplete.
- [ ] Stare aplikacije i snapshotovi rade; nedostajući podaci su unknown, ne izmišljene vrijednosti.
- [ ] Stvarni start_score iz stanja je 11/21, bez zaključivanja iz sadašnje preference osobe.
- [ ] Nema događaja po sekundi, sirovih karata, ličnih podataka ni produkcijskog slanja iz lokalnih testova.
- [ ] Ponovni rendering i reconnect ne dupliraju isti segment/događaj. Budžet događaja izmjeriti za jednu tipičnu partiju prije šire objave.

## 12. Izvori

- Analiza u ovom chatu, 3.12.2026, read-only upiti u [PostHogu](https://eu.posthog.com/project/185900).
- [Analitika](../analytics.md), [PMF plan](../PMF_PLAN.md), [hipoteze H1/H6](../HIPOTEZE.md).
- [Pravila Rauba](../raub-spec.md), postojeća implementacija postavki, Raub stola i događaja.
- Novi UX tekstovi, tajmeri za podsjetnik/solo-auto i ugovori novih događaja iznad su prijedlozi, ne potvrđene funkcionalnosti.


## 13. Implementacija analitike — staging, 3.12.2026.

Opseg: samo analitika, bez promjene pravila, početnih bodova, tempa, teksta objašnjenja, podsjetnika ili solo-auto opcije. Staging web/server idu preko main; production grana i produkcijski servisi nisu dio objave. Postojeći APK ne dobija novi klijentski kod web deployem; za mobilno mjerenje potreban je novi zasebni staging APK.

### Ugovor i implementirani događaji

Izvor tipova je packages/shared-types/src/raubAnalytics.ts. Serverski observer u apps/server/src/raub/telemetry.ts čuva JSON metapodatke u room snapshotu, nikad u javnom room payloadu. Klijentski observer u apps/web/lib/raubTelemetry.ts prati vidljivost nakon animacije, dok React hook dodaje browser i native app lifecycle.

- match_started / match_ended: stvarni start_score, validirani izvor izbora, rules_version=raub-38 i pace_version=raub-39 za nove partije, continuation_policy, schema 2, event_id i izvor server. Verzije označavaju postojeća pravila i tempo, ne novi eksperiment. Stari snapshot ima unknown.
- play_request_id povezuje novi quick-play/private-create zahtjev sa početkom; ne kopira se na revanš. Private join i stari klijenti mogu ostati bez veze. Izvor preference je deklaracija klijenta; stvarne bodove određuje server.
- match_ended dodatno: end_trigger, posljednja faza/korak/ruka, broj odigranih ruku i refa, trajanje pregleda i pauza kada je timing_complete=true. Dodatni okidači su vote_end i no_humans. Postojeći end_reason i AFK kriterij ostaju.
- raub_hand_started / raub_hand_ended: samo ljudi s guestId-om i sjedištem, jednom po ruci/osobi; refa je hand_outcome=refa, participated=null. Potezi se agregiraju bez događaja po karti. Nema tuđih karata, imena ili sirovog teksta greške.
- raub_hand_review: shown/hidden po vidljivom segmentu. Ponovni foreground otvara novi view_id/segment_id. Otvorena tabela, pravila, meni i prekid veze zatvaraju segment. Nepotpuni interval bez hidden nije nula niti beskonačnost.
- raub_continue_requested / result: action_id ide uz postojeći game:nextHand; legacy prazni payload radi. Server echo dobija samo inicijator, za tačno sljedeću ruku. Ponovni isti zahtjev je idempotentan; druga ruka/stanje odbija se kao stale. ACK i state_received su odvojeni; analitički timeout od 10 s ne prekida socket zahtjev niti igru. Kasno stanje se može evidentirati nakon timeouta; kasni ACK ne šalje drugi ACK rezultat.
- raub_presence_changed: početni snapshot i promjena veze/foregrounda, bez heartbeata.
- game_setting_changed: previous_value, from=profile i copy_version=raub-settings-existing-v1 za postojeći Raub UI. Novi tekst objašnjenja nije prikazan niti se njegova izloženost tvrdi.

### Staging QA bez produkcijskih događaja

Gate ostaje APP_ENV=production na serveru i NEXT_PUBLIC_APP_ENV=production na webu. Staging NE šalje PostHogu; zbog toga novi događaji još nisu dostupni za zaključke o stvarnim igračima. Ne mijenjati gate radi testiranja.

U staging browser konzoli, prije igranja:

```js
window.addEventListener('kartaonica:analytics', e => console.log(e.detail));
```

To je prolazni lokalni DOM događaj, bez trajnog spremanja. Server lokalno ili na staging servisu može koristiti RAUB_ANALYTICS_DEBUG=1 uz APP_ENV=staging; ispisuje [raub-analytics] event/properties bez distinctId-a. Flag nije potreban za igru i ovom implementacijom nije automatski uključen u Railway konfiguraciji.

Provjeriti 11 i 21, host/gost, refu, završnu ruku, manualni/automatski nastavak, tab background, detalje, disconnect/reconnect, timeout i revanš. Mjeriti samo podržane verzije; web deploy ne dokazuje Android lifecycle na uređaju.

### Deduplikacija i granice pouzdanosti

Start/end/hand guards čuvaju se u snapshotu sobe; server koristi deterministički UUID (event/match/hand/player) i kao PostHog transport uuid i kao event_id. Klijent ima event_id, action_id i segment_id; izvještaj i dalje deduplikuje po njima. SDK mrežni retry koristi isti paket; novi klik je novi pokušaj.

Snapshot je postojeći odgođeni upis, a PostHog dostava je best-effort: ovo NIJE transakcijski outbox niti garancija exactly-once. Pad između upisa i slanja može izgubiti događaj; pad prije upisa može izazvati ponavljanje sa istim ID-em. Konflikte prijaviti posebno. Izvor četiri istorijska konfliktna web ishoda nije dokazan ovom izmjenom.

Poslije restarta timing_complete=false za tekuću partiju, ne izmišljaju se trajanja ruke/pauze. Match start vrijeme ostaje ako je sačuvano. Brojevi ručnih/auto poteza ostaju postojeći brojači u snapshotu. Server review_wait_ms je zidno čekanje između ruku (može uključiti pauzu), dok hand_review_wait_ms isključuje pauzu; nijedno nije aktivno ljudsko vrijeme.

Automatski testovi pokrivaju korelaciju sa state-before-ACK, pogrešan echo, timeout, segmentaciju vidljivosti, zaštitu od greške sinka, legacy podatke, JSON round-trip guarda, isključivanje botova, hidrataciju, revanš i ponovljeni nextHand. Ručna provjera na Android uređaju i PostHog ingest nisu označeni kao završeni.

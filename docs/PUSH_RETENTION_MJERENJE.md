# Push retention — mjerenje i naredni test

Datum: **4.12.2026.** Dopuna `Specs/SPEC_PUSH_V2.md` i `PMF_PLAN.md`.

## Status i opseg

- PostHog insight `en4fwTq1` na dashboardu Kartaonica KPI je ažuriran: oba koraka filtriraju `type=reminder`. Postojeći prikaz slanja/otvaranja po vrsti (`YFYr8QGK`) ostaje pregled ostalih obavještenja.
- Kod je pripremljen lokalno; server deploy i novi Android paket nisu objavljeni ovom izmjenom. Analitika otvaranja sa identifikatorima zahtijeva novi paket.
- Traženje dozvole, ritam slanja i postojeće grupe nisu promijenjeni. Test trenutka pitanja je naredni eksperiment, ne već pokrenuta funkcionalnost.

## 1. Šta mjerimo i zašto

Primarno pitanje: da li podsjetnici uzrokuju dodatni povratak igranju?

Primarna metrika: udio korisnika koji imaju `match_started` na Androidu u intervalu `(t0, t0 + 24h]`, gdje je `t0` prva kvalifikovana `reminder_eligible` prilika u periodu eksperimenta. Poređenje je treatment naspram holdout, uz broj ljudi u nazivniku, razliku procentnih poena i interval pouzdanosti.

Uključiti `capable=true`, `enabled=true`, `arm IN (treatment, holdout)` i istu `experiment_version`. Isključiti dokumentovane testere. U nazivnik idu SVI tako dodijeljeni korisnici, uključujući neuspjelo slanje i neotvorene poruke. Ne filtrirati treatment po `push_sent` niti `push_opened`. Jednom uključen korisnik ostaje u početnoj grupi. Višestruke prilike nisu nezavisni novi korisnici.

Uključiti samo korisnike sa punih 24h praćenja. Za broj aktivnih dana tokom narednih 7 dana zahtijevati punih 7 dana. Povratak bilo kada u narednih 7 dana nije klasični D7. PMF D7 ostaje igranje tačno sedmog lokalnog dana od `first_open`, po `Europe/Sarajevo`, prema PMF_PLAN-u.

PostHog person_id još nije garantovano isti kao nalog preko svih uređaja. Analitičko poređenje je zato po dostupnom identitetu; provjeriti višestruke identitete i suprotne grupe prije uzročne presude. Novi događaj evidentira opaženu grupu, ne mijenja postojeću randomizaciju. Verzija `reminders-v1` označava postojeću politiku, ne novi eksperiment niti ponovnu dodjelu.

Zaštitne metrike: aktivacija (dvije različite započete partije u prvih 24h), kasniji povratak, promjene dozvole i preklopke. Posljednje stanje opaža se samo kada aplikacija pošalje događaj; odsustvo novog stanja nije dokaz da korisnik nije ugasio dozvolu/deinstalirao aplikaciju.

Ne proglašavati pobjedu automatski na 100 korisnika po grupi. Potreban uzorak unaprijed odrediti prema početnoj stopi, minimalnom korisnom efektu i statističkoj snazi. Preporuka je zadržati 50/50 do odluke; postojeći automatski prag 100 → 10% kontrole ovim radom NIJE promijenjen.

## 2. Ugovor događaja

| Događaj | Kada | Značenje |
|---|---|---|
| `reminder_eligible` | Poslije odluke planera i upisa niza, prije FCM-a, za obje grupe | Prilika i tadašnja grupa; sadrži `capable` i `enabled` da se dry-run/stari paketi isključe |
| `reminder_would_send` | Planer ne šalje | Holdout, isključeno slanje ili nepodržan paket; sam naziv ne znači da je korisnik kontrola |
| `push_send_result` | FCM poziv završen ili odbijen | `sent`, `failed`, `unregistered`, `disabled`, `error`; bez sirovih grešaka i tokena |
| `push_sent` | Samo FCM rezultat `sent` | FCM prihvatio poruku, NE potvrđena isporuka telefonu |
| `push_opened` | Korisnik dodirne poruku | Novi klijent prenosi ID-eve iz payload-a; stari payload radi i bez njih |

Podsjetnici kroz cijeli lanac nose `notification_id`, `sequence_id`, `experiment_version`, `step`, `reason` i stvarni `game`. Serverski događaji nose i `arm`; za otvaranje grupu spojiti preko ID-a poruke. `notification_id` je hash niza i koraka; `sequence_id` je hash identiteta grupe uređaja i početka neaktivnosti. Stabilni su za isti niz kroz restart. Promjena naloga/grupisanja može promijeniti niz. Nijedan ID nije FCM token, push tajna ili sirovi uid.

Ostale serverske push poruke dobijaju jedinstveni UUID po pokušaju isporuke uređaju, prenesen na `push_send_result`, `push_sent` i payload. One nemaju retention niz ni arm. Poruke poslane izvan ovog servera, npr. ručne announcement kampanje, nisu obuhvaćene ovom instrumentacijom.

Nema garantovane isporuke analitike: stanje planera se upisuje prije događaja/slanja i postojeći postupak je at-most-once. Pad procesa u tom prozoru može ostaviti rupu. Nije uveden transakcijski outbox ni novi retry sistem.

## 3. Popravka igre

Ranije `scheduler.ts` nije dodavao `game` u analitičke props, pa je serverski omotač davao podrazumijevani `zandar` i podsjetnicima za druge igre. Sada se vrijednost iz odluke planera koristi za priliku, zadržavanje, ishod i uspješno slanje, jednako payload-u.

Historijski `push_sent.game` nije retroaktivno popravljen i ne smije se koristiti za poređenje igara bez ove napomene. Prvo validno razdvajanje počinje produkcijskim deployem ove izmjene, koji treba posebno datirati.

## 4. Lijevci i atribucija

Postojeći [push lijevak](https://eu.posthog.com/project/185900/insights/en4fwTq1) sada je „Podsjetnici: poslano → otvoreno (korisnici)”. Oba koraka filtriraju `type=reminder`; sačuvan je period posljednjih 30 dana i postojeći konverzijski prozor (14 dana). Ovo je korisnička dijagnostika, ne CTR pojedinačne poruke i ne test uzročnog retentiona. [Pregled po vrsti](https://eu.posthog.com/project/185900/insights/YFYr8QGK) ostaje za pozive i ostale poruke.

Precizna atribucija nakon novog paketa: ista osoba + isti `notification_id` na `push_sent` i `push_opened`, uz redoslijed vremena i deduplikaciju ID-a. Primjer operativnog prozora je otvaranje do 24h od slanja. Stare događaje bez ID-a prikazati odvojeno; ne izmišljati ID niti ih uključivati u precizni CTR. Provjeriti pokrivenost ID-evima prije objavljivanja takve metrike.

Otvaranje → igranje: prva naredna Android partija unutar 30 minuta od otvaranja, spoj po osobi i vremenu. Ako više poruka prethodi istoj partiji, pripisati je samo posljednjem otvaranju. To je opisna atribucija, ne dokaz uzročnosti. Novi ID ne treba dodavati na sve buduće partije niti trajno čuvati u localStorage.

## 5. Naredni eksperiment: trenutak pitanja

Hipoteza: trenutak u kojem igrač već vidi vrijednost igre povećava odobravanje dozvole bez pada aktivacije.

Poslije zaključivanja direct/soft testa, uz isti odabrani tekst i način pitanja, uporediti:

- A: nakon prve završene partije;
- B: nakon druge završene partije;
- C: prvi povratak sljedećeg različitog lokalnog dana.

Zbog veličine baze preporuka je prvo A/B, a zatim pobjednik/C. Ne pokretati sve kombinacije vremena i direct/soft odjednom. Stabilna dodjela novim podobnim uređajima prije prve prilike, samo kada sistem još može pitati. Ne trošiti posljednju sistemsku priliku bez objašnjenja; zadržati odbijanje, snooze i gornje granice.

Primarni ishod: stvarna dozvola u roku 7 dana od DODJELE, među svim dodijeljenim korisnicima. Oni koji nikad dođu do druge partije ili narednog dana ostaju u nazivniku. Prikaz → dozvola je samo dodatna dijagnostika. Zaštita: dvije započete partije u 24h, povratak 48–96h i D7. Novi događaj dodjele i verzija timing eksperimenta obavezni prije aktivacije testa. Postojeći `ask_arm` ostaje direct/soft i ne prenamjenjuje se.

## 6. Provjera i objava

- 54 testa planera, pravila, poruka i FCM-a prolaze, uključujući neuspjelo slanje, kontrolu, stvarnu igru, ID-eve i restart.
- Shared types, game-core i server prolaze typecheck. Standardni web typecheck je pri provjeri blokiran sintaksnim greškama u generisanom `.next/dev/types` kešu; odvojena provjera izvornog koda evidentira se u changelogu.
- Prije produkcije: staging slanje na testni Android, dodir poruke i provjera putanje. PostHog je na stagingu ugašen, pa nakon produkcijskog deploya provjeriti označeni tester događaj od prilike do otvaranja. Zabilježiti datum server deploya i verziju Android paketa.
- Novi podaci nemaju retroaktivno pokriće. Ne porediti stare i nove attribution metrike kao istu seriju.

## Dopuna 5.12.2026 — priprema za staging

Push izmjene izdvojene su na `codex/push-retention-staging`, na bazi aktuelnog `origin/main`. Paralelni lokalni rad na oglasima nije uključen. Puni `pnpm -r typecheck` prolazi u čistom checkoutu, uključujući web bez izuzimanja keša. Priprema uključuje staging APK; produkcija se ne objavljuje. Konačni commit i ishod deploya/APK builda navode se u izvještaju ove sesije.
